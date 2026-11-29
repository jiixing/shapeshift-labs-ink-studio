// ---- ui.js
// Menus, banners, the HUD and the touch controls.
// icons rendered from the real baked models, through the same pixel pipeline
const ICONS = (() => {
  const spec = {
    peach: { model: 'peach', yaw: 0.5, pitch: 0.45 }, foxmask: { model: 'foxmask', yaw: 0.25, pitch: 0.2 }, katana: { model: 'katana', yaw: 0, pitch: 0.15 },
    geta: { model: 'geta', yaw: 0.9, pitch: 0.75 }, coin: { model: 'coin', yaw: 0.6, pitch: 0.9 }, spring: { model: 'spring', yaw: 0.7, pitch: 0.75, fill: 0.95 },
    sake: { model: 'sake', yaw: 0.5, pitch: 0.35 }, whet: { model: 'whet', yaw: 0.6, pitch: 0.7 }, soul: { model: 'soul', yaw: 0, pitch: 0.3 },
    ofuda: { model: 'ofuda', yaw: 0.3, pitch: 1.1, rot: 0.7 }, tomoe: { model: 'tomoe', yaw: 0, pitch: 1.2 }, hero: { model: 'hero', yaw: 0.6, pitch: 0.3 },
    torii: { model: 'torii', yaw: 0.5, pitch: 0.25 }, tanuki: { model: 'tanuki', yaw: 0.4, pitch: 0.3 },
    jizo: { model: 'jizo', yaw: 0.4, pitch: 0.3 }, andon: { model: 'andon', yaw: 0.6, pitch: 0.3 },
    gasha: { model: 'gasha', yaw: 0.5, pitch: 0.3 }, orochi: { model: 'orochi_head', yaw: 0.9, pitch: 0.35 }, raijin: { model: 'raijin', yaw: 0.5, pitch: 0.25 },
    mukade: { model: 'mukade_head', yaw: 0.6, pitch: 0.5 }, izanami: { model: 'izanami', yaw: 0.4, pitch: 0.2 },
    yumi: { model: 'yumi', yaw: 1.75, pitch: 0.1 }
  };
  for (const g of Object.keys(KAMI)) spec['orb_' + g] = { model: 'orb_' + g, yaw: 0, pitch: 0.25, fill: 0.95 };
  const cache = {};
  function bounds(id) {
    const md = ASSETS.models[id];
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const p of md.list) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.min[k] + p.pivot[k]); mx[k] = Math.max(mx[k], p.max[k] + p.pivot[k]); }
    return { c: mn.map((v, k) => (v + mx[k]) / 2), d: Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) };
  }
  function get(name, size) {
    size = size || 40;
    const key = name + '@' + size;
    if (cache[key]) return cache[key];
    const sp = spec[name];
    if (!sp || !ASSETS.models[sp.model]) return null;
    const b = bounds(sp.model);
    const k = ((size * 2) * (sp.fill || 0.86)) / (b.d * 1.05);
    const c = GFX.icon(size, { target: b.c, yaw: sp.yaw ?? 0.5, pitch: sp.pitch ?? 0.4, k }, () => drawModel(sp.model, 0, 0, 0, sp.rot || 0, 1, null, {}));
    return (cache[key] = { canvas: c, url: c.toDataURL() });
  }
  function img(name, cls) {
    const ic = get(name);
    return ic ? `<img class="ico ${cls || ''}" src="${ic.url}" alt="">` : '';
  }
  return { get, img };
})();
const SHRINE_ICON = { vit: 'peach', defy: 'foxmask', strike: 'katana', dash: 'geta', mon: 'coin', favor: 'orb_amaterasu', heal: 'spring', iron: 'jizo', blade: 'whet', brush: 'ofuda', lantern: 'andon', reroll: 'tomoe', gift: 'orb_inari', draw: 'yumi', eye: 'orb_hachiman' };
const UI = (() => {
  const root = document.getElementById('ui');
  const css = `
#ui{position:fixed;inset:0;pointer-events:none;font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",Georgia,serif;color:#e6e1ec}
#ui *{box-sizing:border-box}
.ov{position:fixed;inset:0;display:flex;align-items:center;justify-content:flex-start;flex-direction:column;pointer-events:auto;background:rgba(7,6,11,.82);padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));overflow-y:auto;animation:fin .25s ease}
.ov>:first-child{margin-top:auto}.ov>:last-child{margin-bottom:auto}
@keyframes fin{from{opacity:0}to{opacity:1}}
.ttl{font-size:clamp(34px,9vw,72px);letter-spacing:.12em;color:#f0b23a;text-shadow:0 0 18px rgba(196,43,53,.6),3px 3px 0 #2a0b14;margin:0;text-align:center;line-height:1}
.jp{font-size:clamp(16px,3.6vw,26px);color:#ec5a4c;letter-spacing:.4em;margin:6px 0 2px;text-align:center}
.sub{font-size:clamp(12px,2.6vw,15px);color:#b9b3c7;max-width:560px;text-align:center;line-height:1.55;margin:10px 0}
.btn{pointer-events:auto;background:linear-gradient(#2a0b14,#141220);border:2px solid #c07a22;color:#ffe08a;font:inherit;font-size:clamp(15px,3.4vw,19px);letter-spacing:.14em;padding:12px 28px;margin:6px;cursor:pointer;min-width:200px;box-shadow:0 0 0 2px #07060b,0 4px 0 #07060b;text-transform:uppercase}
::-webkit-scrollbar{width:0;height:0}.sets{display:flex;flex-direction:column;gap:6px;width:min(520px,92vw);margin:8px auto}.seth{color:#f0b23a;letter-spacing:.2em;font-size:12px;margin-top:8px;text-transform:uppercase}.setr{display:flex;justify-content:space-between;align-items:center;width:100%}.setr .sv{color:#ffe08a;min-width:150px;text-align:right}
.btn:hover,.btn:focus{background:linear-gradient(#520f1f,#231f33);outline:none;border-color:#ffe08a}
.btn.sm{min-width:0;padding:7px 12px;font-size:12px;white-space:nowrap}
.cards{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;max-width:980px;margin-top:10px}
.ico{image-rendering:pixelated;image-rendering:crisp-edges;width:80px;height:80px;flex:none}
.btn .ico{width:30px;height:30px;vertical-align:middle;margin:-8px 4px -8px -6px}
.ov .spl{border-color:transparent!important;box-shadow:none!important}
.ov .btn.spl:hover,.ov .btn.spl:focus{filter:brightness(1.35)}
.tc.on{filter:brightness(1.5)}
.tc .ch{background:radial-gradient(circle,#4f2f86 45%,transparent 72%)!important;border:none!important}
.card.spl:hover,.card.spl:focus{filter:brightness(1.2) drop-shadow(0 0 14px var(--c))}
.up .pips i{border-radius:50%;border:none!important;width:9px!important;min-width:9px!important;height:9px!important;background:radial-gradient(circle,#36304a 30%,transparent 72%)!important}
.up .pips i.on{background:radial-gradient(circle,#f3ecff 0,#b99cf0 32%,#8058c8 55%,transparent 75%)!important;box-shadow:none!important}
.route{display:block;width:min(920px,96vw);height:auto;max-height:70vh;object-fit:contain;margin:8px auto 4px;image-rendering:auto}
.card{pointer-events:auto;cursor:pointer;width:min(300px,92vw);display:flex;gap:12px;align-items:flex-start;background:linear-gradient(#1b1729,#0e0c16);border:2px solid var(--c);padding:14px 16px;text-align:left;position:relative;box-shadow:0 0 0 2px #07060b,0 0 22px -6px var(--c);transition:transform .12s}
.card:hover,.card:focus{transform:translateY(-3px);outline:none;box-shadow:0 0 0 2px #07060b,0 0 30px -2px var(--c)}
.card .tx{flex:1;min-width:0}
.card .ico{width:72px;height:72px;margin:-4px -4px 0 -6px;filter:drop-shadow(0 0 10px var(--c))}
.card .slot{font-size:11px;letter-spacing:.2em;color:#8f88a3;text-transform:uppercase}
.card .nm{font-size:20px;color:var(--c);margin:3px 0 6px}
.card .rar{position:absolute;right:12px;top:12px;font-size:11px;letter-spacing:.15em;text-transform:uppercase}
.card .d{font-size:14px;line-height:1.45;color:#e6e1ec;font-family:Georgia,serif}
.card .rep{font-size:12px;color:#ec5a4c;margin-top:8px}
.god{font-size:clamp(22px,5vw,34px);letter-spacing:.2em}
.godt{font-size:13px;color:#8f88a3;letter-spacing:.3em;text-transform:uppercase;margin-bottom:4px}
.row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center}
.shr{display:flex;flex-direction:column;align-items:center;width:100%;margin:auto 0}
.shr .ttl{font-size:clamp(30px,6vw,60px)}
.shr .sub{margin:6px 0}
.wpn{margin:4px 0 2px}.wpn .wl{font-size:12px;letter-spacing:.3em;color:#8f88a3;text-transform:uppercase;margin-right:4px}
.wsel .ico{width:30px;height:30px}
.wdesc{font-size:12.5px;color:#b9b3c7;font-family:Georgia,serif;max-width:640px;text-align:center;line-height:1.4;margin:2px 0 4px}
.ups{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:min(1180px,96vw);margin:8px 0}
.up{background:linear-gradient(#17132380,#0e0c16);border:1px solid #36304a;padding:8px 10px;display:grid;grid-template-columns:54px 1fr;column-gap:10px;align-items:center;position:relative;cursor:pointer;pointer-events:auto}
.up .ico{width:54px;height:54px}
.up .done{color:#73b252;font-size:12px}
.up .buy{min-width:0;padding:5px 10px;font-size:11px}
@media (max-width:980px){.ups{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:640px){.ups{grid-template-columns:repeat(2,minmax(0,1fr))}}
.up .ico{grid-row:1/5;filter:drop-shadow(0 2px 0 #07060b)}
.up.maxed{border-color:#3d7f3d}
.up b{color:#ffe08a;font-weight:normal;font-size:16px}
.up span{font-size:12.5px;color:#b9b3c7;font-family:Georgia,serif}
.up .pips{display:flex;flex-wrap:wrap;gap:3px;margin:3px 0;max-width:100%}
.up .pips i{width:min(14px,8%);min-width:8px;height:6px;background:#231f33;border:1px solid #4f2f86;display:block}
.up .pips i.on{background:linear-gradient(#b99cf0,#8058c8);border-color:#d2c3f7;box-shadow:0 0 6px #8058c8}
.up button{justify-self:start;margin:4px 0 0}
.spirit-badge{display:inline-flex;align-items:center;gap:6px}
.spirit-badge .ico{width:32px;height:32px}
@media (max-height:520px){
  .ttl{font-size:clamp(26px,7vh,42px)} .jp{font-size:14px;margin:2px 0} .sub{font-size:12px;margin:5px 0;max-width:80vw}
  .btn{padding:8px 18px;font-size:14px;min-width:150px;margin:4px}
  .cards{flex-wrap:nowrap;gap:8px;margin-top:4px}
  .card{width:min(270px,31vw);padding:9px 10px;gap:8px} .card .ico{width:48px;height:48px} .card .nm{font-size:16px;margin:2px 0 4px} .card .d{font-size:12px;line-height:1.35}
  .god{font-size:22px} .godt{font-size:11px}
  .ups{grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;width:min(1180px,98vw);margin:4px 0}
  .up{grid-template-columns:34px 1fr;padding:5px 7px;column-gap:6px} .up .ico{width:34px;height:34px} .up b{font-size:12.5px} .up .d{display:none}
  .shr .story,.shr .keys{display:none} .wdesc{font-size:11px;margin:0 0 2px}
  .blist{max-height:44vh}
}
.spirit{color:#b99cf0}
.banner{position:fixed;left:0;right:0;top:22%;text-align:center;pointer-events:none;transition:opacity .6s}
.banner .a{font-size:clamp(24px,6vw,46px);letter-spacing:.2em;color:#ffe08a;text-shadow:3px 3px 0 #2a0b14}
.banner .b{font-size:clamp(13px,3vw,18px);letter-spacing:.35em;color:#ec5a4c;margin-top:6px}
.toast{position:fixed;left:50%;top:14%;transform:translateX(-50%);font-size:clamp(14px,3vw,18px);letter-spacing:.25em;pointer-events:none;text-shadow:2px 2px 0 #07060b;transition:opacity .5s;white-space:nowrap}
#fade{position:fixed;inset:0;background:#07060b;opacity:0;pointer-events:none;transition:opacity .35s}
.tc{position:fixed;pointer-events:auto;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#e6e1ec;font-size:9px;letter-spacing:.14em;user-select:none;-webkit-user-select:none;touch-action:none;
  background:radial-gradient(circle at 50% 38%,rgba(54,48,74,.78),rgba(14,12,22,.82) 70%);border:2px solid rgba(192,122,34,.75);box-shadow:0 0 0 2px rgba(7,6,11,.7),inset 0 0 12px rgba(0,0,0,.6);text-shadow:1px 1px 0 #07060b;transition:transform .06s}
.tc img{image-rendering:pixelated;width:62%;height:62%;pointer-events:none;filter:drop-shadow(0 2px 0 #07060b)}
.tc span{pointer-events:none;margin-top:-2px;opacity:.85}
.tc.on{transform:scale(.92);border-color:#ffe08a;background:radial-gradient(circle,rgba(196,43,53,.75),rgba(42,11,20,.85) 70%)}
.tc .cd{position:absolute;inset:-2px;border-radius:50%;pointer-events:none;background:conic-gradient(rgba(7,6,11,.72) var(--a,0deg),transparent 0)}
.tc .ch{position:absolute;top:-4px;right:-2px;min-width:16px;height:16px;border-radius:8px;background:#4f2f86;border:1px solid #b99cf0;font-size:10px;letter-spacing:0;display:flex;align-items:center;justify-content:center;pointer-events:none}
#stickbase{position:fixed;width:110px;height:110px;border-radius:50%;border:2px dashed rgba(185,179,199,.18);pointer-events:none;display:none}
#stick{position:fixed;width:120px;height:120px;border-radius:50%;border:2px solid rgba(185,179,199,.35);background:rgba(20,18,32,.25);pointer-events:none;display:none}
#knob{position:absolute;width:52px;height:52px;left:34px;top:34px;border-radius:50%;background:rgba(240,178,58,.5);border:2px solid rgba(255,224,138,.7)}
.pause,.fs{position:fixed;right:max(10px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));width:40px;height:40px;pointer-events:auto;background:rgba(20,18,32,.55);border:2px solid #4d4663;color:#e6e1ec;font-size:16px;cursor:pointer;display:none;z-index:5;padding:0}
.fs{right:calc(max(10px,env(safe-area-inset-right)) + 46px);width:32px;height:32px;top:calc(max(10px,env(safe-area-inset-top)) + 4px);display:flex;align-items:center;justify-content:center}
.fs svg{width:16px;height:16px}
.ov{z-index:3}
.blist{display:flex;flex-direction:column;gap:6px;width:min(560px,94vw);margin:10px 0;max-height:46vh;overflow:auto}
.bl{display:flex;gap:10px;align-items:baseline;background:#120f1c;border-left:3px solid var(--c);padding:6px 10px;font-size:13px}
.bl b{color:var(--c);font-weight:normal;min-width:120px}
.bl span{color:#b9b3c7;font-family:Georgia,serif}
.keys{font-size:12px;color:#8f88a3;line-height:1.7;text-align:center;font-family:Georgia,serif}
.stat{font-size:15px;color:#b9b3c7;margin:3px 0;font-family:Georgia,serif}
`;
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  root.innerHTML = '<div id="fade"></div><div id="stick"><div id="knob"></div></div><button class="pause" id="pausebtn">II</button><button class="fs" id="fsbtn" aria-label="Full screen"><svg viewBox="0 0 16 16" fill="none" stroke="#e6e1ec" stroke-width="2"><path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4"/></svg></button>';
  const fadeEl = document.getElementById('fade');
  let ov = null;
  function close() {
    if (ov) { ov.remove(); ov = null; }
  }
  function overlay(html) {
    close();
    ov = document.createElement('div');
    ov.className = 'ov';
    ov.innerHTML = html;
    root.appendChild(ov);
    const o2 = ov;
    requestAnimationFrame(() => {
      SPL.dress(o2);
      SPL.textify(o2);
      // text that changes later (toggles) is redrawn as splats too
      const mo = new MutationObserver(muts => {
        if (muts.every(m => [...m.addedNodes, ...m.removedNodes].every(q => q.className === 'splt'))) return;
        requestAnimationFrame(() => { SPL.textify(o2); SPL.dress(o2); });
      });
      mo.observe(o2, { childList: true, characterData: true, subtree: true });
    });
    const b = ov.querySelector('.btn,.card');
    if (b && !INPUT.touch) setTimeout(() => b.focus(), 50);
    return ov;
  }
  function on(sel, fn) {
    ov.querySelectorAll(sel).forEach(el => el.addEventListener('click', e => { SFX.init(); SFX.play('ui'); fn(el, e); }));
  }
  function fade(out, cb) {
    fadeEl.style.opacity = out ? 1 : 0;
    if (cb) setTimeout(cb, 380);
  }
  function banner(a, b, t) {
    const el = document.createElement('div');
    el.className = 'banner';
    el.innerHTML = `<div class="a">${a}</div><div class="b">${b || ''}</div>`;
    root.appendChild(el);
    requestAnimationFrame(() => SPL.textify(el));
    setTimeout(() => (el.style.opacity = 0), t * 1000);
    setTimeout(() => el.remove(), t * 1000 + 700);
  }
  let toastEl = null;
  function toast(s, c) {
    if (toastEl) toastEl.remove();
    const el = (toastEl = document.createElement('div'));
    el.className = 'toast';
    el.style.color = c || '#e6e1ec';
    el.textContent = s;
    root.appendChild(el);
    requestAnimationFrame(() => SPL.textify(el));
    setTimeout(() => (el.style.opacity = 0), 1500);
    setTimeout(() => el.remove(), 2100);
  }
  // ---------------------------------------------------------------- the Shrine (title screen)
  // pixel art on: the palette look; off: smooth full-resolution splats
  function setPixelArt(on) {
    GFX.fine = !on;
    G.save.fine = GFX.fine;
    GAME.saveMeta();
    if (window.__resize) window.__resize();
  }
  function shrine() {
    G.state = 'title';
    const S = G.save;
    const ups = SHRINE.map(u => {
      const r = S.up[u.id] || 0;
      const maxed = r >= u.max;
      const cost = maxed ? 0 : u.cost(r);
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('');
      return `<div class="up ${maxed ? 'maxed' : ''}" data-id="${u.id}">${ICONS.img(SHRINE_ICON[u.id])}<b>${u.name}</b><span class="d">${u.txt}</span><div class="pips">${pips}</div>
        ${maxed ? `<span class="done">${t('up.complete')}</span>` : `<button class="btn sm buy" data-id="${u.id}" ${S.spirit < cost ? 'style="opacity:.45"' : ''}>${t('up.offer', { c: cost })}</button>`}</div>`;
    }).join('');
    // the bow is bought from the tanuki first
    const W = S.weapon === 'bow' && S.bowUnlocked ? 'bow' : 'katana';
    const WPN = {
      katana: { name: 'Katana', icon: 'katana', txt: "Her grandmother's sword. Fast three-strike combos up close, a spinning Special, full health." },
      bow: { name: 'Sacred Bow', icon: 'yumi', txt: 'Hamayumi. Spirit arrows that hit harder the further they fly and burst into a shard for each kami you carry, up to five. Special looses a fan of arrows. Glass cannon: 30% less health.' }
    };
    for (const k in WPN) { WPN[k].name = t('w.' + k); WPN[k].txt = t('w.' + k + '.txt'); }
    overlay(`<div class="shr">
      <div class="jp">黄泉帰り</div>
      <h1 class="ttl">YOMIGAERI</h1>
      <div class="sub story">${t('title.story')}</div>
      <div class="row"><button class="btn go">${S.runs ? t('title.again') : t('title.begin')}</button></div>
      <div class="sub stats"><span class="spirit-badge">${ICONS.img('soul')}<span class="spirit" style="font-size:18px">${t('title.stats', { s: S.spirit })}</span></span> · ${t('title.statline', { r: S.runs, w: S.wins, b: S.best })}</div>
      <div class="row wpn"><span class="wl">${t('title.weapon')}</span>${['katana', 'bow'].map(k => k === 'bow' && !S.bowUnlocked ? `<button class="btn sm wsel locked" data-w="lock" style="--c:#3a3350;opacity:.55">${ICONS.img(WPN[k].icon)}${t('title.locked')}</button>` : `<button class="btn sm wsel ${k === W ? 'cur' : ''}" data-w="${k}" style="--c:${k === W ? '#ffe08a' : '#6a5d86'}">${ICONS.img(WPN[k].icon)}${WPN[k].name}</button>`).join('')}</div>
      <div class="wdesc">${S.bowUnlocked ? WPN[W].txt : WPN[W].txt + ' ' + t('title.bowHint')}</div>
      <div class="ups">${ups}</div>
      <div class="keys">${INPUT.pad ? t('keys.pad') : INPUT.touch ? t('keys.touch') : t('keys.desk')}</div>
      <div class="row" style="margin-top:6px"><button class="btn sm opts">${t('btn.settings')}</button>${window.desktop ? `<button class="btn sm quitapp">${t('btn.quit')}</button>` : ''}</div>
      </div>`);
    fitShrine();
    on('.opts', () => settings(shrine));
    on('.quitapp', () => { STORE.flush(); window.desktop.quit(); });
    on('.wsel', el => { if (el.dataset.w === 'lock') { SFX.play('deny'); toast(t('title.lockedToast'), '#f0b23a'); return; } S.weapon = el.dataset.w; GAME.saveMeta(); SFX.play('boon'); shrine(); });
    on('.up', (el, e) => { if (e.target.closest('.buy')) return; const u = SHRINE.find(x => x.id === el.dataset.id); if (u) toast(u.name + ': ' + u.txt, '#ffe08a'); });
    on('.go', () => { close(); SFX.init(); if (!S.seenIntro) intro(); else start(); });
    on('.buy', el => {
      const u = SHRINE.find(x => x.id === el.dataset.id);
      const r = S.up[u.id] || 0;
      const c = u.cost(r);
      if (S.spirit < c || r >= u.max) { SFX.play('deny'); return; }
      S.spirit -= c;
      S.up[u.id] = r + 1;
      GAME.saveMeta();
      SFX.play('boon');
      shrine();
    });
  }
  // ---------------------------------------------------------------- settings: each row is one button; click (or left/right on a pad) changes it
  function settings(back) {
    const prev = G.state;
    const rows = [
      { h: 'set.display' },
      ...(window.desktop ? [{ k: 'fullscreen', l: 'set.fullscreen', v: [true, false], f: v => t(v ? 'v.on' : 'v.off') }] : []),
      { k: 'pixel', l: 'set.pixel', v: [false, true], f: v => t(v ? 'v.on' : 'v.off'), get: () => !GFX.fine, set: v => setPixelArt(v) },
      { k: 'flash', l: 'set.flash', v: ['full', 'reduced'], f: v => t('v.' + v) },
      { k: 'shake', l: 'set.shake', v: [0, 25, 50, 75, 100], f: v => v + '%' },
      { h: 'set.audio' },
      { k: 'music', l: 'set.music', v: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], f: v => '▮'.repeat(v) + '▯'.repeat(10 - v) },
      { k: 'sfx', l: 'set.sfx', v: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], f: v => '▮'.repeat(v) + '▯'.repeat(10 - v) },
      { h: 'set.play' },
      { k: 'numbers', l: 'set.numbers', v: [true, false], f: v => t(v ? 'v.on' : 'v.off') },
      { k: 'gore', l: 'set.gore', v: ['full', 'reduced', 'off'], f: v => t('v.' + v) },
      { k: 'perf', l: 'set.perf', v: [false, true], f: v => t(v ? 'v.on' : 'v.off') },
      { k: 'lang', l: 'set.lang', v: I18N.langs, f: v => I18N.names[v] }
    ];
    const val = r => r.get ? r.get() : SETTINGS[r.k];
    overlay(`<div class="god" style="color:#e6e1ec">${t('set.title')}</div><div class="sets">${rows.map((r, i) => r.h ? `<div class="seth">${t(r.h)}</div>` : `<button class="btn sm setr" data-i="${i}" data-adj="1"><span class="sl">${t(r.l)}</span><span class="sv">◂ ${r.f(val(r))} ▸</span></button>`).join('')}</div>
      <div class="row"><button class="btn setback">${t('btn.back')}</button></div>`);
    const step = (el, d) => {
      const r = rows[+el.dataset.i];
      const j = (r.v.indexOf(val(r)) + d + r.v.length) % r.v.length, v = r.v[j];
      if (r.set) r.set(v); else SETTINGS[r.k] = v;
      SETTINGS.save(); SETTINGS.apply();
      if (r.k === 'lang') { settings(back); return; }
      el.querySelector('.sv').textContent = '◂ ' + r.f(v) + ' ▸';
      SFX.play('ui');
    };
    on('.setr', el => step(el, 1));
    ov.querySelectorAll('.setr').forEach(el => el.addEventListener('adjust', e => step(el, e.detail)));
    on('.setback', () => { G.state = prev; back(); });
  }
  // the Shrine always fits the window: the grid picks its columns from the width, then the whole page is scaled down if it is still too tall
  function fitShrine() {
    const w = ov && ov.querySelector('.shr');
    if (!w) return;
    w.style.zoom = 1;
    const avail = innerHeight - 20, h = w.scrollHeight;
    if (h > avail) w.style.zoom = Math.max(0.55, avail / h).toFixed(3);
  }
  addEventListener('resize', () => { if (G.state === 'title' && ov && ov.querySelector('.shr')) { fitShrine(); requestAnimationFrame(() => { SPL.dress(ov); SPL.textify(ov); }); } });
  function intro() {
    overlay(`<div class="jp">はじまり</div>
      <div class="sub" style="font-size:16px;max-width:620px">The Kojiki tells how Izanagi went down to Yomi to bring back his wife, how he ran from her, and how he threw peaches at what came after him.<br><br>
      Nagi had no one to come down for her. She woke in the dark with only her grandmother's sword and a fox mask, and she began to climb.<br><br>
      <span style="color:#ffe08a">Six kami will offer boons as you go: take them, combine them, and change how you fight. When you fall, you wake at the Shrine of Return. The spirit you gathered stays with you.</span></div>
      <button class="btn go">Climb</button>`);
    on('.go', () => { G.save.seenIntro = true; GAME.saveMeta(); close(); start(); });
  }
  function start() {
    fade(true, () => {
      GAME.newRun();
      fade(false);
      document.getElementById('pausebtn').style.display = 'block';
    });
  }
  // ---------------------------------------------------------------- boons
  function boonCard(b, i, extra) {
    const d = BOON_BY_ID[b.id];
    const god = d.god ? KAMI[d.god] : KAMI[d.gods[0]];
    const col = d.gods ? '#ffe08a' : god.color;
    const rr = RARITY[b.rarity];
    const cur = d.slot && d.slot !== 'passive' ? G.run.boons.find(x => BOON_BY_ID[x.id].slot === d.slot) : null;
    const icon = d.gods ? ICONS.img('orb_' + d.gods[0]) : ICONS.img('orb_' + d.god);
    return `<div class="card" tabindex="0" data-i="${i}" style="--c:${col}">${icon}<div class="tx">
      <div class="slot">${d.gods ? 'Duo · ' + d.gods.map(g => KAMI[g].name).join(' + ') : SLOT_NAMES[d.slot]}</div>
      <div class="rar" style="color:${rr.color}">${d.fixed ? '' : rr.name}${b.level > 1 ? ' · Lv ' + b.level : ''}</div>
      <div class="nm">${d.name}</div>
      <div class="d">${d.txt(boonValue(b))}</div>
      ${extra || (cur ? `<div class="rep">Replaces ${BOON_BY_ID[cur.id].name}</div>` : '')}</div></div>`;
  }
  function boonChoice(god, done) {
    const offers = GAME.boonOffers(god);
    const K = KAMI[god];
    if (!offers.length) {
      // every boon of this kami taken: a sake instead
      sakeChoice(done);
      return;
    }
    overlay(`<div class="godt">${K.title}</div><div class="god" style="color:${K.color}">${K.name}</div>
      <div class="sub" style="margin:4px 0">"${pickr(GODLINES[god])}"</div>
      <div class="cards">${offers.map((b, i) => boonCard(b, i)).join('')}</div>
      ${G.run.rerolls > 0 ? `<div class="row"><button class="btn sm reroll">${ICONS.img('tomoe')} Fate Ofuda: draw again (${G.run.rerolls} left)</button></div>` : ''}`);
    on('.card', el => {
      GAME.takeBoon(offers[+el.dataset.i]);
      SFX.play('boon');
      close();
      done();
    });
    on('.reroll', () => {
      G.run.rerolls--;
      SFX.play('cast');
      close();
      boonChoice(god, done);
    });
    keyCards();
  }
  function sakeChoice(done) {
    const owned = G.run.boons.filter(b => !BOON_BY_ID[b.id].fixed);
    if (!owned.length) { G.player.maxhp += 10; G.player.hp += 10; toast('+10 MAX HEALTH', '#ff9a7a'); done(); return; }
    const pick = owned.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    overlay(`<div class="row">${ICONS.img('sake')}<div><div class="godt">Sacred Sake</div><div class="god" style="color:#f0b23a">Strengthen a Boon</div></div></div>
      <div class="cards">${pick.map((b, i) => boonCard({ id: b.id, rarity: b.rarity, level: b.level + 1 }, i, `<div class="rep" style="color:#73b252">Lv ${b.level} → ${b.level + 1} (was ${boonValue(b)})</div>`)).join('')}</div>`);
    on('.card', el => {
      pick[+el.dataset.i].level++;
      SFX.play('boon');
      close();
      done();
    });
    keyCards();
  }
  function whetChoice(done) {
    const pool = WHETS.filter(w => !G.run.whets.includes(w.id)).sort(() => Math.random() - 0.5).slice(0, 3);
    overlay(`<div class="row">${ICONS.img('whet')}<div><div class="godt">The Swordsmith's Whetstone</div><div class="god" style="color:#36a9c4">Enchant the Blade</div></div></div>
      <div class="cards">${pool.map((w, i) => `<div class="card" tabindex="0" data-i="${i}" style="--c:#36a9c4">${ICONS.img(w.id === 'w_hp' ? 'peach' : w.id === 'w_cast' ? 'ofuda' : w.id === 'w_dstr' ? 'geta' : w.id === 'w_spc' ? 'tomoe' : 'katana')}<div class="tx"><div class="slot">Blade</div><div class="nm">${w.name}</div><div class="d">${w.txt}</div></div></div>`).join('')}</div>`);
    on('.card', el => {
      GAME.takeWhet(pool[+el.dataset.i].id);
      SFX.play('boon');
      close();
      done();
    });
    keyCards();
  }
  function keyCards() {
    const cards = [...ov.querySelectorAll('.card')];
    ov.addEventListener('keydown', e => {
      const i = cards.indexOf(document.activeElement);
      if (e.key === 'ArrowRight' || e.key === 'd') cards[(i + 1) % cards.length].focus();
      if (e.key === 'ArrowLeft' || e.key === 'a') cards[(i - 1 + cards.length) % cards.length].focus();
      if ((e.key === 'Enter' || e.key === ' ') && i >= 0) cards[i].click();
    });
  }

  // ---------------------------------------------------------------- the route map at the end of a run
  const BOSS_ICON = ['gasha', 'orochi', 'raijin', 'izanami'];
  function nodeIcon(n, biome) {
    if (n.kind === 'boss') return n.guardian ? 'mukade' : BOSS_ICON[biome] || 'gasha';
    if (n.kind === 'shop') return 'tanuki';
    if (n.kind === 'spring') return 'spring';
    if (n.reward === 'boon') return 'orb_' + n.god;
    return { peach: 'peach', sake: 'sake', mon: 'coin', spirit: 'soul', whet: 'whet', bossloot: 'peach' }[n.reward] || 'torii';
  }
  function routeMap() {
    return '<canvas class="route"></canvas>';
  }
  // a chamber's floor plan as a little isometric island, the way the game sees it
  const FLOOR = [['#4d4663', '#231f33'], ['#5c4656', '#2a1a22'], ['#6b6382', '#2d2838'], ['#7a5034', '#2b1a14']];
  const bossPlan = {};
  function planOf(b, kind) {
    const k = b + kind;
    if (!bossPlan[k]) { const r = WORLD.generate({ seed: 7 + b, biome: b, kind, doors: 1 }); bossPlan[k] = { N: r.N, M: r.M, g: Array.from(r.g).join('') }; }
    return bossPlan[k];
  }
  function drawPlan(c, plan, cx, cy, cs, b, o) {
    const N = plan.N, M = plan.M, g = plan.g;
    const at = (i, j) => (i < 0 || j < 0 || i >= N || j >= M ? 0 : +g[i * M + j]);
    const P = (i, j) => [cx + (i - j) * cs, cy + (i + j - (N + M) / 2 + 1) * cs * 0.5];
    const dia = (x, y) => { c.beginPath(); c.moveTo(x, y - cs * 0.5); c.lineTo(x + cs, y); c.lineTo(x, y + cs * 0.5); c.lineTo(x - cs, y); c.closePath(); };
    const [top, side] = FLOOR[b] || FLOOR[0];
    c.globalAlpha = o.alpha;
    if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = 12; }
    // cliff sides first, then the floor on top
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) if (at(i, j)) { const [x, y] = P(i, j); dia(x, y + Math.max(2, cs * 0.6)); c.fillStyle = side; c.fill(); }
    c.shadowBlur = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const v = at(i, j);
      if (!v) continue;
      const [x, y] = P(i, j);
      dia(x, y);
      c.fillStyle = v === 2 ? '#1f7391' : (i + j) % 2 ? top : shade(top, 0.9);
      c.fill();
    }
    if (o.ring) {
      c.lineWidth = 1.5; c.strokeStyle = o.ring;
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) if (at(i, j)) {
        const [x, y] = P(i, j);
        c.beginPath();
        if (!at(i, j - 1)) { c.moveTo(x - cs, y); c.lineTo(x, y - cs * 0.5); }
        if (!at(i - 1, j)) { c.moveTo(x, y - cs * 0.5); c.lineTo(x + cs, y); }
        if (!at(i + 1, j)) { c.moveTo(x + cs, y); c.lineTo(x, y + cs * 0.5); }
        if (!at(i, j + 1)) { c.moveTo(x, y + cs * 0.5); c.lineTo(x - cs, y); }
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
    return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
  }
  function drawRoute(won) {
    const cv = ov.querySelector('.route');
    if (!cv || !G.run) return;
    const R = G.run, path = R.path || [];
    const NB = BIOMES.length, NC = CHAMBERS_PER_BIOME;
    const W = 980, RH = 186, H = NB * RH + 8;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    c.imageSmoothingEnabled = false;
    const font = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",Georgia,serif';
    // the lands snake down the page so each joins the next at the same side
    const X = (b, ch) => { const k = b % 2 ? NC - 1 - ch : ch; return 110 + k * 190; };
    const Y = b => b * RH + 78;
    const last = path[path.length - 1];
    const reachedAt = (b, ch) => path.find(n => n.biome === b && n.chamber === ch);
    const isBoss = (b, ch) => ch === NC - 1 || (BIOMES[b].guardian && ch === 2);
    const icon = (name, x, y, sz, a) => {
      const ic = ICONS.get(name, 40);
      if (!ic) return;
      c.globalAlpha = a;
      c.drawImage(ic.canvas, x - sz / 2, y - sz / 2, sz, sz);
      c.globalAlpha = 1;
    };
    const line = (x0, y0, x1, y1, col, w, a, dash) => {
      c.globalAlpha = a; c.setLineDash(dash ? [4, 5] : []);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = w; c.strokeStyle = col; c.stroke();
      c.setLineDash([]); c.globalAlpha = 1;
    };
    const cellFor = plan => Math.min(6.5, 140 / (plan.N + plan.M));
    for (let b = 0; b < NB; b++) {
      const on = last && b <= last.biome;
      c.fillStyle = on ? 'rgba(255,224,138,0.045)' : 'rgba(255,255,255,0.02)';
      c.fillRect(4, b * RH + 6, W - 8, RH - 10);
      c.font = `16px ${font}`;
      c.fillStyle = on ? '#e6e1ec' : '#6c6478';
      c.textAlign = b % 2 ? 'right' : 'left';
      c.fillText(`${BIOMES[b].jp}  ${BIOMES[b].name}`, b % 2 ? W - 16 : 16, b * RH + 26);
    }
    // links first, so the islands sit on top of them
    for (let b = 0; b < NB; b++) for (let ch = 0; ch < NC; ch++) {
      if (reachedAt(b, ch)) continue;
      if (ch > 0) line(X(b, ch - 1), Y(b), X(b, ch), Y(b), '#4a4258', 1.5, 0.6, true);
      else if (b > 0) line(X(b - 1, NC - 1), Y(b - 1), X(b, 0), Y(b), '#4a4258', 1.5, 0.6, true);
    }
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], n = path[i + 1];
      if (!a.opts) continue;
      const others = a.opts.map((o, j) => [o, j]).filter(([o, j]) => j !== a.took);
      others.forEach(([o], k) => {
        const x = X(n.biome, n.chamber) + (k - (others.length - 1) / 2) * 92, y = Y(n.biome) + 68;
        o._x = x; o._y = y;
        line(X(a.biome, a.chamber), Y(a.biome), x, y, '#8a7f9c', 1.2, 0.4, true);
      });
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], n = path[i];
      line(X(a.biome, a.chamber), Y(a.biome), X(n.biome, n.chamber), Y(n.biome), '#ffe08a', 3.5, 0.9);
    }
    // the chambers ahead that were never reached
    for (let b = 0; b < NB; b++) for (let ch = 0; ch < NC; ch++) {
      if (reachedAt(b, ch)) continue;
      const x = X(b, ch), y = Y(b);
      if (isBoss(b, ch)) {
        const pl = planOf(b, 'boss');
        drawPlan(c, pl, x, y, cellFor(pl), b, { alpha: 0.28 });
        icon(BIOMES[b].guardian && ch === 2 ? 'mukade' : BOSS_ICON[b], x, y - 6, 46, 0.35);
      } else {
        c.globalAlpha = 0.6; c.setLineDash([3, 4]); c.strokeStyle = '#4a4258'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(x, y - 22); c.lineTo(x + 44, y); c.lineTo(x, y + 22); c.lineTo(x - 44, y); c.closePath(); c.stroke();
        c.setLineDash([]); c.globalAlpha = 1;
        c.font = `16px ${font}`; c.textAlign = 'center'; c.fillStyle = '#4a4258'; c.fillText('?', x, y + 6);
      }
    }
    // the chambers behind the doors not chosen
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], n = path[i + 1];
      if (!a.opts) continue;
      a.opts.forEach((o, j) => {
        if (j === a.took || o._x === undefined) return;
        if (o.grid) drawPlan(c, o.grid, o._x, o._y, Math.min(3.8, 80 / (o.grid.N + o.grid.M)), n.biome, { alpha: 0.5 });
        icon(nodeIcon(o, n.biome), o._x, o._y - 2, 26, 0.65);
      });
    }
    // the road walked
    path.forEach((n, i) => {
      const x = X(n.biome, n.chamber), y = Y(n.biome);
      const boss = n.kind === 'boss';
      const col = boss ? (n.guardian ? '#f08a3a' : '#ec5a4c') : n.reward === 'boon' && KAMI[n.god] ? KAMI[n.god].color : '#ffe08a';
      const pl = n.grid || planOf(n.biome, n.kind === 'boss' ? 'boss' : 'combat');
      drawPlan(c, pl, x, y, cellFor(pl), n.biome, { alpha: 1, glow: col, ring: col });
      icon(nodeIcon(n, n.biome), x, y - 6, boss ? 50 : 38, 1);
      if (boss && (i < path.length - 1 || won)) { c.font = `bold 12px ${font}`; c.textAlign = 'center'; c.fillStyle = '#73b252'; c.fillText('SLAIN', x, y + 44); }
    });
    if (last) {
      const x = X(last.biome, last.chamber), y = Y(last.biome);
      icon('hero', x + 40, y - 34, 40, 1);
      c.font = `bold 13px ${font}`; c.textAlign = 'center'; c.fillStyle = won ? '#ffe08a' : '#ec5a4c';
      c.fillText(won ? 'ESCAPED' : 'FELL HERE', x, y - 46);
    }
  }
  // ---------------------------------------------------------------- pause, death, victory
  function boonList() {
    const R = G.run;
    if (!R.boons.length && !R.whets.length) return '<div class="sub">No boons yet.</div>';
    return `<div class="blist">${R.boons.map(b => {
      const d = BOON_BY_ID[b.id];
      const c = d.god ? KAMI[d.god].color : '#ffe08a';
      return `<div class="bl" style="--c:${c}"><b>${d.name}${b.level > 1 ? ' ' + b.level : ''}</b><span>${d.txt(boonValue(b))}</span></div>`;
    }).join('')}${R.whets.map(id => { const w = WHETS.find(x => x.id === id); return `<div class="bl" style="--c:#36a9c4"><b>${w.name}</b><span>${w.txt}</span></div>`; }).join('')}</div>`;
  }
  function pause() {
    if (G.state !== 'play') return;
    G.state = 'paused';
    overlay(`<div class="god" style="color:#e6e1ec">${t('pause.title')}</div>
      <div class="sub">${t('pause.where', { w: BIOMES[G.run.biome].name, c: G.run.chamber + 1, n: CHAMBERS_PER_BIOME })}</div>
      ${boonList()}
      <div class="row"><button class="btn res">${t('btn.resume')}</button></div>
      <div class="row"><button class="btn sm opts">${t('btn.settings')}</button><button class="btn sm quit">${t('btn.abandon')}</button></div>`);
    on('.res', resume);
    on('.opts', () => settings(() => { G.state = 'play'; pause(); }));
    on('.quit', () => { close(); GAME.bank(); G.player = null; document.getElementById('pausebtn').style.display = 'none'; shrine(); });
  }
  function resume() {
    close();
    G.state = 'play';
  }
  function runStats() {
    const R = G.run, S = G.stats;
    const mins = Math.floor((performance.now() - S.start) / 60000), secs = Math.floor((performance.now() - S.start) / 1000) % 60;
    return `<div class="stat">${t('stat.reached', { w: BIOMES[R.biome].name, c: R.chamber + 1 })}</div>
      <div class="stat">${t('stat.kills', { k: S.kills, t: mins + ':' + String(secs).padStart(2, '0') })}</div>
      <div class="stat">${t('stat.spirit', { s: `<span class="spirit">${R.spirit}</span>` })}</div>`;
  }
  function death() {
    document.getElementById('pausebtn').style.display = 'none';
    overlay(`<div class="jp">${t('death.jp')}</div><h1 class="ttl" style="font-size:clamp(28px,7vw,52px);color:#ec5a4c">${t('death.title')}</h1>
      <div class="sub">${t('death.sub')}</div>
      ${runStats()}${routeMap()}${boonList()}
      <button class="btn back">${t('btn.shrine')}</button>`);
    drawRoute(false);
    on('.back', () => { G.player = null; shrine(); });
  }
  function victory() {
    document.getElementById('pausebtn').style.display = 'none';
    overlay(`<div class="jp">黄泉帰り</div><h1 class="ttl">${t('win.title')}</h1>
      <div class="sub" style="font-size:16px">Izanami sinks back into her palace and the halls go quiet. At the top of the slope a great stone has been rolled aside, and through the gap there is grey morning light. Nagi steps through it.</div>
      ${runStats()}${routeMap()}
      <div class="sub">Yomi is patient. Escape again with fewer blessings or more haste, and see what the kami say.</div>
      <button class="btn back">${t('btn.shrine')}</button>`);
    drawRoute(true);
    on('.back', () => { G.player = null; shrine(); });
  }
  // ---------------------------------------------------------------- HUD (drawn on a canvas at art-pixel size)
  const hud = document.getElementById('hud');
  const hx = hud.getContext('2d');
  // a second, full-resolution HUD layer for the splat-drawn parts (health, charges, the boss bar)
  const hudS = document.getElementById('hudS');
  const hs = hudS.getContext('2d');
  function bar(x, y, w, h, f, c, bg) {
    hx.fillStyle = '#07060b';
    hx.fillRect(x - 1, y - 1, w + 2, h + 2);
    hx.fillStyle = bg || '#2a0b14';
    hx.fillRect(x, y, w, h);
    hx.fillStyle = c;
    hx.fillRect(x, y, Math.round(w * clamp(f, 0, 1)), h);
  }
  function drawHUD() {
    // the HUD keeps its old pixel size; the world is drawn finer underneath it
    const HS = GFX.hudScale || 1;
    const W = GFX.hudW, H = GFX.hudH;
    const prj = q => { const r = GFX.project(q); return [r[0] / HS, r[1] / HS]; };
    if (hud.width !== W || hud.height !== H) { hud.width = W; hud.height = H; }
    hx.clearRect(0, 0, W, H);
    hx.imageSmoothingEnabled = false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sw = Math.round(innerWidth * dpr), sh = Math.round(innerHeight * dpr);
    if (hudS.width !== sw || hudS.height !== sh) { hudS.width = sw; hudS.height = sh; }
    hs.clearRect(0, 0, sw, sh);
    const K = sw / W;
    // splat text and bars on the fine layer, placed in HUD units
    const ST = (str, x, y, col, sc, align) => SPL.text(hs, str, x * K, y * K, col, K * (sc || 1), align);
    const SB = (x, y, w, h, f, c, bg) => SPL.bar(hs, x * K, y * K, w * K, h * K, f, c, bg || '#2a0b14');
    const P = G.player;
    if (!P || !G.room) return;
    const sc = W > 420 ? 1 : 1;
    // floating numbers
    for (const t of FX.texts) {
      const p = prj([t.x + t.vx * t.t, t.y + t.t * 1.2, t.z]);
      const a = 1 - t.t / t.life;
      hs.globalAlpha = Math.min(1, a * 2);
      ST(t.s, p[0], p[1], t.color, t.big && t.t < 0.12 ? 2 : 1, 'center');
    }
    hs.globalAlpha = 1;
    // health, charges and the special, all laid down as splats on the fine layer
    const top = 6;
    const hw = Math.min(110, Math.round(W * 0.32));
    hs.imageSmoothingEnabled = true;
    SPL.bed(hs, 4 * K, 0, (hw + 14 + P.defy * 8) * K, (top + (P.weapon === 'bow' ? 69 : 58)) * K, 0.32);
    SPL.bar(hs, 7 * K, (top - 1) * K, hw * K, 7 * K, P.hp / P.maxhp, P.hp / P.maxhp < 0.3 ? '#ff9a7a' : '#c42b35', '#2a0b14');
    SPL.text(hs, Math.ceil(P.hp) + '/' + P.maxhp, 8 * K, (top + 10) * K, '#e6e1ec', K);
    for (let i = 0; i < P.defy; i++) SPL.pip(hs, (hw + 15 + i * 8) * K, (top + 3) * K, 2.6 * K, 1, '#f0b23a');
    let y = top + 22;
    // a charge pip per use: spent pips fill back up as they recharge
    const charges = (label, n, max, prog, all, ready) => {
      SPL.text(hs, label, 8 * K, y * K, '#8f88a3', K);
      for (let i = 0; i < max; i++) {
        const f = i < n ? 1 : all || i === n ? prog : 0;
        SPL.pip(hs, (38 + i * 9) * K, (y + 3.5) * K, 3 * K, f, ready);
      }
    };
    charges('DASH', P.dashes, P.dashMax, P.dashes < P.dashMax ? 1 - clamp(P.dashCd / (P.dashCdMax || 0.55), 0, 1) : 1, true, '#b99cf0');
    y += 11;
    charges('CAST', P.casts, P.castMax, P.casts < P.castMax ? 1 - clamp(P.castCd / (P.castCdMax || 3.2), 0, 1) : 1, false, '#e6e1ec');
    y += 11;
    SPL.text(hs, 'SPEC', 8 * K, y * K, P.specialDenied > 0 ? '#ec5a4c' : '#8f88a3', K);
    const sf = P.specialCd > 0 ? 1 - P.specialCd / (P.specialCdMax || 1.5) : 1;
    SPL.bar(hs, 36 * K, (y + 1) * K, 24 * K, 5 * K, sf, sf >= 1 ? '#f0b23a' : '#8058c8');
    if (P.weapon === 'bow') {
      // the next arrow being nocked
      y += 11;
      const rf = P.reload > 0 ? 1 - P.reload / (P.reloadMax || 0.6) : 1;
      SPL.text(hs, 'DRAW', 8 * K, y * K, '#8f88a3', K);
      SPL.bar(hs, 36 * K, (y + 1) * K, 24 * K, 5 * K, rf, rf >= 1 ? '#e8d39a' : '#6a5d86');
    }
    if (P.shield) SPL.text(hs, 'GRACE', 8 * K, (y + 11) * K, '#b99cf0', K);
    hs.globalAlpha = 1;
    // money, spirit, chamber
    const R = G.run;
    const rx = W - 6 - Math.ceil((98 * W) / innerWidth);
    const ci = ICONS.get('coin', 14), si = ICONS.get('soul', 14);
    ST(R.mon, rx, top, '#f0b23a', 1, 'right');
    if (ci) hx.drawImage(ci.canvas, rx - FONT.width(String(R.mon)) - 17, top - 3);
    ST(R.spirit, rx, top + 12, '#b99cf0', 1, 'right');
    if (si) hx.drawImage(si.canvas, rx - FONT.width(String(R.spirit)) - 16, top + 8);
    ST(['I', 'II', 'III', 'IV'][R.biome] + '-' + (R.chamber + 1), rx, top + 24, '#8f88a3', 1, 'right');
    // boons as small coloured pips along the bottom left
    let bx = 8;
    for (const b of R.boons) {
      const d = BOON_BY_ID[b.id];
      const c = d.god ? KAMI[d.god].color : '#ffe08a';
      SPL.pip(hs, (bx + 3.5) * K, (H - 8.5) * K, 4 * K, 1, c);
      ST((d.slot || 'd')[0], bx + 1.5, H - 12, '#07060b');
      bx += 10;
    }
    // boss
    const B = G.boss;
    if (B && !B.dead && !B.hidden) {
      const bw = Math.min(220, W - 120);
      const bxp = Math.round((W - bw) / 2);
      SPL.bed(hs, (bxp - 6) * K, (H - 34) * K, (bw + 12) * K, 26 * K, 0.35);
      SPL.text(hs, G.boss && G.boss.guardian ? BIOMES[R.biome].guardianName : BIOMES[R.biome].bossName, (W / 2) * K, (H - 31) * K, '#ffe08a', K, 'center');
      SPL.bar(hs, bxp * K, (H - 19) * K, bw * K, 6 * K, B.hp / B.maxhp, B.phase >= 2 ? '#ec5a4c' : '#c42b35', '#2a0b14');
      if (B.heads) {
        // the serpent's heads: a pip each under the bar, and a small bar over every head still fighting
        B.heads.forEach((h, i) => SPL.pip(hs, (W / 2 + (i - (B.heads.length - 1) / 2) * 11) * K, (H - 7) * K, 3.2 * K, h.dead ? 0 : 1, '#9cf06b'));
        for (const h of B.heads) if (!h.dead) {
          const g = prj([h.x, h.y + 1.3, h.z]);
          SB(g[0] - 14, g[1], 28, 2.6, h.hp / h.maxhp, '#9cf06b', '#13240f');
        }
      }
    }
    // foe health pinned under each foe's feet: projected from its ground point every frame, so it never drifts
    for (const e of G.foes) {
      if (e.boss || e.dead || e.spawning > 0) continue;
      const TT = e.tier ? TIERS[e.tier] : null;
      if (!TT && e.hp >= e.maxhp && e.armor >= e.maxArmor) continue;
      const g = prj([e.x, 0, e.z]);
      const w = Math.round(12 + e.r * e.scale * 14);
      const x = Math.round(g[0] - w / 2), y = Math.round(g[1] + 4 + e.r * e.scale * 3);
      SB(x, y, w, 2.4, e.hp / e.maxhp, TT ? TT.bar : '#c42b35');
      if (e.maxArmor) SB(x, y + 4, w, 2, e.armor / e.maxArmor, '#b9b3c7', '#231f33');
      // rank marks: one or two pips in the rank's colour, left of the bar
      if (TT) for (let i = 0; i < e.tier; i++) SPL.pip(hs, (x - 4 - i * 5) * K, (y + 1.2) * K, 1.6 * K, 1, TT.bar);
      if (e.burn && e.burn.n) ST('*' + e.burn.n, x + w + 2, y - 3, '#ff9a7a');
    }
    // door labels and shop prices
    if (G.doorsOpen) for (const d of G.room.doors) {
      if (!d.next) continue;
      const near = Math.hypot(P.x - d.x, P.z - d.z) < 4.5;
      if (!near) continue;
      const p = prj([d.x, 3.6, d.z]);
      const n = d.next;
      const label = n.kind === 'boss' ? 'DANGER' : n.reward === 'boon' ? KAMI[n.god].name : REWARDS[n.reward].name;
      ST(label, p[0], p[1], n.reward === 'boon' ? KAMI[n.god].color : n.kind === 'boss' ? '#ec5a4c' : '#ffe08a', 1, 'center');
    }
    for (const k of G.pickups) if (k.price !== undefined) {
      const p = prj([k.x, 1.7, k.z]);
      ST(k.price + ' MON', p[0], p[1], R.mon >= k.price ? '#f0b23a' : '#8a1a2a', 1, 'center');
      const nm = k.kind === 'boon' ? KAMI[k.god].name : k.kind === 'heal' ? 'HEAL 30' : k.kind === 'bow' ? 'SACRED BOW' : REWARDS[k.kind] ? REWARDS[k.kind].name : '';
      ST(nm, p[0], p[1] + 10, '#b9b3c7', 1, 'center');
    }
    if (G.merchant) {
      const p = prj([G.merchant.x, 2.6, G.merchant.z]);
      ST('BUY SOMETHIN?', p[0], p[1], '#e6e1ec', 1, 'center');
    }
    // zoom level, briefly, after a change
    const zt = (performance.now() - (G.zoomT || -9999)) / 1000;
    if (zt < 1.2) {
      hs.globalAlpha = Math.min(1, (1.2 - zt) * 3);
      ST('ZOOM ' + G.zoom.toFixed(2) + 'X', W / 2, 8, '#ffe08a', 1, 'center');
      hs.globalAlpha = 1;
    }
    // first chamber hints
    if (R.depth === 0 && G.time < 9 && G.state === 'play') {
      const s = INPUT.touch ? 'MOVE WITH YOUR LEFT THUMB' : 'WASD MOVE  SPACE DASH  CLICK ATTACK';
      ST(s, W / 2, INPUT.touch ? 52 : H - 46, '#e6e1ec', 1, 'center');
    }
  }
  // ---------------------------------------------------------------- touch controls
  // touch buttons: icons from the real models, laid out in an arc around Attack, sized to the screen
  const TB = {};
  function touchControls() {
    const defs = [
      { id: 'attack', label: 'ATTACK', icon: 'katana', big: true },
      { id: 'dash', label: 'DASH', icon: 'geta', ang: 180 },
      { id: 'cast', label: 'CAST', icon: 'ofuda', ang: 128 },
      { id: 'special', label: 'SPECIAL', icon: 'tomoe', ang: 82 }
    ];
    for (const d of defs) {
      const b = document.createElement('div');
      b.className = 'tc';
      const ic = ICONS.get(d.icon);
      b.innerHTML = (ic ? `<img src="${ic.url}" alt="">` : '') + `<span>${d.label}</span><div class="cd"></div>` + (d.id === 'dash' || d.id === 'cast' ? '<div class="ch"></div>' : '');
      const down = e => { e.preventDefault(); SFX.init(); INPUT.press(d.id); INPUT.held[d.id] = true; b.classList.add('on'); };
      const up = e => { e.preventDefault(); INPUT.held[d.id] = false; b.classList.remove('on'); };
      b.addEventListener('touchstart', down, { passive: false });
      b.addEventListener('touchend', up, { passive: false });
      b.addEventListener('touchcancel', up, { passive: false });
      b.dataset.tc = 1;
      root.appendChild(b);
      TB[d.id] = { el: b, d, cd: b.querySelector('.cd'), ch: b.querySelector('.ch') };
    }
    const base = document.createElement('div');
    base.id = 'stickbase';
    root.appendChild(base);
    TB.base = base;
    layoutButtons();
    addEventListener('resize', layoutButtons);
  }
  function layoutButtons() {
    if (!TB.attack) return;
    const vw = innerWidth, vh = innerHeight, land = vw > vh;
    const big = Math.round(clamp(Math.min(vw, vh) * (land ? 0.27 : 0.22), 74, 118));
    const small = Math.round(big * 0.66);
    const margin = land ? 26 : 18;
    const cx = vw - margin - big / 2, cy = vh - margin - big / 2;
    const R = big / 2 + small / 2 + 12;
    const place = (t, x, y, sz) => {
      Object.assign(t.el.style, { width: sz + 'px', height: sz + 'px', left: `calc(${x - sz / 2}px - env(safe-area-inset-right))`, top: `calc(${y - sz / 2}px - env(safe-area-inset-bottom))`, fontSize: (sz > 80 ? 11 : 9) + 'px' });
    };
    place(TB.attack, cx, cy, big);
    for (const k of ['dash', 'cast', 'special']) {
      const a = (TB[k].d.ang * Math.PI) / 180;
      place(TB[k], cx + Math.cos(a) * R, cy - Math.sin(a) * R, small);
    }
    // a faint ring shows where the move stick lives
    Object.assign(TB.base.style, { left: `calc(${margin + 18}px + env(safe-area-inset-left))`, top: vh - margin - 128 + 'px' });
    // splat rings and splat labels on every control
    requestAnimationFrame(() => {
      for (const k of ['attack', 'dash', 'cast', 'special']) {
        const el = TB[k].el, was = el.style.display;
        el.style.display = 'flex';
        SPL.dressRound(el, k === 'attack' ? '#c07a22' : '#8f6aa8', '#231f33');
        SPL.textify(el);
        el.style.display = was;
      }
      for (const id of ['stick', 'knob', 'stickbase']) {
        const el = document.getElementById(id);
        if (!el) continue;
        const was = el.style.display;
        el.style.display = 'block';
        SPL.dressRound(el, id === 'knob' ? '#f0b23a' : '#8f88a3', id === 'knob' ? '#7a4a12' : null);
        el.style.display = was;
      }
    });
  }
  // the pause and full-screen buttons are always there: splat frames and splat labels for them too
  function dressChrome() {
    for (const id of ['pausebtn', 'fsbtn']) {
      const el = document.getElementById(id);
      if (!el) continue;
      const was = el.style.display;
      el.style.display = id === 'pausebtn' ? 'block' : 'flex';
      SPL.dress({ querySelectorAll: () => [el] });
      el.style.webkitTextFillColor = 'transparent';
      el.style.display = was;
    }
  }
  setTimeout(dressChrome, 300);
  addEventListener('resize', () => setTimeout(dressChrome, 100));
  function updateButtons() {
    if (!TB.attack) return;
    const show = G.state === 'play' && !!G.player;
    for (const k of ['attack', 'dash', 'cast', 'special']) TB[k].el.style.display = show ? 'flex' : 'none';
    TB.base.style.display = show && !INPUT.stick ? 'block' : 'none';
    if (!show) return;
    const P = G.player;
    if (TB.attack.w !== P.weapon) {
      // the big button shows the weapon in hand
      TB.attack.w = P.weapon;
      const ic = ICONS.get(P.weapon === 'bow' ? 'yumi' : 'katana');
      const img = TB.attack.el.querySelector('img'), sp = TB.attack.el.querySelector('span');
      if (img && ic) img.src = ic.url;
      if (sp) { sp.textContent = P.weapon === 'bow' ? 'SHOOT' : 'ATTACK'; SPL.textify(sp); }
    }
    if (TB.dash.ch.textContent !== String(P.dashes)) { TB.dash.ch.textContent = P.dashes; SPL.textify(TB.dash.ch); }
    TB.dash.cd.style.setProperty('--a', (P.dashes <= 0 ? clamp(P.dashCd / (P.dashCdMax || 0.55), 0, 1) * 360 : 0) + 'deg');
    if (TB.cast.ch.textContent !== String(P.casts)) { TB.cast.ch.textContent = P.casts; SPL.textify(TB.cast.ch); }
    TB.cast.cd.style.setProperty('--a', (P.casts <= 0 ? clamp(P.castCd / (P.castCdMax || 3.2), 0, 1) * 360 : 0) + 'deg');
    TB.special.cd.style.setProperty('--a', (P.specialCd > 0 ? clamp(P.specialCd / (P.specialCdMax || 1.5), 0, 1) * 360 : 0) + 'deg');
    TB.special.el.style.opacity = P.specialCd > 0 ? 0.6 : 1;
    TB.dash.el.style.opacity = P.dashes > 0 ? 1 : 0.6;
    TB.cast.el.style.opacity = P.casts > 0 ? 1 : 0.6;
  }
  // full screen: hidden where the browser cannot do it (iPhone Safari)
  const fsBtn = document.getElementById('fsbtn');
  const fsEl = document.documentElement;
  const canFs = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen) && (document.fullscreenEnabled || document.webkitFullscreenEnabled);
  if (canFs) fsBtn.style.display = 'flex';
  fsBtn.addEventListener('click', async () => {
    SFX.init();
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl, { navigationUI: 'hide' });
    } catch (e) {
      toast('FULL SCREEN NOT ALLOWED HERE', '#ec5a4c');
    }
  });
  document.getElementById('pausebtn').addEventListener('click', () => { SFX.init(); if (G.state === 'play') pause(); else if (G.state === 'paused') resume(); });
  const GODLINES = {
    raijin: ['The sky is louder than the dead. Let them hear it.', 'Strike, child. I will strike after you.', 'Even Yomi has a ceiling, and I am above it.'],
    fujin: ['Light feet leave no footprints for the dead to follow.', 'Run with my breath at your back.', 'The wind does not stay anywhere. Neither should you.'],
    amaterasu: ['I hid in a cave once, and the world went dark. Do not hide.', 'Carry a little of the morning down there.', 'Burn a path. I will light the rest.'],
    tsukuyomi: ['The dark is mine as much as hers. Walk in it.', 'Let them strike your shadow instead.', 'I see you even there. Especially there.'],
    susanoo: ['I cut a serpent eight ways once. Your turn.', 'The tide always goes out. Make them go with it.', 'Wild and unwise, they called me. They were right. Take this.'],
    inari: ['A fox always knows the way out.', 'Rice, coins, luck: I give all three, if you can keep them.', 'Clever is better than strong. You can be both.'],
    hachiman: ['Draw, breathe, loose. Then do it again.', 'I have guarded warriors for a thousand years. I will guard you up this slope.', 'A bow is a promise kept at a distance.'],
    benzaiten: ['Every river sings if you listen. Let it sing for you.', 'Strike true and the note will ring on after.', 'Fortune favours those who keep moving, like water.'],
    uzume: ['I danced the sun out of her cave. I can dance you out of this one.', 'Laugh at them. The dead hate laughter.', 'Keep the rhythm, little one. Never let it stop.']
  };
  return { updateButtons, shrine, settings, banner, toast, fade, boonChoice, sakeChoice, whetChoice, pause, resume, death, victory, drawHUD, touchControls, close };
})();

