// ---- i18n.js
// Every word the player reads, in English and Japanese. t('key', {n: 3}) fills {n}. Game data (boons, foes, upgrades)
// carries its own `ja` fields as they are translated; tr(obj, 'name') picks the right one.
// The Japanese here is a first draft and must be checked by a native reader before release.
const I18N = (() => {
  const STR = {
    en: {
      'title.story': 'Return from Yomi. Nagi has died and woken in the land of the dead. The kami of the living world reach down to help her fight her way back up the slope of Yomotsu Hirasaka.',
      'title.begin': 'Begin the escape', 'title.again': 'Descend again',
      'title.stats': '{s} spirit', 'title.statline': 'Shrine of Return · runs {r} · escapes {w} · deepest chamber {b}',
      'title.weapon': 'Weapon', 'title.locked': 'Locked', 'title.lockedToast': 'Sold by the tanuki merchant',
      'title.bowHint': 'A sacred bow can be bought from the tanuki merchant in the depths.',
      'w.katana': 'Katana', 'w.katana.txt': "Her grandmother's sword. Fast three-strike combos up close, a spinning Special, full health.",
      'w.bow': 'Sacred Bow', 'w.bow.txt': 'Hamayumi. Spirit arrows that hit harder the further they fly and burst into a shard for each kami you carry, up to five. Special looses a fan of arrows. Glass cannon: 30% less health.',
      'up.complete': 'Complete', 'up.offer': 'Offer {c}',
      'keys.touch': 'Left thumb: move · Buttons: Attack, Special, Cast, Dash · Pinch to zoom',
      'keys.desk': 'WASD move · Mouse aim · Left click / J attack · Right click / K special · Mouse 4 / Q cast ofuda · Space dash · Wheel or +/- zoom, 0 reset · Esc pause',
      'keys.pad': 'Left stick move · Right stick aim · A attack · X special · Y cast · B dash · Start pause',
      'btn.settings': 'Settings', 'btn.resume': 'Resume', 'btn.abandon': 'Abandon run', 'btn.back': 'Back', 'btn.shrine': 'Return to the Shrine', 'btn.quit': 'Quit game',
      'pause.title': 'Paused', 'pause.where': '{w} · chamber {c} of {n}',
      'death.jp': '黄泉に呑まれる', 'death.title': 'SWALLOWED BY YOMI', 'death.sub': 'You wake at the Shrine of Return with what spirit you carried.',
      'win.title': 'YOU RETURNED',
      'set.title': 'Settings', 'set.display': 'Display', 'set.audio': 'Sound', 'set.play': 'Play', 'set.lang': 'Language',
      'set.fullscreen': 'Full screen', 'set.pixel': 'Pixel art', 'set.music': 'Music volume', 'set.sfx': 'Effects volume',
      'set.shake': 'Screen shake', 'set.flash': 'Flashes', 'set.numbers': 'Damage numbers', 'set.gore': 'Gore', 'set.perf': 'Performance overlay',
      'v.on': 'On', 'v.off': 'Off', 'v.full': 'Full', 'v.reduced': 'Reduced',
      'stat.reached': 'Reached: {w}, chamber {c}', 'stat.kills': 'Foes slain: {k} · Time: {t}', 'stat.spirit': 'Spirit carried home: {s}'
    },
    ja: {
      'title.story': '黄泉からの帰還。命を落としたナギは死者の国で目を覚ます。現世の神々が手を差し伸べ、黄泉比良坂を上って帰る彼女の戦いを助ける。',
      'title.begin': '脱出を始める', 'title.again': 'ふたたび黄泉へ',
      'title.stats': '魂 {s}', 'title.statline': '帰還の社 · 挑戦 {r} · 脱出 {w} · 最深部屋 {b}',
      'title.weapon': '武器', 'title.locked': '未解放', 'title.lockedToast': '狸の商人が売っている',
      'title.bowHint': '神弓は深層の狸の商人から買える。',
      'w.katana': '刀', 'w.katana.txt': '祖母の刀。素早い三連撃、回転する必殺技、体力は満タン。',
      'w.bow': '神弓', 'w.bow.txt': '破魔弓。遠くへ飛ぶほど威力が増す霊矢は、宿した神の数だけ欠片に弾ける(最大五つ)。必殺技は扇状に矢を放つ。体力は三割減。',
      'up.complete': '完了', 'up.offer': '{c} を捧げる',
      'keys.touch': '左手で移動 · ボタン：攻撃、必殺、札、ダッシュ · ピンチでズーム',
      'keys.desk': 'WASD 移動 · マウス 照準 · 左クリック / J 攻撃 · 右クリック / K 必殺 · マウス4 / Q 札 · スペース ダッシュ · ホイール ズーム · Esc 一時停止',
      'keys.pad': '左スティック 移動 · 右スティック 照準 · A 攻撃 · X 必殺 · Y 札 · B ダッシュ · スタート 一時停止',
      'btn.settings': '設定', 'btn.resume': '再開', 'btn.abandon': '挑戦をやめる', 'btn.back': '戻る', 'btn.shrine': '社へ戻る', 'btn.quit': 'ゲーム終了',
      'pause.title': '一時停止', 'pause.where': '{w} · 部屋 {c} / {n}',
      'death.jp': '黄泉に呑まれる', 'death.title': '黄泉に呑まれた', 'death.sub': '持ち帰った魂とともに、帰還の社で目を覚ます。',
      'win.title': '帰還した',
      'set.title': '設定', 'set.display': '表示', 'set.audio': '音', 'set.play': 'プレイ', 'set.lang': '言語',
      'set.fullscreen': 'フルスクリーン', 'set.pixel': 'ドット絵', 'set.music': '音楽の音量', 'set.sfx': '効果音の音量',
      'set.shake': '画面の揺れ', 'set.flash': '閃光', 'set.numbers': 'ダメージ表示', 'set.gore': '流血表現', 'set.perf': 'パフォーマンス表示',
      'v.on': 'オン', 'v.off': 'オフ', 'v.full': '通常', 'v.reduced': '控えめ',
      'stat.reached': '到達：{w}、部屋 {c}', 'stat.kills': '倒した敵：{k} · 時間：{t}', 'stat.spirit': '持ち帰った魂：{s}'
    }
  };
  let lang = 'en';
  function t(k, v) {
    let s = (STR[lang] && STR[lang][k]) ?? STR.en[k] ?? k;
    if (v) s = s.replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
    return s;
  }
  // a data entry's field in the current language, falling back to English
  function tr(o, f) { return (lang !== 'en' && o[f + '_' + lang]) || o[f]; }
  return { t, tr, get lang() { return lang; }, set lang(l) { lang = STR[l] ? l : 'en'; document.documentElement.lang = lang; }, langs: ['en', 'ja'], names: { en: 'English', ja: '日本語' } };
})();
const t = I18N.t;

