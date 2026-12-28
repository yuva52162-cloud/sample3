'use strict';

/* ============================================================================
 * 1. ENGINE CONFIGURATION
 * ========================================================================== */
const GAME_CONFIG = Object.freeze({
  width: 960,
  height: 540,
  fixedDt: 1 / 60,
  maxDt: 0.05,
  maxDpr: 2,
  backgroundColor: '#0f172a',
  gridSize: 40,
  storageKeyBestScore: 'canvas_game_best_score',
});

const GameState = Object.freeze({
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAMEOVER: 'gameover',
});

/* ============================================================================
 * 2. INPUT MANAGER (Keyboard + Pointer in Logical Canvas Coordinates)
 * ========================================================================== */
class InputManager {
  constructor(canvas, logicalWidth, logicalHeight) {
    this.canvas = canvas;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;

    this.keysDown = new Set();
    this.keysPressed = new Set();

    this.pointer = {
      x: logicalWidth / 2,
      y: logicalHeight / 2,
      down: false,
      justPressed: false,
      inside: false,
    };

    this._preventKeys = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
    ]);

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);

    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointerenter', this._onPointerEnter);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
  }

  _onKeyDown = (e) => {
    if (this._preventKeys.has(e.code)) {
      e.preventDefault();
    }
    if (!this.keysDown.has(e.code)) {
      this.keysPressed.add(e.code);
    }
    this.keysDown.add(e.code);
  };

  _onKeyUp = (e) => {
    this.keysDown.delete(e.code);
  };

  _onBlur = () => {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.pointer.down = false;
  };

  _updatePointerCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;

    this.pointer.x = Math.max(0, Math.min(this.logicalWidth, normX * this.logicalWidth));
    this.pointer.y = Math.max(0, Math.min(this.logicalHeight, normY * this.logicalHeight));
  }

  _onPointerMove = (e) => {
    this._updatePointerCoords(e);
  };

  _onPointerDown = (e) => {
    this._updatePointerCoords(e);
    this.pointer.down = true;
    this.pointer.justPressed = true;
    this.pointer.inside = true;
  };

  _onPointerUp = () => {
    this.pointer.down = false;
  };

  _onPointerEnter = () => {
    this.pointer.inside = true;
  };

  _onPointerLeave = () => {
    this.pointer.inside = false;
  };

  isDown(code) {
    return this.keysDown.has(code);
  }

  wasPressed(code) {
    return this.keysPressed.has(code);
  }

  /** Normalized directional vector from WASD / Arrow keys. */
  getAxis() {
    let x = 0;
    let y = 0;
    if (this.isDown('ArrowLeft') || this.isDown('KeyA')) x -= 1;
    if (this.isDown('ArrowRight') || this.isDown('KeyD')) x += 1;
    if (this.isDown('ArrowUp') || this.isDown('KeyW')) y -= 1;
    if (this.isDown('ArrowDown') || this.isDown('KeyS')) y += 1;

    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y };
  }

  /** Clears per-frame edge-triggered input flags after each fixed step. */
  endFrame() {
    this.keysPressed.clear();
    this.pointer.justPressed = false;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);

    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointerenter', this._onPointerEnter);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
  }
}

/* ============================================================================
 * 3. CANVAS VIEWPORT MANAGER (Responsive Aspect-Ratio + HiDPI Scaling)
 * ========================================================================== */
class ViewportManager {
  constructor(canvas, wrapper, logicalWidth, logicalHeight, onResize) {
    this.canvas = canvas;
    this.wrapper = wrapper;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;
    this.aspectRatio = logicalWidth / logicalHeight;
    this.onResize = onResize;

    this.displayWidth = logicalWidth;
    this.displayHeight = logicalHeight;
    this.dpr = 1;
    this.scaleX = 1;
    this.scaleY = 1;

    this._resizeObserver = null;
    this._bindEvents();
    this.resize();
  }

  _bindEvents() {
    window.addEventListener('resize', this._handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(this._handleResize);
      this._resizeObserver.observe(this.wrapper);
    }
  }

  _handleResize = () => {
    this.resize();
  };

  resize() {
    const availW = this.wrapper.clientWidth;
    const availH = this.wrapper.clientHeight;
    if (availW <= 0 || availH <= 0) return;

    let displayW = availW;
    let displayH = displayW / this.aspectRatio;

    if (displayH > availH) {
      displayH = availH;
      displayW = displayH * this.aspectRatio;
    }

    displayW = Math.max(1, Math.floor(displayW));
    displayH = Math.max(1, Math.floor(displayH));

    this.dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.maxDpr);
    this.displayWidth = displayW;
    this.displayHeight = displayH;

    this.canvas.style.width = `${displayW}px`;
    this.canvas.style.height = `${displayH}px`;

    this.canvas.width = Math.round(displayW * this.dpr);
    this.canvas.height = Math.round(displayH * this.dpr);

    this.scaleX = this.canvas.width / this.logicalWidth;
    this.scaleY = this.canvas.height / this.logicalHeight;

    if (typeof this.onResize === 'function') {
      this.onResize(this);
    }
  }

  applyTransform(ctx) {
    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
  }

  destroy() {
    window.removeEventListener('resize', this._handleResize);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
    }
  }
}

/* ============================================================================
 * 4. CORE GAME ENGINE
 * ========================================================================== */
class GameEngine {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.wrapper = document.getElementById('canvas-wrapper');
    this.ctx = this.canvas.getContext('2d');

    this.ui = {
      score: document.getElementById('hud-score'),
      best: document.getElementById('hud-best'),
      status: document.getElementById('hud-status'),
      viewportInfo: document.getElementById('viewport-info'),
      gameoverScore: document.getElementById('gameover-score'),
      btnDebug: document.getElementById('btn-debug'),
      btnPause: document.getElementById('btn-pause'),
      btnRestart: document.getElementById('btn-restart'),
      btnStart: document.getElementById('btn-start'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnRetry: document.getElementById('btn-retry'),
      overlays: {
        [GameState.MENU]: document.getElementById('overlay-menu'),
        [GameState.PAUSED]: document.getElementById('overlay-pause'),
        [GameState.GAMEOVER]: document.getElementById('overlay-gameover'),
      },
    };

    this.state = GameState.MENU;
    this.score = 0;
    this.bestScore = this._loadBestScore();
    this.debug = false;

    this.elapsedTime = 0;
    this._rafId = null;
    this._lastTimestamp = 0;
    this._accumulator = 0;

    // FPS tracking
    this._fps = 0;
    this._frameCount = 0;
    this._fpsTimer = 0;

    this.input = new InputManager(this.canvas, GAME_CONFIG.width, GAME_CONFIG.height);
    this.viewport = new ViewportManager(
      this.canvas,
      this.wrapper,
      GAME_CONFIG.width,
      GAME_CONFIG.height,
      (vp) => this._updateViewportInfo(vp)
    );

    // Ambient background particles & placeholder entity state
    this.ambientNodes = this._createAmbientNodes(18);
    this.resetWorld();

    this._bindUI();
    this._bindLifecycle();
    this._syncUI();
  }

  /* --------------------------------------------------------------------------
   * Initialization & Event Wiring
   * ------------------------------------------------------------------------ */
  _loadBestScore() {
    try {
      const saved = localStorage.getItem(GAME_CONFIG.storageKeyBestScore);
      const parsed = saved ? Number.parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  _saveBestScore(value) {
    try {
      localStorage.setItem(GAME_CONFIG.storageKeyBestScore, String(value));
    } catch {
      // Ignore storage failures (e.g., private browsing restrictions)
    }
  }

  _createAmbientNodes(count) {
    const nodes = [];
    for (let i = 0; i < count; i += 1) {
      nodes.push({
        x: Math.random() * GAME_CONFIG.width,
        y: Math.random() * GAME_CONFIG.height,
        vx: (Math.random() - 0.5) * 28,
        vy: (Math.random() - 0.5) * 28,
        radius: 1.5 + Math.random() * 2.5,
        alpha: 0.14 + Math.random() * 0.24,
      });
    }
    return nodes;
  }

  _bindUI() {
    this.ui.btnStart.addEventListener('click', () => this.startGame());
    this.ui.btnResume.addEventListener('click', () => this.resume());
    this.ui.btnPause.addEventListener('click', () => this.togglePause());
    this.ui.btnRestart.addEventListener('click', () => this.restart());
    this.ui.btnPauseRestart.addEventListener('click', () => this.restart());
    this.ui.btnRetry.addEventListener('click', () => this.restart());
    this.ui.btnDebug.addEventListener('click', () => this.toggleDebug());
  }

  _bindLifecycle() {
    window.addEventListener('keydown', this._handleGlobalKeys);
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
  }

  _handleGlobalKeys = (e) => {
    if (e.repeat) return;

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.state === GameState.PLAYING || this.state === GameState.PAUSED) {
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyR' && this.state !== GameState.MENU) {
      this.restart();
      return;
    }

    if (e.code === 'KeyF') {
      this.toggleDebug();
      return;
    }

    if (this.state === GameState.MENU && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame();
    } else if (this.state === GameState.GAMEOVER && (e.code === 'Enter' || e.code === 'Space')) {
      this.restart();
    }
  };

  _handleVisibilityChange = () => {
    if (document.hidden && this.state === GameState.PLAYING) {
      this.pause();
    }
  };

  _updateViewportInfo(vp) {
    if (!this.ui.viewportInfo) return;
    this.ui.viewportInfo.textContent =
      `${GAME_CONFIG.width}×${GAME_CONFIG.height} logical · ${vp.displayWidth}×${vp.displayHeight} CSS · ${vp.dpr}x DPR`;
  }

  /* --------------------------------------------------------------------------
   * State Management
   * ------------------------------------------------------------------------ */
  setState(nextState) {
    this.state = nextState;
    this._syncUI();
  }

  setScore(value) {
    this.score = Math.max(0, Math.floor(value));
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this._saveBestScore(this.bestScore);
    }
    this._syncHUD();
  }

  startGame() {
    this.resetWorld();
    this.setScore(0);
    this.setState(GameState.PLAYING);
  }

  pause() {
    if (this.state !== GameState.PLAYING) return;
    this.setState(GameState.PAUSED);
  }

  resume() {
    if (this.state !== GameState.PAUSED) return;
    this._lastTimestamp = performance.now();
    this._accumulator = 0;
    this.setState(GameState.PLAYING);
  }

  togglePause() {
    if (this.state === GameState.PLAYING) {
      this.pause();
    } else if (this.state === GameState.PAUSED) {
      this.resume();
    }
  }

  restart() {
    this.resetWorld();
    this.setScore(0);
    this._lastTimestamp = performance.now();
    this._accumulator = 0;
    this.setState(GameState.PLAYING);
  }

  gameOver() {
    this.setState(GameState.GAMEOVER);
  }

  toggleDebug() {
    this.debug = !this.debug;
    this.ui.btnDebug.setAttribute('aria-pressed', String(this.debug));
  }

  _syncHUD() {
    this.ui.score.textContent = String(this.score);
    this.ui.best.textContent = String(this.bestScore);
    this.ui.gameoverScore.textContent = String(this.score);
  }

  _syncUI() {
    this._syncHUD();

    const labels = {
      [GameState.MENU]: 'Ready',
      [GameState.PLAYING]: 'Playing',
      [GameState.PAUSED]: 'Paused',
      [GameState.GAMEOVER]: 'Game Over',
    };

    this.ui.status.dataset.state = this.state;
    this.ui.status.textContent = labels[this.state] ?? this.state;

    const canPause = this.state === GameState.PLAYING || this.state === GameState.PAUSED;
    this.ui.btnPause.disabled = !canPause;
    this.ui.btnPause.textContent = this.state === GameState.PAUSED ? 'Resume' : 'Pause';

    Object.entries(this.ui.overlays).forEach(([stateKey, el]) => {
      const visible = this.state === stateKey;
      el.classList.toggle('overlay--visible', visible);
      el.setAttribute('aria-hidden', String(!visible));
    });
  }

  /* --------------------------------------------------------------------------
   * Main Loop (Fixed-Timestep Update + Variable Render)
   * ------------------------------------------------------------------------ */
  start() {
    if (this._rafId !== null) return;
    this._lastTimestamp = performance.now();
    this._rafId = requestAnimationFrame(this._loop);
  }

  stop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _loop = (timestamp) => {
    const rawDt = (timestamp - this._lastTimestamp) / 1000;
    this._lastTimestamp = timestamp;
    const frameDt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.maxDt);

    // FPS counter
    this._frameCount += 1;
    this._fpsTimer += rawDt;
    if (this._fpsTimer >= 0.5) {
      this._fps = Math.round(this._frameCount / this._fpsTimer);
      this._frameCount = 0;
      this._fpsTimer = 0;
    }

    // Fixed-timestep simulation
    this._accumulator += frameDt;
    while (this._accumulator >= GAME_CONFIG.fixedDt) {
      this._step(GAME_CONFIG.fixedDt);
      this._accumulator -= GAME_CONFIG.fixedDt;
      this.input.endFrame();
    }

    this._render();
    this._rafId = requestAnimationFrame(this._loop);
  };

  /* --------------------------------------------------------------------------
   * Game World Extension Points (Ready for Prompt 02+)
   * ------------------------------------------------------------------------ */
  resetWorld() {
    this.elapsedTime = 0;
    // Placeholder cursor/entity to confirm input & physics work out of the box
    this.marker = {
      x: GAME_CONFIG.width / 2,
      y: GAME_CONFIG.height / 2,
      radius: 16,
      speed: 300,
    };
  }

  _step(dt) {
    // Keep ambient canvas background gently animated except while paused
    if (this.state !== GameState.PAUSED) {
      this._updateAmbient(dt);
    }

    if (this.state === GameState.PLAYING) {
      this.elapsedTime += dt;
      this.update(dt);
    }
  }

  _updateAmbient(dt) {
    const { width, height } = GAME_CONFIG;
    for (const node of this.ambientNodes) {
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      if (node.x < 0) node.x = width;
      if (node.x > width) node.x = 0;
      if (node.y < 0) node.y = height;
      if (node.y > height) node.y = 0;
    }
  }

  /** Replace/expand this method with gameplay logic in subsequent prompts. */
  update(dt) {
    const axis = this.input.getAxis();
    if (axis.x !== 0 || axis.y !== 0) {
      this.marker.x += axis.x * this.marker.speed * dt;
      this.marker.y += axis.y * this.marker.speed * dt;
    } else if (this.input.pointer.down) {
      const dx = this.input.pointer.x - this.marker.x;
      const dy = this.input.pointer.y - this.marker.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        const move = Math.min(dist, this.marker.speed * 1.4 * dt);
        this.marker.x += (dx / dist) * move;
        this.marker.y += (dy / dist) * move;
      }
    }

    const r = this.marker.radius;
    this.marker.x = Math.max(r, Math.min(GAME_CONFIG.width - r, this.marker.x));
    this.marker.y = Math.max(r, Math.min(GAME_CONFIG.height - r, this.marker.y));
  }

  _render() {
    const ctx = this.ctx;
    this.viewport.applyTransform(ctx);

    this._renderBackground(ctx);
    this.render(ctx);

    if (this.debug) {
      this._renderDebugOverlay(ctx);
    }
  }

  _renderBackground(ctx) {
    const { width, height, gridSize, backgroundColor } = GAME_CONFIG;

    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);

    // Subtle reference grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = gridSize; x < width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = gridSize; y < height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Ambient nodes
    for (const node of this.ambientNodes) {
      ctx.fillStyle = `rgba(56, 189, 248, ${node.alpha})`;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Replace/expand this method with gameplay rendering in subsequent prompts. */
  render(ctx) {
    const { x, y, radius } = this.marker;

    // Crosshair guide lines
    if (this.state === GameState.PLAYING) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GAME_CONFIG.height);
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_CONFIG.width, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Center marker (engine readiness indicator)
    const pulse = 1 + Math.sin(this.elapsedTime * 3.5) * 0.08;
    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.45 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(-radius * 0.25, -radius * 0.25, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (this.state === GameState.PLAYING) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Canvas Engine Active — Move with WASD / Arrows or click & drag',
        GAME_CONFIG.width / 2,
        GAME_CONFIG.height - 20
      );
    }
  }

  _renderDebugOverlay(ctx) {
    const px = Math.round(this.input.pointer.x);
    const py = Math.round(this.input.pointer.y);
    const lines = [
      `FPS: ${this._fps}`,
      `State: ${this.state}`,
      `Time: ${this.elapsedTime.toFixed(1)}s`,
      `Pointer: (${px}, ${py})${this.input.pointer.down ? ' [DOWN]' : ''}`,
      `Scale: ${this.viewport.scaleX.toFixed(2)}x (${this.viewport.dpr} DPR)`,
    ];

    const boxX = 12;
    const boxY = 12;
    const lineHeight = 18;
    const boxW = 240;
    const boxH = lines.length * lineHeight + 14;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((line, idx) => {
      ctx.fillText(line, boxX + 10, boxY + 8 + idx * lineHeight);
    });
    ctx.restore();
  }
}

/* ============================================================================
 * 5. BOOTSTRAP
 * ========================================================================== */
const game = new GameEngine();
game.start();
window.gameEngine = game;
