// ---- settings.js
// Player settings, kept apart from progress. apply() pushes them into the systems that use them.
const SETTINGS = (() => {
  const KEY = 'yomigaeri_settings';
  const S = { lang: 'en', fullscreen: true, music: 7, sfx: 8, shake: 100, flash: 'full', numbers: true, gore: 'full', perf: false };
  try { Object.assign(S, JSON.parse(STORE.get(KEY) || '{}')); } catch (e) {}
  // first run: follow the system language
  if (!STORE.get(KEY) && typeof navigator !== 'undefined' && /^ja\b/.test(navigator.language || '')) S.lang = 'ja';
  function save() { STORE.set(KEY, JSON.stringify(S)); }
  function apply() {
    I18N.lang = S.lang;
    if (typeof SFX !== 'undefined' && SFX.setVolume) { SFX.setVolume('music', S.music / 10); SFX.setVolume('sfx', S.sfx / 10); }
    if (window.desktop) window.desktop.setFullscreen(S.fullscreen);
  }
  return Object.assign(S, { save, apply });
})();

