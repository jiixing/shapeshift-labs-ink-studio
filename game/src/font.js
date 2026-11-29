// ---- font.js
// A 5x7 pixel font for the HUD, drawn at art-pixel scale so it matches the splat picture.
const FONT = (() => {
  const G = {
    A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
    E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
    I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
    M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
    Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
    U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
    Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
    0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14],
    4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8],
    8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
    '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0], '!': [4, 4, 4, 4, 4, 0, 4],
    '?': [14, 17, 1, 2, 4, 0, 4], '+': [0, 4, 4, 31, 4, 4, 0], '-': [0, 0, 0, 31, 0, 0, 0], '/': [1, 1, 2, 4, 8, 16, 16],
    '%': [24, 25, 2, 4, 8, 19, 3], '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0],
    '*': [0, 4, 21, 14, 21, 4, 0], '<': [2, 4, 8, 16, 8, 4, 2], '>': [8, 4, 2, 1, 2, 4, 8], '#': [10, 10, 31, 10, 31, 10, 10],
    '=': [0, 0, 31, 0, 31, 0, 0], ' ': [0, 0, 0, 0, 0, 0, 0]
  };
  const cache = {};
  // a glyph sheet per colour: canvas 6*n x 8, with a dark drop shadow
  function sheet(color) {
    if (cache[color]) return cache[color];
    const keys = Object.keys(G);
    const c = document.createElement('canvas');
    c.width = keys.length * 7;
    c.height = 9;
    const x = c.getContext('2d');
    keys.forEach((k, i) => {
      const g = G[k];
      for (const [col, dx, dy] of [['#07060b', 1, 1], [color, 0, 0]]) {
        x.fillStyle = col;
        for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (16 >> b)) x.fillRect(i * 7 + b + dx, r + dy, 1, 1);
      }
    });
    const idx = {};
    keys.forEach((k, i) => (idx[k] = i));
    return (cache[color] = { c, idx });
  }
  function width(s, sc) {
    return String(s).length * 6 * (sc || 1) - (sc || 1);
  }
  function draw(ctx, s, x, y, color, sc, align) {
    sc = sc || 1;
    s = String(s).toUpperCase();
    const sh = sheet(color || '#e6e1ec');
    if (align === 'center') x -= Math.floor(width(s, sc) / 2);
    else if (align === 'right') x -= width(s, sc);
    x = Math.round(x);
    y = Math.round(y);
    for (let i = 0; i < s.length; i++) {
      const k = sh.idx[s[i]];
      if (k !== undefined) ctx.drawImage(sh.c, k * 7, 0, 7, 9, x + i * 6 * sc, y, 7 * sc, 9 * sc);
    }
  }
  return { draw, width, glyph: ch => G[String(ch).toUpperCase()] };
})();

