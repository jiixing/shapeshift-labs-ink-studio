// ---- assets.js
// Unpacks the baked Ink Studio splats (see bake/export.js) into 16-float splat arrays and GPU buffers.
const ASSETS = (() => {
  const models = {};
  function h2f(h) {
    const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    if (e === 0) return s * m * Math.pow(2, -24);
    if (e === 31) return m ? NaN : s * Infinity;
    return s * (1 + m / 1024) * Math.pow(2, e - 15);
  }
  const H2F = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) H2F[i] = h2f(i);
  async function gunzip(b64) {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack the game data (DecompressionStream missing).');
    const ds = new DecompressionStream('gzip');
    const buf = await new Response(new Blob([bin]).stream().pipeThrough(ds)).arrayBuffer();
    return new DataView(buf);
  }
  function decodePart(dv, p) {
    const out = new Float32Array(p.n * 16);
    let o = p.off;
    const kinds = [];
    for (let i = 0; i < p.n; i++) {
      const q = i * 16;
      out[q] = dv.getInt16(o, true) / 1024;
      out[q + 1] = dv.getInt16(o + 2, true) / 1024;
      out[q + 2] = dv.getInt16(o + 4, true) / 1024;
      o += 6;
      out[q + 4] = H2F[dv.getUint16(o, true)];
      out[q + 5] = H2F[dv.getUint16(o + 2, true)];
      out[q + 6] = H2F[dv.getUint16(o + 4, true)];
      out[q + 8] = H2F[dv.getUint16(o + 6, true)];
      out[q + 9] = H2F[dv.getUint16(o + 8, true)];
      out[q + 10] = H2F[dv.getUint16(o + 10, true)];
      o += 12;
      out[q + 7] = dv.getUint8(o) + dv.getUint8(o + 1) * 256 + dv.getUint8(o + 2) * 65536;
      out[q + 3] = dv.getUint8(o + 3) / 200;
      if (out[q + 3] > 0.99) out[q + 3] = 1;
      out[q + 11] = dv.getUint16(o + 4, true);
      o += 6;
      if (out[q + 11] % 16) kinds.push(q);
    }
    for (const q of kinds) {
      for (let k = 0; k < 4; k++) out[q + 12 + k] = H2F[dv.getUint16(o + k * 2, true)];
      o += 8;
    }
    return out;
  }
  async function load() {
    const dv = await gunzip(ASSET_DATA);
    for (const [id, m] of Object.entries(ASSET_MANIFEST.models)) {
      const parts = {};
      for (const p of m.parts) {
        const data = decodePart(dv, p);
        parts[p.name] = { name: p.name, pivot: p.pivot, data, n: p.n, min: p.min, max: p.max, buf: GFX.buffer(data, p.n) };
      }
      models[id] = { id, parts, list: Object.values(parts) };
    }
    return models;
  }
  return { load, models };
})();

// Copies a splat array into a target with a transform: position by M, covariance by M C M^T. Used to merge static scenery.
function bakeInto(dst, at, src, n, x, y, z, yaw, s, colorFn) {
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  // R = rotY(yaw) * s : [c 0 sn; 0 1 0; -sn 0 c] * s
  const m = [c * s, 0, sn * s, 0, s, 0, -sn * s, 0, c * s];
  for (let i = 0; i < n; i++) {
    const q = i * 16, o = (at + i) * 16;
    const px = src[q], py = src[q + 1], pz = src[q + 2];
    dst[o] = m[0] * px + m[2] * pz + x;
    dst[o + 1] = s * py + y;
    dst[o + 2] = m[6] * px + m[8] * pz + z;
    dst[o + 3] = src[q + 3];
    const a = src[q + 4], b = src[q + 5], cc = src[q + 6], d = src[q + 8], e = src[q + 9], f = src[q + 10];
    // C = [[a b cc][b d e][cc e f]]; MC
    const r00 = m[0] * a + m[2] * cc, r01 = m[0] * b + m[2] * e, r02 = m[0] * cc + m[2] * f;
    const r10 = s * b, r11 = s * d, r12 = s * e;
    const r20 = m[6] * a + m[8] * cc, r21 = m[6] * b + m[8] * e, r22 = m[6] * cc + m[8] * f;
    dst[o + 4] = r00 * m[0] + r02 * m[2];
    dst[o + 5] = r01 * s;
    dst[o + 6] = r00 * m[6] + r02 * m[8];
    dst[o + 8] = r11 * s;
    dst[o + 9] = r10 * m[6] + r12 * m[8];
    dst[o + 10] = r20 * m[6] + r22 * m[8];
    dst[o + 7] = colorFn ? colorFn(src[q + 7]) : src[q + 7];
    dst[o + 11] = src[q + 11];
    dst[o + 12] = src[q + 12];
    dst[o + 13] = src[q + 13];
    dst[o + 14] = src[q + 14];
    dst[o + 15] = src[q + 15];
  }
}

