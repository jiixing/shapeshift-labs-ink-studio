// ---- main.js
// Input and the main loop.
const INPUT = (() => {
  const keys = {};
  const I = { touch: false, held: {}, pressedQ: {}, stick: null, mouse: null, mouseT: -9 };
  const KEYMAP = { attack: ['KeyJ'], special: ['KeyK'], cast: ['KeyQ', 'KeyL'], dash: ['Space', 'ShiftLeft', 'ShiftRight'] };
  I.press = k => (I.pressedQ[k] = true);
  addEventListener('keydown', e => {
    if (e.repeat) return;
    keys[e.code] = true;
    SFX.init();
    for (const [k, codes] of Object.entries(KEYMAP)) if (codes.includes(e.code)) { if (!e.repeat) I.press(k); I.held[k] = true; } // holding a key is one press, not a stream of them
    if (e.code === 'Escape' || e.code === 'KeyP') { if (G.state === 'play') UI.pause(); else if (G.state === 'paused') UI.resume(); }
    if (e.code === 'Space' && G.state === 'play') e.preventDefault();
    if (e.code === 'Equal' || e.code === 'NumpadAdd') setZoom(G.zoom * 1.1);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') setZoom(G.zoom / 1.1);
    if (e.code === 'Digit0' || e.code === 'Numpad0') setZoom(1);
  });
  addEventListener('keyup', e => {
    keys[e.code] = false;
    for (const [k, codes] of Object.entries(KEYMAP)) if (codes.includes(e.code)) I.held[k] = false;
  });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  const cv = document.getElementById('gl');
  cv.addEventListener('mousedown', e => {
    SFX.init();
    if (e.button === 0) { I.press('attack'); I.held.attack = true; }
    if (e.button === 2) I.press('special');
    if (e.button === 3) { I.press('cast'); e.preventDefault(); } // mouse 4 (the back side button)
    I.mouseT = performance.now();
  });
  addEventListener('mouseup', e => { if (e.button === 0) I.held.attack = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // stop the side buttons from sending the browser back or forward while playing
  for (const ev of ['mouseup', 'auxclick']) addEventListener(ev, e => { if ((e.button === 3 || e.button === 4) && G.player) e.preventDefault(); });
  cv.addEventListener('wheel', e => {
    if (!G.player) return;
    e.preventDefault();
    // trackpads send small deltas, mice large ones: both scale smoothly
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    setZoom(G.zoom * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
  // stop Safari's own page pinch
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  addEventListener('mousemove', e => {
    if (I.touch) return;
    if (I.pad && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) { I.pad = false; document.body.classList.remove('pad'); }
    I.mouse = [e.clientX, e.clientY];
    I.mouseT = performance.now();
  });
  // touch: a floating stick on the left side
  const stickEl = () => document.getElementById('stick');
  const knobEl = () => document.getElementById('knob');
  // two free fingers (not on a button) pinch the camera; the stick is let go once a pinch really starts
  const free = new Map();
  let pinch = null;
  const spread = () => { const [a, b] = [...free.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const isButton = t => t.target && t.target.closest && (t.target.closest('button') || t.target.closest('.ov') || (t.target.dataset && t.target.dataset.tc));
  const dropStick = () => {
    if (!I.stick) return;
    I.stick = null;
    stickEl().style.display = 'none';
    knobEl().style.left = '34px';
    knobEl().style.top = '34px';
  };
  addEventListener('touchstart', e => {
    if (!I.touch) {
      I.touch = true;
      UI.touchControls();
    }
    for (const t of e.changedTouches) {
      if (isButton(t) || !G.player) continue;
      free.set(t.identifier, { x: t.clientX, y: t.clientY });
      if (free.size === 2) pinch = { d0: spread(), z0: G.zoom, on: false };
    }
    for (const t of e.changedTouches) {
      if (t.target.dataset && t.target.dataset.tc) continue;
      if (G.state !== 'play' || pinch) continue;
      if (t.clientX < innerWidth * 0.55 && !I.stick) {
        I.stick = { id: t.identifier, x0: t.clientX, y0: t.clientY, x: 0, y: 0 };
        const s = stickEl();
        s.style.display = 'block';
        s.style.left = t.clientX - 60 + 'px';
        s.style.top = t.clientY - 60 + 'px';
      }
    }
  }, { passive: true });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) if (free.has(t.identifier)) free.set(t.identifier, { x: t.clientX, y: t.clientY });
    if (pinch && free.size >= 2) {
      const d = spread();
      // a small dead zone so a stray thumb does not grab the camera mid-fight
      if (!pinch.on && Math.abs(d - pinch.d0) > 14) { pinch.on = true; pinch.d0 = d; pinch.z0 = G.zoom; dropStick(); }
      if (pinch.on) setZoom(pinch.z0 * (d / Math.max(20, pinch.d0)));
      if (pinch.on) { e.preventDefault(); return; }
    }
    for (const t of e.changedTouches) {
      if (I.stick && t.identifier === I.stick.id) {
        let dx = t.clientX - I.stick.x0, dy = t.clientY - I.stick.y0;
        const l = Math.hypot(dx, dy), m = 50;
        if (l > m) {
          // drag the stick's origin along so it never stops answering
          I.stick.x0 += (dx / l) * (l - m);
          I.stick.y0 += (dy / l) * (l - m);
          dx = (dx / l) * m; dy = (dy / l) * m;
          const s = stickEl();
          s.style.left = I.stick.x0 - 60 + 'px';
          s.style.top = I.stick.y0 - 60 + 'px';
        }
        I.stick.x = dx / m;
        I.stick.y = dy / m;
        knobEl().style.left = 34 + dx + 'px';
        knobEl().style.top = 34 + dy + 'px';
      }
    }
    if (G.state === 'play') e.preventDefault();
  }, { passive: false });
  const endTouch = e => {
    for (const t of e.changedTouches) free.delete(t.identifier);
    if (free.size < 2) pinch = null;
    for (const t of e.changedTouches) if (I.stick && t.identifier === I.stick.id) {
      I.stick = null;
      stickEl().style.display = 'none';
      knobEl().style.left = '34px';
      knobEl().style.top = '34px';
    }
  };
  addEventListener('touchend', endTouch);
  addEventListener('touchcancel', endTouch);
  // ---- gamepads (standard mapping): A attack, X special, Y cast, B dash; triggers and bumpers mirror them
  const PADMAP = { attack: [0, 7], special: [2, 6], cast: [3, 5], dash: [1, 4] };
  let padPrev = [], padAxes = [0, 0, 0, 0], navT = 0, navDir = null;
  I.pad = false;
  function pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp) { padAxes = [0, 0, 0, 0]; return; }
    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const now = gp.buttons.map((b, i) => btn(i));
    const down = i => now[i] && !padPrev[i];
    padAxes = [0, 1, 2, 3].map(i => gp.axes[i] || 0);
    if (now.some(Boolean) || padAxes.some(a => Math.abs(a) > 0.3)) { if (!I.pad) { I.pad = true; I.touch = false; document.body.classList.add('pad'); } }
    const menu = document.querySelector('.ov');
    if (G.state === 'play' && !menu) {
      for (const [k, list] of Object.entries(PADMAP)) {
        if (list.some(down)) { SFX.init(); I.press(k); }
        I.heldPad = I.heldPad || {};
        I.heldPad[k] = list.some(i => now[i]);
      }
      if (down(9)) UI.pause();
      if (down(8)) setZoom(1);
    } else if (menu) {
      // menus: the d-pad or left stick moves between buttons, A presses, B goes back, Start resumes
      const lx = padAxes[0], ly = padAxes[1];
      let dir = now[12] || ly < -0.6 ? 'up' : now[13] || ly > 0.6 ? 'down' : now[14] || lx < -0.6 ? 'left' : now[15] || lx > 0.6 ? 'right' : null;
      const t = performance.now();
      if (dir && (dir !== navDir || t > navT)) { navMove(menu, dir); navT = t + (dir === navDir ? 140 : 380); }
      navDir = dir;
      if (down(0)) { const f = document.activeElement; if (f && menu.contains(f)) { SFX.init(); f.click(); } }
      if (down(1) || (down(9) && G.state === 'paused')) {
        const back = menu.querySelector('.setback, .res, .back');
        if (back) back.click();
      }
    }
    padPrev = now;
  }
  // move focus to the nearest button in a direction; a setting row also takes left and right as its value
  function navMove(menu, dir) {
    const cur = document.activeElement && menu.contains(document.activeElement) ? document.activeElement : null;
    if (cur && cur.dataset.adj && (dir === 'left' || dir === 'right')) { cur.dispatchEvent(new CustomEvent('adjust', { detail: dir === 'left' ? -1 : 1 })); return; }
    const els = [...menu.querySelectorAll('button, .card, [tabindex="0"]')].filter(el => el.offsetParent !== null && !el.disabled);
    if (!els.length) return;
    if (!cur) { els[0].focus(); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bs = 1e9;
    for (const el of els) {
      if (el === cur) continue;
      const q = el.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy;
      const along = dir === 'up' ? -y : dir === 'down' ? y : dir === 'left' ? -x : x, across = dir === 'up' || dir === 'down' ? Math.abs(x) : Math.abs(y);
      if (along <= 2) continue;
      const s = along + across * 2.2;
      if (s < bs) { bs = s; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); SFX.play('ui'); }
  }
  // world-space input for this frame
  const RIGHT = [Math.SQRT1_2, -Math.SQRT1_2], UP = [-Math.SQRT1_2, -Math.SQRT1_2];
  I.read = () => {
    pollPad();
    let sx = 0, sy = 0;
    if (keys.KeyA || keys.ArrowLeft) sx -= 1;
    if (keys.KeyD || keys.ArrowRight) sx += 1;
    if (keys.KeyW || keys.ArrowUp) sy += 1;
    if (keys.KeyS || keys.ArrowDown) sy -= 1;
    if (I.stick) { sx = I.stick.x; sy = -I.stick.y; }
    if (Math.hypot(padAxes[0], padAxes[1]) > 0.2 && G.state === 'play') { sx = padAxes[0]; sy = -padAxes[1]; }
    const l = Math.hypot(sx, sy);
    if (l > 1) { sx /= l; sy /= l; }
    if (l < 0.18) { sx = 0; sy = 0; }
    const move = [sx * RIGHT[0] + sy * UP[0], sx * RIGHT[1] + sy * UP[1]];
    let aim = null;
    const P = G.player;
    if (!I.touch && I.mouse && P && GFX.OW) {
      const cw = cv.clientWidth, ch = cv.clientHeight;
      const w = GFX.unproject((I.mouse[0] / cw) * GFX.OW, (I.mouse[1] / ch) * GFX.OH, 0.9);
      const dx = w[0] - P.x, dz = w[2] - P.z;
      if (Math.hypot(dx, dz) > 0.3) aim = [dx, dz];
    }
    // right stick aims; let go and the game aims for you
    if (Math.hypot(padAxes[2], padAxes[3]) > 0.35) { const ax = padAxes[2], ay = -padAxes[3]; aim = [ax * RIGHT[0] + ay * UP[0], ax * RIGHT[1] + ay * UP[1]]; }
    else if (I.pad && performance.now() - I.mouseT > 400) aim = null;
    const pressed = I.pressedQ;
    I.pressedQ = {};
    const held = I.heldPad ? Object.assign({}, I.held, ...Object.keys(I.heldPad).filter(k => I.heldPad[k]).map(k => ({ [k]: true }))) : I.held;
    return { move, aim, pressed, held };
  };
  return I;
})();

(async () => {
  const cv = document.getElementById('gl');
  const loading = document.createElement('div');
  loading.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#f0b23a;font:20px Georgia,serif;letter-spacing:.3em';
  loading.textContent = '黄泉 · LOADING';
  document.body.appendChild(loading);
  try {
    GFX.init(cv, PALETTE);
  } catch (e) {
    loading.textContent = 'This game needs WebGL2: ' + e.message;
    return;
  }
  // adaptive resolution: if frames run long, lower the internal resolution a step (twice at most)
  let quality = 1;
  const resize = () => GFX.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2), quality);
  resize();
  addEventListener('resize', resize);
  await ASSETS.load();
  FX.init(); GIBS.init();
  GAME.init();
  SETTINGS.apply();
  window.__resize = resize;
  // fine (smooth, full resolution) is the default; pixel art is the option
  if (G.save.fine !== false) { GFX.fine = true; resize(); }
  loading.remove();
  UI.shrine();
  let last = performance.now();
  let fpsT = 0, fpsN = 0, slow = 0;
  // F3 (or the setting) shows frame time and what the frame cost, against the budgets in HANDOVER.md
  const perf = document.createElement('div');
  perf.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:50;font:11px/1.35 monospace;color:#b9f0a0;background:rgba(7,6,11,.72);padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre;display:none';
  document.body.appendChild(perf);
  addEventListener('keydown', e => { if (e.code === 'F3') { SETTINGS.perf = !SETTINGS.perf; SETTINGS.save(); e.preventDefault(); } });
  let pAcc = 0, pN = 0, pWorst = 0, pT = 0;
  function frame(now) {
    const fms = now - last;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (SETTINGS.perf) {
      pAcc += fms; pN++; pWorst = Math.max(pWorst, fms); pT += fms;
      if (pT > 500) {
        const S = GFX.stats || {};
        perf.textContent = `${(1000 / (pAcc / pN)).toFixed(0)} fps  ${(pAcc / pN).toFixed(1)} ms (worst ${pWorst.toFixed(0)})\nsplats ${((S.splats || 0) / 1000).toFixed(0)}k  draws ${S.draws || 0}\nparticles ${FX.count}  gibs ${GIBS.count}\nres ${GFX.OW}x${GFX.OH}  q ${quality.toFixed(2)}`;
        pAcc = pN = pWorst = pT = 0;
      }
      perf.style.display = 'block';
    } else perf.style.display = 'none';
    const inp = INPUT.read();
    if (window.__freeze) {
      // test hook: time only moves when a capture script steps it
    } else if (G.state === 'play' || G.state === 'dying') GAME.update(dt, inp);
    else if (G.player && G.state !== 'title') FX.update(0);
    if (window.__norender) {
      // test hook: skip drawing
    } else if (G.player && G.room) {
      GAME.render();
      UI.drawHUD();
      UI.updateButtons();
    } else {
      // the title: an empty dark with drifting ash
      GFX.setCamera({ target: [0, 0, 0], yaw: Math.PI / 4, pitch: 0.92, k: 40 });
      GFX.begin({ time: now / 1000, amb: 1 });
      GFX.end();
      const h = document.getElementById('hud');
      h.getContext('2d').clearRect(0, 0, h.width, h.height);
      const hS = document.getElementById('hudS');
      hS.getContext('2d').clearRect(0, 0, hS.width, hS.height);
      UI.updateButtons();
    }
    fpsN++;
    fpsT += dt;
    if (fpsT > 1) {
      window.__fps = fpsN / fpsT;
      // only judge during play, and never in a hidden tab
      if (G.state === 'play' && !document.hidden && window.__fps < 40 && quality > 0.56 && !window.__sim_running) {
        slow = (slow || 0) + 1;
        if (slow >= 2) { quality *= 0.8; resize(); slow = 0; }
      } else slow = 0;
      fpsN = 0;
      fpsT = 0;
    }
    window.__frames = (window.__frames || 0) + 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__jump = (biome, chamber, kind, boons, extra) => {
    if (!G.run) GAME.newRun();
    G.run.biome = biome; G.run.chamber = chamber; G.run.depth = biome * 5 + chamber;
    if (boons) G.run.boons = boons.map(id => ({ id, rarity: 1, level: 1 }));
    GAME.enterRoom(Object.assign({ kind, reward: kind === 'boss' ? 'bossloot' : 'boon', god: 'raijin' }, extra));
  };
  // test hook: advance the game without drawing, with an optional input function
  window.__sim = (secs, fn) => {
    const n = Math.round(secs * 60);
    for (let i = 0; i < n; i++) {
      const inp = fn ? fn() : { move: [0, 0], pressed: {} };
      if (G.state === 'play' || G.state === 'dying') GAME.update(1 / 60, inp);
    }
    if (G.player) { G.cam.x = G.player.x; G.cam.z = G.player.z; if (G.boss) { G.cam.x = lerp(G.player.x, G.boss.x, 0.3); G.cam.z = lerp(G.player.z, G.boss.z, 0.3); } }
  };
})().catch(e => {
  document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;inset:0;color:#fff;white-space:pre-wrap;padding:20px;z-index:99">' + e.stack + '</pre>');
  window.__err = e.message;
});

