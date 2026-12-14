// world-json.js - lossless JSON codec for a baked Ink Studio world.
// Typed arrays are tagged ({ $t, d }) and carried as base64; non-finite
// numbers are tagged ({ $n }). Functions cannot be encoded and throw.
//
// Used by script/cache.js (Node: encode) and viewer.html (browser: decode,
// loaded via a classic <script> tag, which sets window.__worldJson).
// See analysis/model-caching.md.
const WORLD_JSON_TAGS = {
  f32: Float32Array, f64: Float64Array,
  i32: Int32Array, u32: Uint32Array,
  i16: Int16Array, u16: Uint16Array,
  i8: Int8Array, u8: Uint8Array, u8c: Uint8ClampedArray
};
const WORLD_JSON_NAMES = Object.fromEntries(
  Object.entries(WORLD_JSON_TAGS).map(([tag, C]) => [C.name, tag])
);
const worldJsonBase64 = typeof Buffer !== 'undefined'
  ? {
      encode: bytes => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64'),
      decode: text => Uint8Array.from(Buffer.from(text, 'base64'))
    }
  : {
      encode: bytes => {
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000)
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(binary);
      },
      decode: text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0))
    };

function worldJsonEncode(value) {
  if (ArrayBuffer.isView(value))
    return { $t: WORLD_JSON_NAMES[value.constructor.name], d: worldJsonBase64.encode(value) };
  if (Array.isArray(value)) return value.map(worldJsonEncode);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = worldJsonEncode(v);
    return out;
  }
  if (typeof value === 'function') throw new Error('world-json: cannot encode a function');
  if (typeof value === 'number' && !Number.isFinite(value)) return { $n: String(value) };
  return value;
}

function worldJsonDecode(value) {
  if (Array.isArray(value)) return value.map(worldJsonDecode);
  if (value && typeof value === 'object') {
    if (typeof value.$t === 'string') {
      const C = WORLD_JSON_TAGS[value.$t], bytes = worldJsonBase64.decode(value.d);
      return new C(bytes.buffer, bytes.byteOffset, bytes.byteLength / C.BYTES_PER_ELEMENT);
    }
    if (typeof value.$n === 'string') return Number(value.$n);
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = worldJsonDecode(v);
    return out;
  }
  return value;
}

const worldJson = { encode: worldJsonEncode, decode: worldJsonDecode };
if (typeof module !== 'undefined' && module.exports) module.exports = worldJson;
if (typeof window !== 'undefined') window.__worldJson = worldJson;
