// Online link: WebSocket to the Turbo server for rooms + signaling, then a direct
// WebRTC data channel between the two players. Falls back to relaying through the
// server when a peer-to-peer connection can't be established (strict NATs).

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const CHUNK = 16000;

export class OnlineLink extends EventTarget {
  constructor(serverUrl) {
    super();
    this.serverUrl = serverUrl;
    this.mode = 'connecting'; // 'p2p' | 'relay'
    this.role = null;
    this.chunks = new Map();
    this.onmessage = () => {};
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.serverUrl);
      this.ws = ws;
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('Could not reach the Turbo server at ' + this.serverUrl));
      ws.onclose = () => this.emit('closed');
      ws.onmessage = ev => this.onServer(JSON.parse(ev.data));
    });
  }
  wsSend(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }

  host() { this.role = 'host'; this.wsSend({ type: 'create' }); }
  join(code) { this.role = 'guest'; this.wsSend({ type: 'join', code }); }

  onServer(m) {
    switch (m.type) {
      case 'created': this.code = m.code; this.emit('room', m.code); break;
      case 'joined': this.code = m.code; this.emit('room', m.code); this.startPeer(false); break;
      case 'peer-joined': this.startPeer(true); break;
      case 'peer-left': this.emit('peer-left'); this.closePeer(); break;
      case 'error': this.emit('error', m.error); break;
      case 'signal': this.onSignal(m.data); break;
      case 'relay': if (this.mode === 'relay') this.deliver(m.data); break;
    }
  }

  startPeer(initiator) {
    this.closePeer();
    this.mode = 'connecting';
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.pc = pc;
    pc.onicecandidate = e => { if (e.candidate) this.wsSend({ type: 'signal', data: { ice: e.candidate } }); };
    const setup = ch => {
      ch.onmessage = e => this.deliver(e.data);
      ch.onopen = () => this.checkOpen();
      if (ch.label === 'game') this.game = ch; else this.ctl = ch;
    };
    if (initiator) {
      setup(pc.createDataChannel('game', { ordered: false, maxRetransmits: 0 }));
      setup(pc.createDataChannel('ctl', { ordered: true }));
      pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.wsSend({ type: 'signal', data: { sdp: pc.localDescription } }));
    } else {
      pc.ondatachannel = e => setup(e.channel);
    }
    // Fall back to the server relay if P2P is not up within a few seconds.
    clearTimeout(this.fallbackTimer);
    this.fallbackTimer = setTimeout(() => { if (this.mode === 'connecting') this.useRelay(); }, 7000);
  }

  async onSignal(d) {
    if (d.relay) { this.useRelay(true); return; }
    const pc = this.pc; if (!pc) return;
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); this.wsSend({ type: 'signal', data: { sdp: pc.localDescription } }); }
      } else if (d.ice) await pc.addIceCandidate(d.ice);
    } catch (e) { console.warn('signal error', e); }
  }

  checkOpen() {
    if (this.mode !== 'connecting') return;
    if (this.game && this.ctl && this.game.readyState === 'open' && this.ctl.readyState === 'open') {
      this.mode = 'p2p'; clearTimeout(this.fallbackTimer); this.emit('open', 'p2p');
    }
  }

  useRelay(fromPeer) {
    if (this.mode === 'relay') return;
    this.mode = 'relay';
    clearTimeout(this.fallbackTimer);
    if (!fromPeer) this.wsSend({ type: 'signal', data: { relay: true } });
    this.closePeer(true);
    this.emit('open', 'relay');
  }

  closePeer(keepMode) {
    if (this.pc) { try { this.pc.close(); } catch {} }
    this.pc = this.game = this.ctl = null;
    if (!keepMode) this.mode = 'connecting';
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
    if (this.mode === 'p2p') {
      const ch = reliable ? this.ctl : this.game;
      if (ch && ch.readyState === 'open') ch.send(s);
    } else if (this.mode === 'relay') this.wsSend({ type: 'relay', data: s });
  }

  deliver(s) {
    const m = JSON.parse(s);
    if (m.t === '#') {
      let c = this.chunks.get(m.id); if (!c) { c = []; this.chunks.set(m.id, c); }
      c[m.i] = m.d;
      if (c.filter(x => x !== undefined).length === m.n) { this.chunks.delete(m.id); this.onmessage(JSON.parse(c.join(''))); }
      return;
    }
    this.onmessage(m);
  }

  close() { this.wsSend({ type: 'leave' }); this.closePeer(); if (this.ws) this.ws.close(); }
}
