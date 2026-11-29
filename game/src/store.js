
// ---- store.js
// Saved data. In the browser it lives in localStorage; in the desktop (Steam) build it is one JSON file in the
// player's app-data folder, written atomically by the shell, so Steam Cloud can carry it between machines.
const STORE = (() => {
  const D = typeof window !== 'undefined' && window.desktop;
  let data = null, timer = null;
  function load() {
    if (data) return data;
    data = {};
    if (D) { try { data = JSON.parse(D.readSave() || '{}') || {}; } catch (e) { data = {}; } }
    return data;
  }
  function get(k) {
    if (D) { const v = load()[k]; return v === undefined ? null : v; }
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function set(k, v) {
    if (D) {
      load()[k] = String(v);
      // gather a burst of changes into one write
      clearTimeout(timer);
      timer = setTimeout(flush, 250);
      return;
    }
    try { localStorage.setItem(k, String(v)); } catch (e) {}
  }
  function flush() { if (D && data) { clearTimeout(timer); D.writeSave(JSON.stringify(data)); } }
  if (D) addEventListener('beforeunload', flush);
  return { get, set, flush, desktop: !!D };
})();

