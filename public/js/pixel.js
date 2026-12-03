// Tiny pixel-art sprites, drawn as crisp SVG. All art is original to Turbo.
export const PAL = {
  k: '#000000', w: '#f8f8f8', g: '#b8b8c8', d: '#585870', r: '#e02818', o: '#f88818', y: '#f8d830',
  b: '#3870f8', n: '#102890', c: '#58d8f8', p: '#6a50c8', l: '#b8a8f0', s: '#f8b878', m: '#881010',
  e: '#48c838', f: '#187018', t: '#a07040', v: '#c8c8d8', u: '#20206a',
};

export const SPRITES = {
  bot: [
    '.......kk.......',
    '......kyyk......',
    '.......kk.......',
    '...kkkkkkkkkk...',
    '..kvvvvvvvvvvk..',
    '.kvggggggggggvk.',
    '.kvgkkkkkkkkgvk.',
    'kkvgkrrkkrrkgvkk',
    'krvgkrykkrykgvrk',
    'kkvgkkkkkkkkgvkk',
    '.kvggggggggggvk.',
    '.kvgdkdkdkdkgvk.',
    '..kvvvvvvvvvvk..',
    '...kkkkkkkkkk...',
    '....kddddddk....',
    '...kkkkkkkkkk...',
  ],
  online: [
    '.....kkkkkk.....',
    '...kkbbbbbbkk...',
    '..kbbeebbbbccbk.',
    '.kbbeeeebbeebbk.',
    '.kbbbeeebbeeebk.',
    'kbbbbbeebbbeebbk',
    'kbcbbbbbbbbbebbk',
    'kbeebbbbbbbbbbbk',
    'kbeeeebbbbbbbbbk',
    'kbbeeeebbbbeebbk',
    'kbbbeeebbbeeeebk',
    '.kbbbeebbbbeebk.',
    '.knbbbebbbbbbnk.',
    '..knnbbbbbbnnk..',
    '...kknnnnnnkk...',
    '.....kkkkkk.....',
  ],
  arcade: [
    '..kkkkkkkkkkkk..',
    '..krrrrrrrrrrk..',
    '..koyoyoyoyoyk..',
    '..kkkkkkkkkkkk..',
    '..kdkkkkkkkkdk..',
    '..kdknnnnnnkdk..',
    '..kdkncccnnkdk..',
    '..kdknnccnnkdk..',
    '..kdknnnnnnkdk..',
    '..kdkkkkkkkkdk..',
    '.kkkkkkkkkkkkkk.',
    '.kgkrkgggykbkgk.',
    '.kggggggggggggk.',
    '..kdddddddddddk.',
    '..kdkkkddkkkdk..',
    '..kkkkkkkkkkkk..',
  ],
  local: [
    '....................',
    '.kkkkkkk....kkkkkkk.',
    'kbbbbbbbk..krrrrrrrk',
    'kbkbbbybk..krkrrrbrk',
    'kkkkbyrybk.kkkkrbybk',
    'kbkbbbybk..krkrrrbrk',
    'kbbbbbbbk..krrrrrrrk',
    '.kkbbbbk....kkrrrrk.',
    '...kkkk......kkkk...',
    '....................',
    '....................',
    '....................',
  ],
  watch: [
    '....kk........kk....',
    '...kyyk......kyyk...',
    '.kkkkkkkk..kkkkkkkk.',
    'kvvvvvvvvkkvvvvvvvvk',
    'kvkkkkkkvkkvkkkkkkvk',
    'kvkrkkrkvkkvkckkckvk',
    'kvkkkkkkvkkvkkkkkkvk',
    'kvvdvdvvvkkvvvdvdvvk',
    '.kkkkkkkk..kkkkkkkk.',
    '..kdddk......kdddk..',
    '.kkkkkkk....kkkkkkk.',
    '....................',
  ],
  cart: [
    '..kkkkkkkkkkkkkkkkkk..',
    '.kggggggggggggggggggk.',
    'kgvvvvvvvvvvvvvvvvvvgk',
    'kgvkkkkkkkkkkkkkkkkvgk',
    'kgvkrrrrrrrrrrrrrrkvgk',
    'kgvkroyyyyyyyyyyorkvgk',
    'kgvkryynnnnnnnnyyrkvgk',
    'kgvkryynwwnnwwnyyrkvgk',
    'kgvkryynnnnnnnnyyrkvgk',
    'kgvkroyyyyyyyyyyorkvgk',
    'kgvkrrrrrrrrrrrrrrkvgk',
    'kgvkkkkkkkkkkkkkkkkvgk',
    'kgvvvvvvvvvvvvvvvvvvgk',
    'kgvvdvdvdvdvdvdvdvvvgk',
    'kgggggggggggggggggggk.',
    '.kdkkdkkdkkdkkdkkdkk..',
  ],
  gear: [
    '.....kk.....',
    '..kk.kwk.kk.',
    '.kwkkwwkkwk.',
    '..kwwwwwwk..',
    'kkwwkkkkwwkk',
    'kwwwk..kwwwk',
    'kwwwk..kwwwk',
    'kkwwkkkkwwkk',
    '..kwwwwwwk..',
    '.kwkkwwkkwk.',
    '..kk.kwk.kk.',
    '.....kk.....',
  ],
  pause: ['..........', '.kkk..kkk.', '.kwk..kwk.', '.kwk..kwk.', '.kwk..kwk.', '.kwk..kwk.', '.kwk..kwk.', '.kwk..kwk.', '.kkk..kkk.', '..........'],
  full: ['kkkk..kkkk', 'kwwk..kwwk', 'kwk....kwk', 'kk......kk', '..........', '..........', 'kk......kk', 'kwk....kwk', 'kwwk..kwwk', 'kkkk..kkkk'],
  cursor: ['kk......', 'kokk....', 'kyook...', 'kyyyok..', 'kyyyok..', 'kyook...', 'kokk....', 'kk......'],
  plane: [
    '....k....',
    '...kwk...',
    '...kwk...',
    '.kkkwkkk.',
    'kwwwwwwwk',
    '.kkkwkkk.',
    '...kwk...',
    '..kkwkk..',
    '..kwwwk..',
  ],
  heart: ['.kk.kk.', 'krrkrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'],
};

// Avatar emblems: 'a' = chosen colour, 'h' = highlight, 'k' outline
export const EMBLEMS = {
  bolt: ['.....kkkk...', '....kahak...', '...kaahk....', '..kaahkkk...', '.kaaaaaaak..', '.kkkkaahk...', '....kaak....', '...kaak.....', '..kaak......', '..kak.......', '..kk........', '............'],
  fist: ['............', '..kkkkkkk...', '.kahkhkhkk..', '.kaakakakak.', '.kaakakakak.', '.kaaaaaaaak.', 'kkaaakaaaak.', 'kahaaakaak..', 'kaaaaaaaak..', '.kaaaaaaak..', '..kkkkkkk...', '............'],
  star: ['.....kk.....', '....kahk....', '....kaak....', 'kkkkkaakkkkk', 'kahaaaaaaaak', '.kaaaaaaaak.', '..kaaaaaak..', '..kaaaaaak..', '.kaaakkaaak.', '.kaak..kaak.', '.kkk....kkk.', '............'],
  flame: ['.....k......', '....kak.....', '....kaak....', '...kahak.k..', '..kaahaakak.', '..kaaaaaaak.', '.kaaaywaaak.', '.kaayywyaak.', '.kaayyyyaak.', '..kaayyaak..', '...kkkkkk...', '............'],
  wave: ['............', '....kkkk....', '..kkhhaak...', '.kaaakkaak..', 'kaak....kak.', 'kak..kkk.kk.', 'kak.kaak....', 'kaakaaak..kk', '.kaaaaaakkak', '..kkaaaaaak.', '....kkkkkk..', '............'],
  crown: ['............', 'k....k....k.', 'kk..kak..kk.', 'kak.kak.kak.', 'kaakaaakaak.', 'kaaaayaaaak.', 'kaaayryaaak.', 'kaaaayaaaak.', 'khhhhhhhhhk.', 'kaaaaaaaaak.', 'kkkkkkkkkkk.', '............'],
  skull: ['...kkkkkk...', '..kaaaaaak..', '.kahaaaaaak.', '.kaaaaaaaak.', '.kakkaakkak.', '.kakkaakkak.', '.kaaakkaaak.', '..kaaaaaak..', '..kakakakk..', '..kkakakak..', '...kkkkkk...', '............'],
  moon: ['....kkkk....', '..kkaahk....', '.kaahk......', '.kahk.......', 'kaak........', 'kaak........', 'kaak........', 'kaaak.....k.', '.kaaakk.kkk.', '.kkaaaaaak..', '...kkkkkk...', '............'],
};

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(c + (amt > 0 ? (255 - c) * amt : c * amt))));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, '0')).join('');
}

// rows: array of equal-length strings. Returns an <svg> string.
export function sprite(rows, { pal = PAL, size, cls = '', title } = {}) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  let rects = '';
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length;) {
      const ch = row[x];
      if (ch === '.' || !pal[ch]) { x++; continue; }
      let n = 1; while (row[x + n] === ch) n++;
      rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${pal[ch]}"/>`;
      x += n;
    }
  }
  const dim = size ? ` width="${size * w / Math.max(w, h)}" height="${size * h / Math.max(w, h)}"` : '';
  return `<svg class="px ${cls}" viewBox="0 0 ${w} ${h}"${dim} shape-rendering="crispEdges" aria-hidden="true">${title ? `<title>${title}</title>` : ''}${rects}</svg>`;
}

export const px = (name, opts) => sprite(SPRITES[name], opts);

export function emblem(glyph, color, size) {
  const rows = EMBLEMS[glyph] || EMBLEMS.bolt;
  return sprite(rows, { pal: { ...PAL, a: color, h: shade(color, 0.55) }, size, cls: 'emblem' });
}
