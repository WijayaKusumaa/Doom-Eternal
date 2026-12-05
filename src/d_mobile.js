// Mobile touch controls, transparent virtual analog stick, and auto-landscape/fullscreen helper.
// Automatically activates only on touch-capable devices.

const isTouchDevice =
  typeof window !== 'undefined' &&
  (('ontouchstart' in window) ||
    (navigator.maxTouchPoints > 0) ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches));

const state = {
  moveX: 0,      // -1..1 (strafe)
  moveY: 0,      // -1..1 (forward/back, +1 = forward)
  lookDX: 0,     // accumulated horizontal look pixels
  attack: false,
  use: false,
};

let _initialized = false;
let _controlsEl = null;
let _rotateEl = null;
let _lastVisible = false;
let _fullscreenAttempted = false;

export function D_IsTouchDevice() {
  return isTouchDevice;
}

export function D_GetMobileInput() {
  const lookDX = state.lookDX;
  state.lookDX = 0;
  return {
    moveX: state.moveX,
    moveY: state.moveY,
    lookDX,
    attack: state.attack,
    use: state.use,
  };
}

export function D_UpdateMobileUI(gamestate, demoplayback, menuactive) {
  if (!isTouchDevice || _controlsEl === null) return;
  const shouldShow = gamestate === 0 /* GS_LEVEL */ && demoplayback !== true && menuactive !== true;
  if (shouldShow !== _lastVisible) {
    _lastVisible = shouldShow;
    _controlsEl.style.display = shouldShow ? 'block' : 'none';
    if (!shouldShow) {
      state.moveX = 0;
      state.moveY = 0;
      state.attack = false;
      state.use = false;
    }
  }
}

async function tryFullscreenAndLandscape() {
  try {
    const docEl = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen({ navigationUI: 'hide' });
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    }
  } catch {
    // Fullscreen may be rejected by iOS Safari or browser policy.
  }
  try {
    if (screen.orientation?.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is unsupported on iOS Safari or non-fullscreen contexts.
  }
}

function cycleWeapon() {
  import('./doomstat.js').then((ds) => {
    const p = ds.players[ds.consoleplayer];
    if (!p || !p.mo) return;
    const current = p.pendingweapon !== 8 /* wp_nochange */ ? p.pendingweapon : p.readyweapon;
    for (let offset = 1; offset <= 7; offset++) {
      const next = (current + offset) % 7;
      if (p.weaponowned[next]) {
        p.pendingweapon = next;
        break;
      }
    }
  });
}

function toggleMenu() {
  import('./m_menu.js').then((m) => {
    import('./doomstat.js').then((ds) => {
      if (ds.menuactive) {
        if (m.M_Back() !== true) m.M_ClearMenus();
      } else {
        m.M_StartControlPanel();
      }
    });
  });
}

function injectStyles() {
  if (document.getElementById('mobile-controls-style')) return;
  const style = document.createElement('style');
  style.id = 'mobile-controls-style';
  style.textContent = `
    #mobile-controls {
      position: fixed;
      inset: 0;
      z-index: 30;
      display: none;
      pointer-events: none;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
    }
    #mobile-stick-zone {
      position: absolute;
      left: 0;
      bottom: 0;
      width: 44vw;
      height: 75vh;
      pointer-events: auto;
      touch-action: none;
    }
    #mobile-stick-base {
      position: absolute;
      left: max(18px, 4vw, env(safe-area-inset-left));
      bottom: max(18px, 7vh, env(safe-area-inset-bottom));
      width: clamp(86px, 25vh, 132px);
      height: clamp(86px, 25vh, 132px);
      border-radius: 50%;
      background: radial-gradient(circle, rgba(15, 18, 24, 0.25) 0%, rgba(15, 18, 24, 0.48) 100%);
      border: 2px solid rgba(255, 255, 255, 0.28);
      box-shadow: 0 0 18px rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(3px);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #mobile-stick-knob {
      width: clamp(36px, 11vh, 54px);
      height: clamp(36px, 11vh, 54px);
      border-radius: 50%;
      background: radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.72), rgba(210, 220, 235, 0.35));
      border: 1.5px solid rgba(255, 255, 255, 0.8);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
      transform: translate(0px, 0px);
      pointer-events: none;
    }
    #mobile-look-zone {
      position: absolute;
      right: 0;
      top: 0;
      width: 56vw;
      height: 100vh;
      pointer-events: auto;
      touch-action: none;
    }
    .mobile-btn {
      position: absolute;
      border-radius: 50%;
      pointer-events: auto;
      touch-action: none;
      display: flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(16, 20, 28, 0.42);
      border: 2px solid rgba(255, 255, 255, 0.42);
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.4);
      backdrop-filter: blur(3px);
      transition: transform 0.06s ease, background 0.06s ease, border-color 0.06s ease;
    }
    .mobile-btn svg {
      width: 54%;
      height: 54%;
      display: block;
      pointer-events: none;
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6));
    }
    .mobile-btn.active {
      transform: scale(0.9);
      background: rgba(255, 255, 255, 0.28);
      border-color: rgba(255, 255, 255, 0.9);
    }
    #btn-fire {
      right: max(20px, 4.5vw, env(safe-area-inset-right));
      bottom: max(20px, 7vh, env(safe-area-inset-bottom));
      width: clamp(60px, 18vh, 88px);
      height: clamp(60px, 18vh, 88px);
      background: rgba(180, 28, 28, 0.38);
      border: 2px solid rgba(255, 110, 110, 0.72);
    }
    #btn-fire.active {
      background: rgba(235, 48, 48, 0.65);
      border-color: #fff;
    }
    #btn-use {
      right: calc(max(20px, 4.5vw, env(safe-area-inset-right)) + clamp(68px, 20vh, 102px));
      bottom: max(20px, 7vh, env(safe-area-inset-bottom));
      width: clamp(46px, 13vh, 62px);
      height: clamp(46px, 13vh, 62px);
    }
    #btn-weap {
      right: max(22px, 4.5vw, env(safe-area-inset-right));
      bottom: calc(max(20px, 7vh, env(safe-area-inset-bottom)) + clamp(68px, 20vh, 102px));
      width: clamp(46px, 13vh, 62px);
      height: clamp(46px, 13vh, 62px);
    }
    #btn-menu {
      top: max(12px, 3vh, env(safe-area-inset-top));
      right: max(14px, 3vw, env(safe-area-inset-right));
      width: clamp(36px, 10vh, 44px);
      height: clamp(36px, 10vh, 44px);
      border-radius: 10px;
      background: rgba(16, 20, 28, 0.48);
      border: 1.5px solid rgba(255, 255, 255, 0.35);
    }
    #rotate-overlay {
      position: fixed;
      inset: 0;
      z-index: 100;
      background: rgba(8, 8, 12, 0.94);
      color: #f3f3f3;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 24px;
      font-family: monospace;
      gap: 14px;
    }
    #rotate-overlay .rotate-icon {
      font-size: 46px;
      animation: rotateHint 1.8s ease-in-out infinite;
    }
    #rotate-overlay .rotate-title {
      font-size: 18px;
      font-weight: bold;
      color: #ff5252;
    }
    #rotate-overlay .rotate-sub {
      font-size: 13px;
      color: #bdbdbd;
      max-width: 280px;
      line-height: 1.5;
    }
    #rotate-fs-btn {
      margin-top: 6px;
      padding: 10px 18px;
      border-radius: 8px;
      border: 1px solid rgba(255, 82, 82, 0.7);
      background: rgba(255, 82, 82, 0.2);
      color: #fff;
      font-family: monospace;
      font-size: 13px;
      font-weight: bold;
      cursor: pointer;
    }
    @keyframes rotateHint {
      0%, 100% { transform: rotate(0deg); }
      50% { transform: rotate(-90deg); }
    }
    @media (orientation: portrait) {
      #rotate-overlay.touch-device {
        display: flex;
      }
    }
  `;
  document.head.appendChild(style);
}

const ICONS = {
  fire: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <circle cx="12" cy="12" r="7"/>
    <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>
    <line x1="12" y1="2" x2="12" y2="6"/>
    <line x1="12" y1="18" x2="12" y2="22"/>
    <line x1="2" y1="12" x2="6" y2="12"/>
    <line x1="18" y1="12" x2="22" y2="12"/>
  </svg>`,
  use: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M18 11V6a2 2 0 0 0-4 0v5"/>
    <path d="M14 10V4a2 2 0 0 0-4 0v6"/>
    <path d="M10 10.5V6a2 2 0 0 0-4 0v8"/>
    <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.5L3.3 16a2 2 0 0 1 2.8-2.8L8 15"/>
  </svg>`,
  weap: `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 4l2 2v12H7V4zm4 0l2 2v12h-2V4zm4 0l2 2v12h-2V4zM6 19h12v2H6v-2z"/>
  </svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
    <line x1="4" y1="7" x2="20" y2="7"/>
    <line x1="4" y1="12" x2="20" y2="12"/>
    <line x1="4" y1="17" x2="20" y2="17"/>
  </svg>`,
};

function buildOverlayDOM() {
  _rotateEl = document.createElement('div');
  _rotateEl.id = 'rotate-overlay';
  _rotateEl.className = 'touch-device';
  _rotateEl.innerHTML = `
    <div class="rotate-icon">&#128241;</div>
    <div class="rotate-title">Putar HP ke Mode Landscape</div>
    <div class="rotate-sub">Game ini dirancang untuk dimainkan secara horizontal (landscape) dengan analog sentuh.</div>
    <button id="rotate-fs-btn" type="button">Masuk Fullscreen &amp; Landscape</button>
  `;
  document.body.appendChild(_rotateEl);

  const fsBtn = document.getElementById('rotate-fs-btn');
  fsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    tryFullscreenAndLandscape();
  });

  _controlsEl = document.createElement('div');
  _controlsEl.id = 'mobile-controls';
  _controlsEl.innerHTML = `
    <div id="mobile-look-zone"></div>
    <div id="mobile-stick-zone">
      <div id="mobile-stick-base">
        <div id="mobile-stick-knob"></div>
      </div>
    </div>
    <button id="btn-fire" class="mobile-btn" type="button" aria-label="Fire">${ICONS.fire}</button>
    <button id="btn-use" class="mobile-btn" type="button" aria-label="Use">${ICONS.use}</button>
    <button id="btn-weap" class="mobile-btn" type="button" aria-label="Switch Weapon">${ICONS.weap}</button>
    <button id="btn-menu" class="mobile-btn" type="button" aria-label="Menu">${ICONS.menu}</button>
  `;
  document.body.appendChild(_controlsEl);
}

function bindTouchControls() {
  const stickZone = document.getElementById('mobile-stick-zone');
  const stickBase = document.getElementById('mobile-stick-base');
  const stickKnob = document.getElementById('mobile-stick-knob');
  const lookZone  = document.getElementById('mobile-look-zone');
  const btnFire   = document.getElementById('btn-fire');
  const btnUse    = document.getElementById('btn-use');
  const btnWeap   = document.getElementById('btn-weap');
  const btnMenu   = document.getElementById('btn-menu');

  // Auto-trigger fullscreen + landscape lock on first user gesture anywhere.
  const onFirstGesture = () => {
    if (_fullscreenAttempted) return;
    _fullscreenAttempted = true;
    tryFullscreenAndLandscape();
  };
  document.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });

  // Virtual analog stick (multi-touch tracked by identifier)
  let stickTouchId = null;
  let stickCenterX = 0;
  let stickCenterY = 0;
  let maxRadius = 46;

  function updateStick(clientX, clientY) {
    let dx = clientX - stickCenterX;
    let dy = clientY - stickCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    stickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    state.moveX = dx / maxRadius;
    state.moveY = -dy / maxRadius; // up is positive forward
  }

  function resetStick() {
    stickTouchId = null;
    state.moveX = 0;
    state.moveY = 0;
    stickKnob.style.transform = 'translate(0px, 0px)';
  }

  stickZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (stickTouchId !== null) return;
    const t = e.changedTouches[0];
    stickTouchId = t.identifier;
    const rect = stickBase.getBoundingClientRect();
    stickCenterX = rect.left + rect.width * 0.5;
    stickCenterY = rect.top + rect.height * 0.5;
    maxRadius = Math.max(28, rect.width * 0.38);
    updateStick(t.clientX, t.clientY);
  }, { passive: false });

  stickZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier === stickTouchId) {
        updateStick(t.clientX, t.clientY);
        break;
      }
    }
  }, { passive: false });

  const onStickEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickTouchId) {
        resetStick();
        break;
      }
    }
  };
  stickZone.addEventListener('touchend', onStickEnd);
  stickZone.addEventListener('touchcancel', onStickEnd);

  // Right-side look drag zone
  let lookTouchId = null;
  let lastLookX = 0;

  lookZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (lookTouchId !== null) return;
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lastLookX = t.clientX;
  }, { passive: false });

  lookZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastLookX;
        lastLookX = t.clientX;
        state.lookDX += dx * 1.4;
        break;
      }
    }
  }, { passive: false });

  const onLookEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        lookTouchId = null;
        break;
      }
    }
  };
  lookZone.addEventListener('touchend', onLookEnd);
  lookZone.addEventListener('touchcancel', onLookEnd);

  // Hold buttons (FIRE, USE)
  function bindHoldButton(el, prop) {
    let activeTouchId = null;
    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeTouchId !== null) return;
      activeTouchId = e.changedTouches[0].identifier;
      state[prop] = true;
      el.classList.add('active');
    }, { passive: false });

    const end = (e) => {
      e.stopPropagation();
      for (const t of e.changedTouches) {
        if (t.identifier === activeTouchId) {
          activeTouchId = null;
          state[prop] = false;
          el.classList.remove('active');
          break;
        }
      }
    };
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
  }

  bindHoldButton(btnFire, 'attack');
  bindHoldButton(btnUse, 'use');

  // Tap buttons (WEAP, MENU)
  btnWeap.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    btnWeap.classList.add('active');
    cycleWeapon();
  }, { passive: false });
  btnWeap.addEventListener('touchend', (e) => {
    e.stopPropagation();
    btnWeap.classList.remove('active');
  });

  btnMenu.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    btnMenu.classList.add('active');
    toggleMenu();
  }, { passive: false });
  btnMenu.addEventListener('touchend', (e) => {
    e.stopPropagation();
    btnMenu.classList.remove('active');
  });
}

export function D_InitMobileControls() {
  if (!isTouchDevice || _initialized) return;
  _initialized = true;
  injectStyles();
  buildOverlayDOM();
  bindTouchControls();
}
