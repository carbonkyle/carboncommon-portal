/* Carbon Common glyph standard
   Every glyph is drawn from square pixels, like the particle marks in the ecosystem pitch deck.
   Two grids, one pixel size: standard glyphs are 11 x 11, micro glyphs (inside buttons) are 7 x 7.
   One grid pixel = 2 screen px at the normal sizes (22 px and 14 px).
   "#" is a full pixel. "+" is a half-tone pixel (45%) for secondary detail, like the dim particles in the deck.
   Strokes are 1 pixel. Rounded objects lose their corner pixel; architectural ones (plans) keep it. */
window.GLYPHS = {
  /* ---------- standard, 11 x 11 ---------- */
  photos: [
    '...........',
    '.#########.',
    '#.........#',
    '#......##.#',
    '#......##.#',
    '#.........#',
    '#...#.....#',
    '#..###..#.#',
    '#.#####.###',
    '.#########.',
    '...........'],
  plan: [
    '...........',
    '###########',
    '#...#.....#',
    '#...#.....#',
    '#.........#',
    '#...#.....#',
    '###.###.###',
    '#.........#',
    '#.....#...#',
    '###########',
    '...........'],
  siteplan: [
    '+.+.+.+.+.+',
    '...........',
    '+.........+',
    '...#####...',
    '+..#.#.#..+',
    '...#...#...',
    '+..#####..+',
    '...........',
    '+.........+',
    '...........',
    '+.+.+.+.+.+'],
  drone: [
    '...........',
    '.###...###.',
    '..#.....#..',
    '...#...#...',
    '....###....',
    '....###....',
    '....###....',
    '...#...#...',
    '..#.....#..',
    '.###...###.',
    '...........'],
  video: [
    '...........',
    '.#########.',
    '#.........#',
    '#...#.....#',
    '#...##....#',
    '#...###...#',
    '#...##....#',
    '#...#.....#',
    '#.........#',
    '.#########.',
    '...........'],
  social: [
    '...#####...',
    '..#.....#..',
    '..#.....#..',
    '..#.#...#..',
    '..#.##..#..',
    '..#.###.#..',
    '..#.##..#..',
    '..#.#...#..',
    '..#.....#..',
    '..#..#..#..',
    '...#####...'],
  ads: [
    '...#####...',
    '..#.....#..',
    '..#.+++.#..',
    '..#.+++.#..',
    '..#.+++.#..',
    '..#.....#..',
    '..#.###.#..',
    '..#.##..#..',
    '..#.....#..',
    '..#..#..#..',
    '...#####...'],
  dusk: [
    '.....#.....',
    '.#.......#.',
    '..#.....#..',
    '...........',
    '....###....',
    '...#...#...',
    '..#.....#..',
    '###########',
    '...........',
    '..+++++++..',
    '....+++....'],
  iguide: [
    '...........',
    '...#######.',
    '..#.....##.',
    '.#.....#.#.',
    '#######..#.',
    '#.....#..#.',
    '#.....#..#.',
    '#.....#.#..',
    '#.....##...',
    '#######....',
    '...........'],
  auction: [
    '...........',
    '...#.......',
    '..###......',
    '.#####.....',
    '..#####....',
    '...###.#...',
    '....#...#..',
    '.........#.',
    '...........',
    '.#######...',
    '.#######...'],
  agent: [
    '...........',
    '.#########.',
    '#.........#',
    '#....#....#',
    '#...###...#',
    '#....#....#',
    '#.........#',
    '#...###...#',
    '#..#####..#',
    '.#########.',
    '...........'],
  lifestyle: [
    '...+...+...',
    '..+...+....',
    '...+...+...',
    '...........',
    '.#######...',
    '.#.....##..',
    '.#.....#.#.',
    '.#.....##..',
    '..#...#....',
    '...###.....',
    '+++++++++..'],
  staging: [
    '...........',
    '...........',
    '..#######..',
    '..#.....#..',
    '.##.....##.',
    '#.#######.#',
    '#.........#',
    '###########',
    '#.........#',
    '...........',
    '...........'],
  megaphone: [
    '...........',
    '........#..',
    '.......##..',
    '.....##.#..',
    '#####...#.#',
    '#.......#.#',
    '#####...#.#',
    '.....##.#..',
    '.......##..',
    '........#..',
    '...........'],
  share: [
    '........###',
    '......#.###',
    '....##..###',
    '..##.......',
    '###........',
    '###........',
    '###........',
    '..##.......',
    '....##..###',
    '......#.###',
    '........###'],
  link: [
    '...........',
    '...........',
    '...........',
    '.###...###.',
    '#...#.#...#',
    '#..#####..#',
    '#...#.#...#',
    '.###...###.',
    '...........',
    '...........',
    '...........'],
  moon: [
    '...........',
    '...####....',
    '.#####.....',
    '.####......',
    '####.......',
    '####.......',
    '####.......',
    '.####......',
    '.#####.....',
    '...####....',
    '...........'],
  fit: [
    '###.....###',
    '#.........#',
    '#.........#',
    '...........',
    '.....+.....',
    '....+#+....',
    '.....+.....',
    '...........',
    '#.........#',
    '#.........#',
    '###.....###'],

  pin: [
    '...#####...',
    '..#.....#..',
    '.#.......#.',
    '.#...#...#.',
    '.#..###..#.',
    '.#...#...#.',
    '..#.....#..',
    '...#...#...',
    '....#.#....',
    '.....#.....',
    '...........'],
  calendar: [
    '...#...#...',
    '.#########.',
    '#.........#',
    '###########',
    '#.........#',
    '#.+.+.+.+.#',
    '#.........#',
    '#.+.+.#.+.#',
    '#.........#',
    '.#########.',
    '...........'],
  key: [
    '...........',
    '...........',
    '...........',
    '.###.......',
    '#...#......',
    '#...#######',
    '#...#...#.#',
    '.###....#.#',
    '...........',
    '...........',
    '...........'],

  /* ---------- micro, 7 x 7 ---------- */
  plus: [
    '.......',
    '...#...',
    '...#...',
    '.#####.',
    '...#...',
    '...#...',
    '.......'],
  minus: [
    '.......',
    '.......',
    '.......',
    '.#####.',
    '.......',
    '.......',
    '.......'],
  check: [
    '.......',
    '......#',
    '.....#.',
    '#...#..',
    '.#.#...',
    '..#....',
    '.......'],
  chev: [
    '.#.....',
    '..#....',
    '...#...',
    '....#..',
    '...#...',
    '..#....',
    '.#.....'],
  back: [
    '.....#.',
    '....#..',
    '...#...',
    '..#....',
    '...#...',
    '....#..',
    '.....#.'],
  up: [
    '.......',
    '.......',
    '...#...',
    '..#.#..',
    '.#...#.',
    '#.....#',
    '.......'],
  play: [
    '.#.....',
    '.##....',
    '.###...',
    '.####..',
    '.###...',
    '.##....',
    '.#.....'],
  list: [
    '.......',
    '#######',
    '.......',
    '#######',
    '.......',
    '#######',
    '.......']
};
window.GLYPHS.image = window.GLYPHS.photos;

/* Render a glyph. size is the box in px; the pixel size snaps to a whole number of screen px so edges stay crisp.
   From 3 px per grid pixel up, pixels get a hairline gap so the particle look shows. */
window.GLYPH_STYLE = 'line';   // 'square' | 'dot' | 'half'
window.glyph = function (k, size, style) {
  const g = window.GLYPHS[k] || window.GLYPHS.photos, n = g.length, st = style || window.GLYPH_STYLE;
  const cell = Math.max(1, Math.round((size || n * 2) / n)), px = n * cell;
  let a = '', b = ''; const pad = st === 'dot' ? .14 : 0;
  const shape = (x, y) => {
    if (st === 'dot') { const r = .64; /* dots overlap their neighbours, so lines melt together like CS Rodney and the two-dot mark */ return `M${x + .5 - r} ${y + .5}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0z`; }
    if (st === 'half') { const r = .42; return `M${x + .5 - r} ${y + .72}a${r} ${r} 0 0 1 ${2 * r} 0z`; }
    const gap = cell >= 3 ? .1 : 0, w = 1 - gap * 2; return `M${x + gap} ${y + gap}h${w}v${w}h-${w}z`;
  };
  g.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return; const d = shape(x, y); if (c === '#') a += d; else b += d; }));
  return `<svg class="ic gl" width="${px}" height="${px}" viewBox="${-pad} ${-pad} ${n + 2 * pad} ${n + 2 * pad}"${st === 'square' ? ' shape-rendering="crispEdges"' : ''} fill="currentColor" aria-hidden="true"><path d="${a}"/>${b ? `<path d="${b}" opacity=".45"/>` : ''}</svg>`;
};

/* Line icons: the original portal set, back as the default (Kyle, 9 Dec). The dot glyphs above stay here, unused; set GLYPH_STYLE to 'dot' or 'square' to bring them back. */
window.LINE24 = {
  list: 'M4 6h16M4 12h16M4 18h16', x: 'M6 6l12 12M18 6L6 18', download: 'M12 4v11M7 10l5 5 5-5M5 20h14', chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', bell: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5h-14zM10 20.5a2 2 0 0 0 4 0', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1', receipt: 'M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8h6M9 11.5h6M9 15h4', book: 'M12 6.5C10 5 7 4.6 3.5 5v13.5c3.5-.4 6.5.1 8.5 1.5 2-1.4 5-1.9 8.5-1.5V5C17 4.6 14 5 12 6.5zM12 6.5V20', home: 'M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z', chev: 'M9 6l6 6-6 6', back: 'M15 6l-6 6 6 6', up: 'M6 15l6-6 6 6', check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  image: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5', megaphone: 'M4 10v4h3l8 4V6l-8 4zM18.5 9a4 4 0 0 1 0 6',
  share: 'M7 11l10-5M7 13l10 5M6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z', sun: 'M12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z', fit: 'M20 4L4 11l7 2 2 7z', cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v5M15.5 3.5v5', key: 'M8 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zM11.5 12H20M17 12v3M20 12v2.5'
};
window.LINE_FILL = { play: 'M8 5l11 7-11 7z' };
window.ART48 = {
  photos: '<rect x="9" y="7" width="30" height="22" rx="3"/><path d="M9 24l8-7 6 5 5-4 11 9"/><circle cx="31" cy="13" r="2.4"/><path d="M5 11v19a2 2 0 0 0 2 2h26" opacity=".45"/>',
  plan: '<path d="M7 7h34v24H7z"/><path d="M22 7v10M22 22v9M7 18h9M29 18h12M29 18v13"/><path d="M16 18a6 6 0 0 1 6-6" opacity=".55"/>',
  siteplan: '<path d="M5 5h38v28H5z" stroke-dasharray="2.5 2"/><path d="M12 11h20v15H12z"/><path d="M22 11v7M12 18h10"/><path d="M38 9l2 5h-4z" fill="currentColor" stroke="none"/>',
  drone: '<path d="M18 18h12v6H18z"/><path d="M18 18l-6-5M30 18l6-5M18 24l-6 5M30 24l6 5"/><path d="M6 13h12M30 13h12M6 29h12M30 29h12" stroke-width="2.2"/>',
  video: '<rect x="6" y="8" width="36" height="22" rx="4"/><path d="M21 14l8 5-8 5z" fill="currentColor"/>',
  social: '<rect x="15" y="3" width="18" height="32" rx="4"/><path d="M19 10h4v4h-4zM25 10h4v4h-4zM19 16h4v4h-4zM25 16h4v4h-4zM19 22h4v4h-4zM25 22h4v4h-4z" fill="currentColor" stroke="none" opacity=".55"/>',
  ads: '<rect x="15" y="3" width="18" height="32" rx="4"/><rect x="18" y="9" width="12" height="11" rx="1.5" fill="currentColor" stroke="none" opacity=".55"/><path d="M18 24h12M18 28h7"/>',
  dusk: '<path d="M6 28h36"/><path d="M14 28a10 10 0 0 1 20 0"/><path d="M24 10v4M12 16l3 3M36 16l-3 3"/><path d="M10 33h28" opacity=".45"/>',
  iguide: '<path d="M24 5l15 8v14l-15 8-15-8V13z"/><path d="M9 13l15 8 15-8M24 21v14"/>',
  auction: '<path d="M14 15l9-9 6 6-9 9z"/><path d="M21 13l13 13"/><path d="M8 33h18"/>',
  agent: '<rect x="6" y="9" width="36" height="22" rx="4"/><circle cx="24" cy="17" r="4"/><path d="M16 30a8 8 0 0 1 16 0"/>',
  lifestyle: '<path d="M10 22h16v4a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M26 23h3a3 3 0 0 1 0 6h-3"/><path d="M15 17c0-3 3-3 3-6M20 17c0-3 3-3 3-6" opacity=".55"/><circle cx="36" cy="12" r="4"/>',
  staging: '<path d="M10 20v-4a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v4"/><path d="M7 20h34v8H7z"/><path d="M10 28v4M38 28v4"/>'
};
window.GLYPH_STYLE = 'line';
const dotGlyph = window.glyph;
window.glyph = function (k, size, w) {
  if (window.GLYPH_STYLE !== 'line') return dotGlyph(k, size);
  if (k === 'iguide' && size && size < 16) k = 'cube';
  if (window.ART48[k]) { const s = size || 40; return `<svg class="ic" width="${s}" height="${Math.round(s * .8)}" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${window.ART48[k]}</svg>`; }
  const s = size || 18;
  if (window.LINE_FILL[k]) return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${window.LINE_FILL[k]}"/></svg>`;
  const d = window.LINE24[k] || window.LINE24.image;
  return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || (s <= 16 ? 2 : 1.7)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
};
