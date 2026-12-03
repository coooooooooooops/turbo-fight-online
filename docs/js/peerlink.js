// Online link with no Turbo server: players find each other with a 5-digit code through the
// free public PeerJS signaling service (0.peerjs.com), then talk over a direct WebRTC
// connection. Same interface as OnlineLink in transport.js, so the rest of the app doesn't care.
//
// Channels: PeerJS's own data connection is the reliable, ordered "ctl" channel. The rollback
// inputs go on a second, unordered no-retransmit channel opened on the same RTCPeerConnection
// (negotiated on both sides, so no extra signaling is needed).

const PREFIX = 'turbo-sf2t-v1-';      // namespaces our codes on the shared public service
const FAST_ID = 7;                     // fixed id for the negotiated fast channel
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const CHUNK = 16000;

let loading = null;
function loadPeerJs() {
  if (window.peerjs) return Promise.resolve(window.peerjs);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/peerjs.min.js', import.meta.url).href;
    s.onload = () => resolve(window.peerjs);
    s.onerror = () => { loading = null; reject(new Error('Could not load the online module.')); };
    document.head.appendChild(s);
  });
  return loading;
}
const newCode = () => String(Math.floor(10000 + Math.random() * 90000));

export class PeerLink extends EventTarget {
  constructor() {
    super();
    this.mode = 'connecting';
    this.role = null;
    this.chunks = new Map();
    this.onmessage = () => {};
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async connect() { this.lib = await loadPeerJs(); }

  open(id) {
    return new Promise((resolve, reject) => {
      const peer = new this.lib.Peer(id, { ...(globalThis.TURBO_PEER_SERVER || {}), config: { iceServers: ICE }, debug: 0 });   // TURBO_PEER_SERVER: tests only
      const fail = e => { peer.off('open', ok); reject(e); };
      const ok = () => { peer.off('error', fail); resolve(peer); };
      peer.once('open', ok);
      peer.once('error', fail);
    });
  }

  async host() {
    this.role = 'host';
    for (let tries = 0; tries < 5; tries++) {
      const code = newCode();
      try { this.peer = await this.open(PREFIX + code); this.code = code; break; }
      catch (e) {
        if (e && e.type === 'unavailable-id') continue;   // code already in use: pick another
        return this.emit('error', this.describe(e));
      }
    }
    if (!this.peer) return this.emit('error', 'Could not get a room code. Try again.');
    this.watch();
    this.emit('room', this.code);
    this.peer.on('connection', conn => {
      if (this.conn && this.conn.open) { conn.on('open', () => conn.close()); return; }   // room is full
      this.attach(conn);
    });
  }

  async join(code) {
    this.role = 'guest';
    try { this.peer = await this.open(undefined); }
    catch (e) { return this.emit('error', this.describe(e)); }
    this.watch();
    this.code = code;
    this.emit('room', code);
    this.attach(this.peer.connect(PREFIX + code, { serialization: 'raw', reliable: true }));
    // A code that doesn't exist reports peer-unavailable; anything else just never opens.
    this.joinTimer = setTimeout(() => { if (this.mode === 'connecting') this.emit('error', 'Could not reach that room. Check the code, or try another network.'); }, 20000);
  }

  watch() {
    this.peer.on('error', e => this.emit('error', this.describe(e)));
    this.peer.on('disconnected', () => { if (!this.closed && !this.peer.destroyed) try { this.peer.reconnect(); } catch {} });
  }

  describe(e) {
    switch (e && e.type) {
      case 'peer-unavailable': return 'No room with that code. Check the code with your opponent.';
      case 'network': case 'server-error': case 'socket-error': case 'socket-closed':
        return 'Could not reach the free matchmaking service. Check your connection and try again.';
      case 'browser-incompatible': return 'This browser does not support online play.';
      default: return 'Online error: ' + ((e && (e.message || e.type)) || 'unknown');
    }
  }

  attach(conn) {
    this.conn = conn;
    conn.on('data', d => this.deliver(typeof d === 'string' ? d : new TextDecoder().decode(d)));
    conn.on('open', () => {
      const pc = conn.peerConnection;
      try {
        this.fast = pc.createDataChannel('game', { negotiated: true, id: FAST_ID, ordered: false, maxRetransmits: 0 });
        this.fast.onmessage = e => this.deliver(e.data);
        this.fast.onopen = () => this.ready();
      } catch { this.fast = null; }
      this.ready();
      setTimeout(() => this.ready(true), 3000);   // if the fast channel never opens, use ctl for everything
    });
    conn.on('close', () => this.lost());
    conn.on('error', () => {});
    conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') this.lost(); });
  }

  ready(force) {
    if (this.mode !== 'connecting' || !this.conn || !this.conn.open) return;
    if (!force && !(this.fast && this.fast.readyState === 'open')) return;
    this.mode = 'p2p';
    clearTimeout(this.joinTimer);
    this.emit('open', 'p2p');
    // Messages that arrived before our side reported open (the peer can get there first).
    const early = this.early || []; this.early = null;
    for (const s of early) this.deliver(s);
  }

  lost() {
    if (this.closed) return;
    const was = this.mode;
    this.mode = 'connecting';
    this.fast = null;
    if (this.conn) { try { this.conn.close(); } catch {} this.conn = null; }
    if (was === 'p2p') this.emit('peer-left');
  }

  // ---- sending
  sendFast(msg) { this.raw(JSON.stringify(msg), false); }
  sendReliable(msg) {
    const s = JSON.stringify(msg);
    if (s.length <= CHUNK) return this.raw(s, true);
    const id = Math.random().toString(36).slice(2);
    const n = Math.ceil(s.length / CHUNK);
    for (let i = 0; i < n; i++) this.raw(JSON.stringify({ t: '#', id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) }), true);
  }
  raw(s, reliable) {
    if (this.mode !== 'p2p') return;
    if (!reliable && this.fast && this.fast.readyState === 'open') { this.fast.send(s); return; }
    if (this.conn && this.conn.open) this.conn.send(s);
  }

  deliver(s) {
    if (this.mode !== 'p2p') { (this.early ||= []).push(s); return; }
    const m = JSON.parse(s);
    if (m.t === '#') {
      let c = this.chunks.get(m.id); if (!c) { c = []; this.chunks.set(m.id, c); }
      c[m.i] = m.d;
      if (c.filter(x => x !== undefined).length === m.n) { this.chunks.delete(m.id); this.onmessage(JSON.parse(c.join(''))); }
      return;
    }
    this.onmessage(m);
  }

  close() {
    this.closed = true;
    clearTimeout(this.joinTimer);
    if (this.conn) { try { this.conn.close(); } catch {} }
    if (this.peer) { try { this.peer.destroy(); } catch {} }
  }
}
