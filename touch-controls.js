/*
 * touch-controls.js — joystick analog + touch-look + tombol aksi untuk game Three.js (FPS)
 *
 * Pasang SEBELUM script game:
 *   <script src="touch-controls.js"></script>
 *
 * Di game loop, baca:
 *   TouchInput.move.x   -1..1  (kiri -> kanan)
 *   TouchInput.move.y   -1..1  (mundur -> maju)   <- positif = MAJU
 *   TouchInput.consumeLook() -> {x, y} delta pixel sejak frame lalu (otomatis di-reset)
 *   TouchInput.fire / TouchInput.jump  (boolean)
 */
(() => {
  'use strict';

  const CFG = {
    forceShow: false,          // true = tampilkan juga di desktop (untuk testing)
    joystickRadius: 60,        // px, jarak maksimal knob dari pusat
    deadzone: 0.15,            // 0..1
    lookSensitivity: 1.0,      // pengali untuk delta look
    synthesizeKeys: false,     // false agar gerak analog proporsional langsung dari TouchInput.move
    keyThreshold: 0.35,        // ambang analog -> tombol
    fireAsMouse: true,         // tombol FIRE kirim mousedown/mouseup ke canvas
    keys: {
      forward: { key: 'w', code: 'KeyW' },
      back:    { key: 's', code: 'KeyS' },
      left:    { key: 'a', code: 'KeyA' },
      right:   { key: 'd', code: 'KeyD' },
      jump:    { key: ' ', code: 'Space' },
      fire:    { key: 'f', code: 'KeyF' },   // dipakai hanya jika fireAsMouse = false
      reload:  { key: 'r', code: 'KeyR' },
      use:     { key: 'e', code: 'KeyE' },
    },
  };

  const isTouch =
    CFG.forceShow ||
    window.matchMedia('(pointer: coarse)').matches;

  const state = {
    enabled: isTouch,
    move: { x: 0, y: 0 },
    fire: false,
    jump: false,
    _look: { x: 0, y: 0 },
    consumeLook() {
      const out = { x: this._look.x * CFG.lookSensitivity, y: this._look.y * CFG.lookSensitivity };
      this._look.x = 0;
      this._look.y = 0;
      return out;
    },
    config: CFG,
  };
  window.TouchInput = state;
  if (!isTouch) return;

  /* ---------- key synthesis ---------- */
  const down = new Set();
  function setKey(def, pressed) {
    if (pressed === down.has(def.code)) return;
    pressed ? down.add(def.code) : down.delete(def.code);
    const ev = new KeyboardEvent(pressed ? 'keydown' : 'keyup', {
      key: def.key, code: def.code, bubbles: true, cancelable: true,
    });
    document.dispatchEvent(ev);
  }
  function releaseAll() {
    for (const k of Object.values(CFG.keys)) setKey(k, false);
    state.move.x = state.move.y = 0;
    state.fire = state.jump = false;
  }

  function getCanvas() {
    return document.querySelector('canvas');
  }
  function mouseEvt(type) {
    const c = getCanvas();
    if (!c) return;
    c.dispatchEvent(new MouseEvent(type, { button: 0, buttons: type === 'mousedown' ? 1 : 0, bubbles: true, cancelable: true }));
  }

  /* ---------- UI ---------- */
  const css = document.createElement('style');
  css.textContent = `
    html, body { overscroll-behavior: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    #tc-root { position: fixed; inset: 0; z-index: 9999; display: none; pointer-events: none; touch-action: none;
               padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
    .tc-zone { position: absolute; top: 0; bottom: 0; pointer-events: auto; touch-action: none; }
    #tc-left  { left: 0; width: 45%; }
    #tc-right { right: 0; width: 55%; }
    #tc-base, #tc-knob { position: absolute; border-radius: 50%; pointer-events: none; display: none; }
    #tc-base { width: 130px; height: 130px; margin: -65px 0 0 -65px; border: 2px solid rgba(255,255,255,.35); background: rgba(255,255,255,.08); }
    #tc-knob { width: 60px; height: 60px; margin: -30px 0 0 -30px; background: rgba(255,60,40,.55); border: 2px solid rgba(255,255,255,.6); }
    .tc-btn { position: absolute; width: 74px; height: 74px; border-radius: 50%; pointer-events: auto; touch-action: none;
              display: flex; align-items: center; justify-content: center; color: #fff; font: 700 13px system-ui, sans-serif;
              background: rgba(0,0,0,.4); border: 2px solid rgba(255,255,255,.45); }
    .tc-btn.active { background: rgba(255,60,40,.6); }
    #tc-fire   { right: 24px; bottom: 36px; width: 92px; height: 92px; }
    #tc-jump   { right: 128px; bottom: 28px; }
    #tc-use    { right: 30px; bottom: 150px; width: 60px; height: 60px; }
    #tc-reload { right: 104px; bottom: 120px; width: 60px; height: 60px; }
    #tc-menu   { top: 14px; right: 14px; width: 54px; height: 34px; border-radius: 8px; font-size: 11px; }
  `;
  document.head.appendChild(css);

  const root = document.createElement('div');
  root.id = 'tc-root';
  root.innerHTML = `
    <div id="tc-left" class="tc-zone"></div>
    <div id="tc-right" class="tc-zone"></div>
    <div id="tc-base"></div><div id="tc-knob"></div>
    <div id="tc-fire" class="tc-btn">FIRE</div>
    <div id="tc-jump" class="tc-btn">JUMP</div>
    <div id="tc-use" class="tc-btn">USE</div>
    <div id="tc-reload" class="tc-btn">RELOAD</div>
    <div id="tc-menu" class="tc-btn">MENU</div>`;
  document.body.appendChild(root);

  const $ = (id) => root.querySelector(id);
  const left = $('#tc-left'), right = $('#tc-right'), base = $('#tc-base'), knob = $('#tc-knob');

  // Cegah gesture bawaan browser (zoom, scroll, long-press, context menu)
  ['touchstart', 'touchmove', 'gesturestart', 'contextmenu'].forEach((t) =>
    root.addEventListener(t, (e) => e.cancelable && e.preventDefault(), { passive: false })
  );

  /* ---------- joystick (zona kiri) ---------- */
  let joyId = null, cx = 0, cy = 0;

  function applyMove(nx, ny) {
    const mag = Math.hypot(nx, ny);
    if (mag < CFG.deadzone) { nx = ny = 0; }
    else {
      const s = (Math.min(mag, 1) - CFG.deadzone) / (1 - CFG.deadzone) / mag;
      nx *= s; ny *= s;
    }
    state.move.x = nx;
    state.move.y = -ny; // layar: atas = negatif, game: maju = positif
    if (CFG.synthesizeKeys) {
      setKey(CFG.keys.forward, state.move.y >  CFG.keyThreshold);
      setKey(CFG.keys.back,    state.move.y < -CFG.keyThreshold);
      setKey(CFG.keys.left,    state.move.x < -CFG.keyThreshold);
      setKey(CFG.keys.right,   state.move.x >  CFG.keyThreshold);
    }
  }

  left.addEventListener('pointerdown', (e) => {
    if (joyId !== null) return;
    joyId = e.pointerId;
    left.setPointerCapture(joyId);
    cx = e.clientX; cy = e.clientY;
    base.style.left = knob.style.left = cx + 'px';
    base.style.top = knob.style.top = cy + 'px';
    base.style.display = knob.style.display = 'block';
  });
  left.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy), r = CFG.joystickRadius;
    if (d > r) { dx = (dx / d) * r; dy = (dy / d) * r; }
    knob.style.left = cx + dx + 'px';
    knob.style.top = cy + dy + 'px';
    applyMove(dx / r, dy / r);
  });
  const endJoy = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    base.style.display = knob.style.display = 'none';
    applyMove(0, 0);
  };
  left.addEventListener('pointerup', endJoy);
  left.addEventListener('pointercancel', endJoy);

  /* ---------- touch-look (zona kanan) ---------- */
  let lookId = null, lx = 0, ly = 0;
  right.addEventListener('pointerdown', (e) => {
    if (lookId !== null) return;
    lookId = e.pointerId;
    right.setPointerCapture(lookId);
    lx = e.clientX; ly = e.clientY;
  });
  right.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    state._look.x += dx;
    state._look.y += dy;
    document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true }));
  });
  const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
  right.addEventListener('pointerup', endLook);
  right.addEventListener('pointercancel', endLook);

  /* ---------- tombol aksi ---------- */
  function bindButton(id, onDown, onUp) {
    const el = $(id);
    const ids = new Set();
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      if (ids.size === 0) { el.classList.add('active'); onDown(); }
      ids.add(e.pointerId);
    });
    const up = (e) => {
      if (!ids.delete(e.pointerId)) return;
      if (ids.size === 0) { el.classList.remove('active'); onUp(); }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  bindButton('#tc-fire',
    () => { state.fire = true;  CFG.fireAsMouse ? mouseEvt('mousedown') : setKey(CFG.keys.fire, true); },
    () => { state.fire = false; CFG.fireAsMouse ? mouseEvt('mouseup')   : setKey(CFG.keys.fire, false); });
  bindButton('#tc-jump',
    () => { state.jump = true;  setKey(CFG.keys.jump, true); },
    () => { state.jump = false; setKey(CFG.keys.jump, false); });
  bindButton('#tc-use',    () => setKey(CFG.keys.use, true),    () => setKey(CFG.keys.use, false));
  bindButton('#tc-reload', () => setKey(CFG.keys.reload, true), () => setKey(CFG.keys.reload, false));
  bindButton('#tc-menu',
    () => setKey({ key: 'Escape', code: 'Escape' }, true),
    () => setKey({ key: 'Escape', code: 'Escape' }, false));

  /* ---------- auto-fullscreen + lock landscape pada sentuhan pertama ---------- */
  document.addEventListener('touchstart', async () => {
    try { await document.documentElement.requestFullscreen?.(); } catch {}
    try { await screen.orientation?.lock?.('landscape'); } catch {}
  }, { passive: true, once: true });

  /* ---------- keamanan: lepas semua input saat app di-background / rotate ---------- */
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => document.hidden && releaseAll());
  window.addEventListener('orientationchange', releaseAll);
})();
