// ---- splat2d.js
// Soft gaussian splats for the interface: HUD letters and bars made of glowing dots,
// and painted panel frames for the menus, so the UI looks like it belongs to the splat world.
const SPL = (() => {
  const sprites = {};
  const hexRGB = h => {
    if (h[0] !== '#') { const m = h.match(/[\d.]+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2]]; }
    const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mix = (a, b, t) => { const A = hexRGB(a), B = hexRGB(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  // one gaussian dot, 64px, falloff exp(-(1.8 r)^2)
  // sharp: a super-gaussian, flat in the middle with a quick soft edge, for letters and bars that must read crisply
  function dot(col, sharp) {
    const key = col + (sharp ? '|s' : '');
    if (sprites[key]) return sprites[key];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const [r, g, b] = hexRGB(col);
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, a = sharp ? Math.exp(-Math.pow(t * 1.12, 6)) * (t > 0.97 ? 0 : 1) : Math.exp(-Math.pow(t * 1.8, 2));
      gr.addColorStop(t, `rgba(${r},${g},${b},${a.toFixed(3)})`);
    }
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    return (sprites[key] = c);
  }
  // a cheap stable hash for per-dot variation
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  function put(ctx, col, x, y, d, a, sharp) {
    ctx.globalAlpha = a;
    ctx.drawImage(dot(col, sharp), x - d / 2, y - d / 2, d, d);
  }
  // ---- text: every lit pixel of the 5x7 font becomes a splat, with a darker splat under it for depth
  const textCache = new Map();
  function textCanvas(s, col, px) {
    s = String(s).toUpperCase();
    const key = s + '|' + col + '|' + px.toFixed(2);
    let c = textCache.get(key);
    if (c) return c;
    if (textCache.size > 300) textCache.clear();
    c = document.createElement('canvas');
    const pad = Math.ceil(px * 1.5);
    c.width = Math.ceil(s.length * 6 * px + pad * 2);
    c.height = Math.ceil(7 * px + pad * 2);
    const x = c.getContext('2d');
    const hi = mix(col, '#ffffff', 0.35), lo = mix(col, '#07060b', 0.35);
    const cells = [];
    for (let i = 0; i < s.length; i++) {
      const g = FONT.glyph(s[i]);
      if (!g) continue;
      for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (16 >> b)) cells.push([pad + (i * 6 + b + 0.5) * px, pad + (r + 0.5) * px, i * 40 + r * 5 + b]);
    }
    for (const [cx, cy] of cells) put(x, '#07060b', cx + px * 0.4, cy + px * 0.5, px * 1.9, 0.8, true);
    for (const [cx, cy, k] of cells) put(x, hash(k, 3) < 0.35 ? lo : col, cx + (hash(k, 1) - 0.5) * px * 0.12, cy + (hash(k, 2) - 0.5) * px * 0.12, px * 1.55, 1, true);
    for (const [cx, cy, k] of cells) put(x, hi, cx - px * 0.1, cy - px * 0.15, px * 0.7, 0.35 + hash(k, 4) * 0.35, true);
    x.globalAlpha = 1;
    c.pad = pad;
    textCache.set(key, c);
    return c;
  }
  function text(ctx, s, x, y, col, px, align) {
    const c = textCanvas(s, col, px);
    const w = String(s).length * 6 * px - px;
    if (align === 'center') x -= w / 2;
    else if (align === 'right') x -= w;
    ctx.drawImage(c, Math.round(x - c.pad), Math.round(y - c.pad));
    return w;
  }
  // ---- a dark soft bed under a group of HUD elements, so they sit in the picture rather than on it
  function bed(ctx, x, y, w, h, a) {
    const d = h * 2.2, step = h * 0.7;
    for (let t = x; t <= x + w; t += step) put(ctx, '#07060b', t, y + h / 2, d, a);
    ctx.globalAlpha = 1;
  }
  // ---- a bar: dark trough of splats, then the fill as a stream of glowing splats with a bright core and a hot tip
  function bar(ctx, x, y, w, h, f, col, back) {
    f = Math.max(0, Math.min(1, f));
    const cy = y + h / 2, step = Math.max(1, h * 0.2);
    // a dark rim, then the trough, then the fill: each a dense line of sharp splats, so the bar has rounded, clean edges
    for (let t = x; t <= x + w; t += step) put(ctx, '#07060b', t, cy, h * 1.45, 0.95, true);
    for (let t = x; t <= x + w; t += step) put(ctx, back || '#231f33', t, cy, h * 1.05, 1, true);
    const end = x + w * f;
    if (f > 0) {
      const hi = mix(col, '#ffffff', 0.5), lo = mix(col, '#07060b', 0.25);
      let k = 0;
      for (let t = x; t <= end; t += step, k++) put(ctx, col, t, cy, h * 1.0, 1, true);
      for (let t = x; t <= end; t += step) put(ctx, lo, t, cy + h * 0.28, h * 0.4, 0.35, true);
      k = 0;
      for (let t = x + h * 0.3; t <= end - h * 0.3; t += step * 0.6) put(ctx, hi, t, cy - h * 0.2, h * 0.32, 0.22, true);
      if (f < 1) put(ctx, hi, end, cy, h * 1.6, 0.35);
    }
    ctx.globalAlpha = 1;
  }
  // ---- a round charge pip: a soft ring of splats that fills as it charges
  function pip(ctx, x, y, r, f, col) {
    put(ctx, '#07060b', x, y, r * 2.9, 0.95, true);
    put(ctx, '#231f33', x, y, r * 2.3, 1, true);
    if (f > 0) {
      const hi = mix(col, '#ffffff', 0.45);
      if (f >= 1) { put(ctx, col, x, y, r * 2.15, 1, true); put(ctx, hi, x - r * 0.25, y - r * 0.3, r * 0.8, 0.7, true); }
      else { const n = Math.max(1, Math.round(12 * f)); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI * 2; put(ctx, '#9a78e0', x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.62, 1, true); } }
    }
    ctx.globalAlpha = 1;
  }
  // ---- painted panel frames for HTML boxes: a soft dark body and a border laid down as many overlapping splats
  const panelCache = new Map();
  function ring(w, h, col, o) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = ['ring', w, h, col, o.fill || '', dpr].join('|');
    if (panelCache.has(key)) return panelCache.get(key);
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 4;
    if (o.fill) { let k = 0; for (let r = 0; r < R - 3; r += 6) { const n = Math.max(1, Math.round((r * Math.PI * 2) / 7)); for (let i = 0; i < n; i++, k++) { const a = (i / n) * Math.PI * 2 + r; put(x, hash(k, 30) < 0.3 ? mix(o.fill, '#07060b', 0.3) : o.fill, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 16, 0.32); } } }
    const hi = mix(col, '#ffffff', 0.4), lo = mix(col, '#07060b', 0.4);
    const n = Math.round((R * Math.PI * 2) / 2.6);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; put(x, '#07060b', cx + Math.cos(a) * (R + 1) + 0.6, cy + Math.sin(a) * (R + 1) + 1, 7, 0.5, true); }
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, j = (hash(i, 31) - 0.5) * 1.2; put(x, hash(i, 32) < 0.35 ? lo : col, cx + Math.cos(a) * (R + j), cy + Math.sin(a) * (R + j), 3.4 + hash(i, 33) * 2.6, 0.75 + hash(i, 34) * 0.25, true); }
    for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2; put(x, hi, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 1.5 + hash(i, 35) * 1.5, 0.6, true); }
    x.globalAlpha = 1;
    const url = c.toDataURL();
    panelCache.set(key, url);
    return url;
  }
  function panel(w, h, col, o) {
    o = o || {};
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = [w, h, col, o.glow ? 1 : 0, o.fsIcon ? 1 : 0, o.pauseIcon ? 1 : 0, dpr].join('|');
    if (panelCache.has(key)) return panelCache.get(key);
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    const m = 7;
    // body: large dark splats, solid in the middle and feathered at the edges
    let k = 0;
    for (let yy = m + 4; yy <= h - m - 4; yy += 11) for (let xx = m + 4; xx <= w - m - 4; xx += 11, k++) put(x, hash(k, 11) < 0.3 ? '#1b1729' : '#0e0c16', xx + (hash(k, 19) - 0.5) * 4, yy + (hash(k, 20) - 0.5) * 4, 30, 0.42);
    // border: splats walked round the edge, each a little different in size, tone and place
    const hi = mix(col, '#ffffff', 0.4), lo = mix(col, '#07060b', 0.45);
    const per = 2 * (w + h - 4 * m), step = 3.2;
    const at = t => {
      const a = w - 2 * m, b = h - 2 * m;
      if (t < a) return [m + t, m, 0, -1];
      if ((t -= a) < b) return [w - m, m + t, 1, 0];
      if ((t -= b) < a) return [w - m - t, h - m, 0, 1];
      t -= a; return [m, h - m - t, -1, 0];
    };
    k = 0;
    if (o.glow) for (let t = 0; t < per; t += 9, k++) { const [px, py, nx, ny] = at(t); put(x, col, px + nx * 4, py + ny * 4, 26, 0.13); }
    for (let t = 0; t < per; t += step, k++) {
      const [px, py, nx, ny] = at(t), j = (hash(k, 12) - 0.5) * 2.2;
      put(x, '#07060b', px + nx * 1.5 + 0.8, py + ny * 1.5 + 1.2, 8, 0.5, true);
      put(x, hash(k, 13) < 0.35 ? lo : col, px + nx * j * 0.6, py + ny * j * 0.6, 3.5 + hash(k, 14) * 3.5, 0.7 + hash(k, 15) * 0.3, true);
    }
    k = 0;
    for (let t = 0; t < per; t += step * 2.3, k++) { const [px, py] = at(t + hash(k, 16) * 3); put(x, hi, px, py, 1.6 + hash(k, 17) * 1.8, 0.5 + hash(k, 18) * 0.4, true); }
    // corners gather a few heavier splats
    for (const [px, py] of [[m, m], [w - m, m], [w - m, h - m], [m, h - m]]) { put(x, col, px, py, 10, 0.9, true); put(x, hi, px - 1, py - 1, 4, 0.9, true); }
    if (o.fsIcon) {
      // the full-screen mark: four corner brackets, in splats
      const a = w * 0.3, b = w * 0.7, L = w * 0.13;
      for (const [cx, cy, dx, dy] of [[a, a, 1, 1], [b, a, -1, 1], [b, b, -1, -1], [a, b, 1, -1]])
        for (let t = 0; t <= L; t += 1.2) { put(x, '#e6e1ec', cx + dx * t, cy, 3.2, 1, true); put(x, '#e6e1ec', cx, cy + dy * t, 3.2, 1, true); }
    }
    if (o.pauseIcon) for (const bx of [w * 0.4, w * 0.6]) for (let t = h * 0.32; t <= h * 0.68; t += 1.2) put(x, '#e6e1ec', bx, t, 3.6, 1, true);
    x.globalAlpha = 1;
    const url = c.toDataURL();
    if (panelCache.size > 120) panelCache.clear();
    panelCache.set(key, url);
    return url;
  }
  // give every box in an overlay a splat frame (sized to the box as laid out)
  function dress(root) {
    if (!root) return;
    root.querySelectorAll('.card,.up,.bl,.btn,.pause,.fs').forEach(el => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      let col = el.style.getPropertyValue('--c').trim();
      if (!col) col = el.classList.contains('pause') || el.classList.contains('fs') ? '#6a5d86' : el.classList.contains('btn') ? '#c07a22' : el.classList.contains('maxed') ? '#3d7f3d' : el.classList.contains('up') ? '#6a5d86' : '#8f88a3';
      const fs = el.classList.contains('fs'), pz = el.classList.contains('pause');
      if (fs) { const sv = el.querySelector('svg'); if (sv) sv.style.display = 'none'; }
      el.style.background = `url(${panel(w, h, col, { glow: el.classList.contains('card'), fsIcon: fs, pauseIcon: pz })}) center / 100% 100% no-repeat border-box`;
      el.classList.add('spl');
    });
  }
  // ---- HTML text as splats: each element's words are drawn as text, sampled on a grid, and every inked sample becomes a splat.
  // The real text stays in the page for layout and screen readers, painted transparent.
  function transform(s, tt) {
    return tt === 'uppercase' ? s.toUpperCase() : tt === 'lowercase' ? s.toLowerCase() : s;
  }
  function splatText(el, dpr) {
    const texts = [];
    for (const n of el.childNodes) if (n.nodeType === 3 && /\S/.test(n.data)) texts.push(n);
    const old = el._splc;
    if (!texts.length) { if (old) { old.remove(); el._splc = null; } return; }
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const W = el.offsetWidth, H = el.offsetHeight;
    if (!W || !H) return;
    const key = texts.map(t => t.data).join('|') + cs.color + cs.font + cs.letterSpacing + W + 'x' + H;
    if (old && el._splKey === key && old.parentNode === el) return;
    el._splKey = key;
    const box = el.getBoundingClientRect();
    const sx = box.width / W || 1, sy = box.height / H || 1;
    if (cs.position === 'static') el.style.position = 'relative';
    const c = old && old.parentNode === el ? old : document.createElement('canvas');
    c.className = 'splt';
    c.style.cssText = `position:absolute;left:${-parseFloat(cs.borderLeftWidth) || 0}px;top:${-parseFloat(cs.borderTopWidth) || 0}px;width:${W}px;height:${H}px;pointer-events:none`;
    c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr);
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    try { x.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; } catch (e) {}
    x.fillStyle = '#fff';
    x.textBaseline = 'alphabetic';
    const range = document.createRange();
    for (const t of texts) {
      // Japanese has no spaces and wraps anywhere, so each of its characters is placed on its own; other text by word
      const re = /[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+/g;
      let m;
      while ((m = re.exec(t.data))) {
        range.setStart(t, m.index);
        range.setEnd(t, m.index + m[0].length);
        const r = range.getClientRects()[0];
        if (!r) continue;
        const word = transform(m[0], cs.textTransform);
        const mt = x.measureText(word);
        const asc = mt.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8, desc = mt.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.2;
        const lx = (r.left - box.left) / sx, ly = (r.top - box.top) / sy, lh = r.height / sy;
        x.fillText(word, lx, ly + (lh - (asc + desc)) / 2 + asc);
      }
    }
    // sample the ink and lay splats in its place
    const fpx = parseFloat(cs.fontSize) || 14;
    const img = x.getImageData(0, 0, c.width, c.height).data;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    const col = cs.color, rgb = hexRGB(col), ca = col.startsWith('rgba') ? +(col.match(/[\d.]+/g)[3]) : 1;
    const base = '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    const hi = mix(base, '#ffffff', 0.45), lo = mix(base, '#07060b', 0.22);
    const step = Math.max(1.15, (fpx * dpr) / 14);
    // one splat per grid cell that holds ink, placed at the ink's centre of weight, as strong as the darkest ink in it,
    // so thin strokes (serifs, the upright of a +) are never lost between samples
    const pts = [];
    const cw = c.width, chh = c.height;
    let k = 0;
    for (let y0 = 0; y0 < chh; y0 += step) for (let x0 = 0; x0 < cw; x0 += step, k++) {
      const x1 = Math.min(cw, Math.ceil(x0 + step)), y1 = Math.min(chh, Math.ceil(y0 + step));
      let mx = 0, sw = 0, sxw = 0, syw = 0;
      for (let yy = y0 | 0; yy < y1; yy++) for (let xx = x0 | 0; xx < x1; xx++) {
        const a = img[(yy * cw + xx) * 4 + 3];
        if (!a) continue;
        if (a > mx) mx = a;
        sw += a; sxw += a * (xx + 0.5); syw += a * (yy + 0.5);
      }
      if (mx > 90) pts.push([sxw / sw, syw / sw, Math.min(1, mx / 255 * 0.6 + (sw / 255) / (step * step) * 0.8), k]);
    }
    const d = step * 1.9;
    for (const [px, py, a] of pts) put(x, '#07060b', px + step * 0.55, py + step * 0.7, d * 1.15, 0.55 * a * ca, true);
    for (const [px, py, a, k] of pts) put(x, hash(k, 21) < 0.3 ? lo : base, px, py, d, Math.min(1, a * 1.25) * ca, true);
    for (const [px, py, a, k] of pts) if (hash(k, 22) < 0.3) put(x, hi, px - step * 0.15, py - step * 0.2, d * 0.45, 0.45 * ca, true);
    x.globalAlpha = 1;
    if (!old || old.parentNode !== el) el.appendChild(c);
    el._splc = c;
    el.style.webkitTextFillColor = 'transparent';
    el.style.textShadow = 'none';
  }
  function textify(root) {
    if (!root) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const els = new Set();
    if (root.nodeType === 1 && [...root.childNodes].some(n => n.nodeType === 3)) els.add(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) if (/\S/.test(n.data) && n.parentElement && n.parentElement.tagName !== 'STYLE' && n.parentElement.tagName !== 'SCRIPT') els.add(n.parentElement);
    for (const el of els) splatText(el, dpr);
  }
  // keep an element's splat text and frames in step with its content
  function watch(root) {
    let pend = false;
    const mo = new MutationObserver(muts => {
      if (muts.every(m => [...m.addedNodes, ...m.removedNodes].every(q => q.className === 'splt'))) return;
      if (pend) return;
      pend = true;
      requestAnimationFrame(() => { pend = false; textify(root); });
    });
    mo.observe(root, { childList: true, characterData: true, subtree: true });
    return mo;
  }
  // round controls: a ring of splats, optionally over a splat-filled disc
  function dressRound(el, col, fill) {
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    el.style.background = `url(${ring(w, h, col, { fill })}) center / 100% 100% no-repeat`;
    el.style.borderColor = 'transparent';
    el.style.boxShadow = 'none';
  }
  return { dot, text, bar, pip, bed, panel, ring, dress, dressRound, mix, textify, watch };
})();

