/**
 * Fresco Caliper — 2D HTML5 Canvas Game
 * Core setup, responsive HiDPI canvas management, and game loop.
 */

(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("canvas-stage");
  const overlay = document.getElementById("overlay");
  const menuHome = document.getElementById("menu-home");
  const menuLevels = document.getElementById("menu-levels");
  const menuInstructions = document.getElementById("menu-instructions");
  const levelsBtn = document.getElementById("levels-btn");
  const instructionsBtn = document.getElementById("instructions-btn");
  const selectL1Btn = document.getElementById("select-l1-btn");
  const selectL2Btn = document.getElementById("select-l2-btn");
  const l2Badge = document.getElementById("l2-badge");
  const levelsBackBtn = document.getElementById("levels-back-btn");
  const instructionsBackBtn = document.getElementById("instructions-back-btn");
  const resultOverlay = document.getElementById("result-overlay");
  const resultEyebrow = document.getElementById("result-eyebrow");
  const resultTitle = document.getElementById("result-title");
  const resultSummary = document.getElementById("result-summary");
  const retryBtn = document.getElementById("retry-btn");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const startBtn = document.getElementById("start-btn");
  const resetBtn = document.getElementById("reset-btn");
  const scoreEl = document.getElementById("score-value");
  const precisionEl = document.getElementById("precision-value");
  const timerEl = document.getElementById("timer-value");
  const mistakesEl = document.getElementById("mistakes-value");
  const progressEl = document.getElementById("progress-value");
  const targetEl = document.getElementById("target-value");
  const processBtn = document.getElementById("process-btn");
  const widthEl = document.getElementById("width-value");
  const widthDecBtn = document.getElementById("width-dec-btn");
  const widthIncBtn = document.getElementById("width-inc-btn");

  // ---------------------------------------------------------------------------
  // Game State
  // ---------------------------------------------------------------------------
  const state = {
    mode: "menu", // "menu" | "playing"
    width: 0,
    height: 0,
    dpr: 1,
    time: 0,
    lastFrameTime: 0,
    score: 0,
    precision: null,
    plasterPattern: null,
    bgCacheCanvas: null,
    bgCacheLevel: null,
    bgCacheW: 0,
    bgCacheH: 0,
    bgCacheDpr: 0,
    pointer: {
      x: 0,
      y: 0,
      active: false,
      down: false,
    },
    caliper: {
      pivotX: 0,
      targetPivotX: 0,
      pivotY: 0,
      span: 140,
      targetSpan: 140,
      minSpan: 40,
      maxSpan: 320,
      step: 10,
      pulse: 0,
    },
    keys: {
      left: false,
      right: false,
      up: false,
      shrink: false,
      grow: false,
    },
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1, // 1 = right, -1 = left
      onGround: true,
      walkPhase: 0,
      squash: 1,
      interactTimer: 0,
    },
    ripples: [],
    particles: [],
    parts: [],
    feedback: [],
    spawnTimer: 0.6,
    totalChecked: 0,
    totalMatched: 0,
    mistakes: 0,
    dryTimeMax: 60,
    dryTimeLeft: 60,
    level: 1,
    activeLane: "left", // "left" | "right" in Level 2
    laneSorted: { left: false, right: false },
    alertLevel: 0, // 0..100 noise alert in Level 2
    sentries: [],
    level2Unlocked: false,
    maxMistakes: 3,
    levelQueue: [],
    levelDone: false,
    guideMessage: "",
  };

  const LEVEL_1_PARTS = [
    { width: 140, tolerance: 20, kind: "plaster" },
    { width: 180, tolerance: 18, kind: "mosaic" },
    { width: 110, tolerance: 18, kind: "plaster" },
    { width: 210, tolerance: 18, kind: "mosaic" },
    { width: 150, tolerance: 16, kind: "plaster" },
  ];

  const LEVEL_2_PARTS = [
    { width: 130, tolerance: 14, kind: "mosaic" },
    { width: 200, tolerance: 12, kind: "plaster" },
    { width: 95, tolerance: 12, kind: "mosaic" },
    { width: 230, tolerance: 12, kind: "plaster" },
    { width: 160, tolerance: 10, kind: "mosaic" },
    { width: 120, tolerance: 10, kind: "plaster" },
    { width: 190, tolerance: 10, kind: "mosaic" },
  ];

  // ---------------------------------------------------------------------------
  // Lightweight Web Audio Sound Effects (Zero external assets)
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  let lastTickTime = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.08, endFreq = null, delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const sfx = {
    tick() {
      const now = performance.now();
      if (now - lastTickTime < 45) return;
      lastTickTime = now;
      playTone(620, 0.045, "triangle", 0.045, 480);
    },
    switchLane() {
      playTone(440, 0.08, "sine", 0.055, 587);
    },
    success() {
      playTone(523.25, 0.14, "triangle", 0.075, null, 0);
      playTone(659.25, 0.16, "triangle", 0.075, null, 0.06);
      playTone(783.99, 0.22, "sine", 0.08, null, 0.12);
    },
    error() {
      playTone(200, 0.18, "sawtooth", 0.05, 130, 0);
      playTone(150, 0.22, "triangle", 0.06, 105, 0.07);
    },
    victory() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(f, 0.26, "triangle", 0.075, null, idx * 0.08);
      });
    },
  };

  function spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 45 + Math.random() * 85;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        r: 2 + Math.random() * 2.5,
        color,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.2,
      });
    }
  }

  // Create a subtle offscreen lime plaster texture pattern
  function buildPlasterPattern() {
    const tile = document.createElement("canvas");
    tile.width = 96;
    tile.height = 96;
    const tctx = tile.getContext("2d");

    tctx.fillStyle = "rgba(255, 248, 232, 0.0)";
    tctx.fillRect(0, 0, 96, 96);

    // Soft trowel speckles (deterministic pseudo-random)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 160; i++) {
      const x = rand() * 96;
      const y = rand() * 96;
      const r = 0.6 + rand() * 1.4;
      tctx.fillStyle =
        rand() > 0.5
          ? `rgba(255, 250, 238, ${0.08 + rand() * 0.12})`
          : `rgba(120, 98, 72, ${0.04 + rand() * 0.07})`;
      tctx.beginPath();
      tctx.arc(x, y, r, 0, Math.PI * 2);
      tctx.fill();
    }

    state.plasterPattern = ctx.createPattern(tile, "repeat");
  }

  // ---------------------------------------------------------------------------
  // Responsive HiDPI Canvas Setup
  // ---------------------------------------------------------------------------
  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));
    state.dpr = dpr;

    canvas.width = Math.floor(state.width * dpr);
    canvas.height = Math.floor(state.height * dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Re-center caliper pivot on resize
    const minDim = Math.min(state.width, state.height);
    state.bgCacheW = 0; // Invalidate cached dome backdrop on resize
    state.caliper.pivotX = state.level === 2
      ? (state.activeLane === "left" ? state.width * 0.3 : state.width * 0.7)
      : state.width * 0.5;
    state.caliper.targetPivotX = state.caliper.pivotX;
    state.caliper.pivotY = state.height * 0.34;
    state.caliper.minSpan = 40;
    state.caliper.maxSpan = Math.max(120, Math.round(minDim * 0.62));
    state.caliper.targetSpan = clampCaliper(state.caliper.targetSpan);
    state.caliper.span = clampCaliper(state.caliper.span);
    if (!state.pointer.active) {
      state.pointer.x = state.width * 0.5;
      state.pointer.y = state.height * 0.62;
    }

    // Keep active parts aligned with their lanes on resize
    for (const part of state.parts) {
      part.x =
        part.lane === "left"
          ? state.width * 0.3
          : part.lane === "right"
            ? state.width * 0.7
            : state.width * 0.5;
    }

    // Keep player grounded on the resized lower walkway
    const lowerDeckY = state.height * 0.84;
    if (!state.player.x || state.player.x > state.width - 24) {
      state.player.x = state.width * 0.5;
    }
    if (!state.player.y || state.player.y > lowerDeckY) {
      state.player.y = lowerDeckY;
      state.player.vy = 0;
      state.player.onGround = true;
    }
  }

  // ---------------------------------------------------------------------------
  // HUD & Lifecycle Controls
  // ---------------------------------------------------------------------------
  function clampCaliper(value) {
    return Math.max(state.caliper.minSpan, Math.min(state.caliper.maxSpan, value));
  }

  function adjustCaliperWidth(delta) {
    const prev = state.caliper.targetSpan;
    state.caliper.targetSpan = clampCaliper(state.caliper.targetSpan + delta);
    if (state.caliper.targetSpan !== prev) {
      state.caliper.pulse = 1;
      sfx.tick();
    }
    if (state.level === 2 && state.mode === "playing") {
      state.alertLevel = Math.min(100, state.alertLevel + Math.abs(delta) * 0.65);
    }
    updateHUD();
  }

  function updateHUD() {
    scoreEl.textContent = String(state.score);
    precisionEl.textContent =
      state.precision === null ? "--%" : `${state.precision}%`;
    if (mistakesEl) {
      mistakesEl.textContent = `${state.mistakes}/${state.maxMistakes}`;
    }
    if (progressEl) {
      const total = state.level === 2 ? LEVEL_2_PARTS.length : LEVEL_1_PARTS.length;
      const done = Math.min(total, state.totalChecked);
      progressEl.textContent = `L${state.level} · ${done}/${total}`;
    }
    if (targetEl) {
      const activePart =
        state.parts.find(
          (pt) => !pt.checked && (state.level !== 2 || pt.lane === state.activeLane)
        ) || state.parts.find((pt) => !pt.checked);
      if (state.mode !== "playing" || !activePart) {
        targetEl.textContent = "--";
        targetEl.classList.remove("ready");
      } else {
        targetEl.textContent = `${activePart.width} ±${activePart.tolerance} px`;
        const diff = Math.abs(Math.round(state.caliper.targetSpan) - activePart.width);
        targetEl.classList.toggle("ready", diff <= activePart.tolerance);
      }
    }
    if (timerEl) {
      const secs = Math.max(0, Math.ceil(state.dryTimeLeft));
      timerEl.textContent = `${secs}s`;
      timerEl.classList.toggle("warning", secs <= 15);
    }
    if (processBtn) {
      const hasWaiting = state.parts.some(
        (pt) =>
          pt.waiting &&
          !pt.checked &&
          (state.level !== 2 || pt.lane === state.activeLane)
      );
      processBtn.disabled =
        state.mode !== "playing" || state.levelDone || !hasWaiting;
    }
    if (widthEl) {
      widthEl.textContent = `${Math.round(state.caliper.targetSpan)} px`;
    }
  }

  function showMenuPanel(panel) {
    if (menuHome) menuHome.classList.toggle("hidden", panel !== "home");
    if (menuLevels) menuLevels.classList.toggle("hidden", panel !== "levels");
    if (menuInstructions) menuInstructions.classList.toggle("hidden", panel !== "instructions");

    if (selectL2Btn && l2Badge) {
      selectL2Btn.disabled = !state.level2Unlocked;
      l2Badge.textContent = state.level2Unlocked
        ? "Level II · Unlocked"
        : "Level II · Locked";
      l2Badge.classList.toggle("locked", !state.level2Unlocked);
    }
  }

  function showResultScreen(won, reasonText) {
    state.levelDone = true;
    if (won && state.level === 1) {
      state.level2Unlocked = true;
    }
    if (won) {
      sfx.victory();
    } else {
      sfx.error();
    }

    const isFinalVictory = won && state.level === 2;

    if (resultEyebrow) {
      resultEyebrow.textContent = isFinalVictory
        ? "Masterpiece Complete"
        : won
          ? `Level ${state.level} Complete`
          : `Level ${state.level} Failed`;
    }
    if (resultTitle) {
      resultTitle.textContent = isFinalVictory
        ? "Grand Fresco Victory!"
        : won
          ? "Well Measured!"
          : reasonText || "Try Again";
    }
    if (resultSummary) {
      const extra = isFinalVictory ? " · Both Lanes Sorted" : "";
      resultSummary.textContent = `Score ${state.score} · Precision ${state.precision ?? 0}% · Mistakes ${state.mistakes}/${state.maxMistakes}${extra}`;
    }
    if (retryBtn) {
      retryBtn.textContent = `Retry Level ${state.level}`;
    }
    if (nextLevelBtn) {
      nextLevelBtn.disabled = !state.level2Unlocked;
      nextLevelBtn.textContent = isFinalVictory
        ? "Play From Level 1"
        : state.level2Unlocked
          ? state.level === 1
            ? "Start Level 2"
            : "Replay Level 2"
          : "Level 2 Locked";
    }
    if (resultOverlay) {
      resultOverlay.classList.remove("hidden");
    }
    updateHUD();
  }

  function setActiveLane(lane) {
    if (state.level !== 2) return;
    if (state.activeLane !== lane) {
      sfx.switchLane();
    }
    state.activeLane = lane;
    state.caliper.targetPivotX = lane === "left" ? state.width * 0.3 : state.width * 0.7;
    updateHUD();
  }

  function initSentries() {
    const { width } = state;
    state.sentries = [
      { x: width * 0.28, dir: 1, speed: 62, minX: width * 0.14, maxX: width * 0.46, phase: 0 },
      { x: width * 0.72, dir: -1, speed: 68, minX: width * 0.54, maxX: width * 0.86, phase: 1.8 },
    ];
    state.alertLevel = 0;
  }

  function resetKeys() {
    state.keys.left = false;
    state.keys.right = false;
    state.keys.up = false;
    state.keys.shrink = false;
    state.keys.grow = false;
  }

  function startLevel(levelNum) {
    ensureAudio();
    resetKeys();
    state.mode = "playing";
    state.level = levelNum;
    state.activeLane = "left";
    state.laneSorted = { left: false, right: false };
    state.caliper.pivotX = levelNum === 2 ? state.width * 0.3 : state.width * 0.5;
    state.caliper.targetPivotX = state.caliper.pivotX;
    if (levelNum === 2) {
      initSentries();
    } else {
      state.sentries = [];
      state.alertLevel = 0;
    }
    state.score = 0;
    state.precision = null;
    state.mistakes = 0;
    state.dryTimeMax = levelNum === 1 ? 60 : 42;
    state.dryTimeLeft = state.dryTimeMax;
    state.parts = [];
    state.feedback = [];
    state.spawnTimer = 0.6;
    state.totalChecked = 0;
    state.totalMatched = 0;
    state.levelQueue = (levelNum === 1 ? LEVEL_1_PARTS : LEVEL_2_PARTS).map(
      (item) => ({ ...item })
    );
    state.levelDone = false;
    state.guideMessage =
      levelNum === 1
        ? "Level 1 · Use Q / E, Scroll, or − / + to match the part width"
        : "Level 2 · Faster pace & tighter tolerances — stay sharp!";
    overlay.classList.add("hidden");
    if (resultOverlay) resultOverlay.classList.add("hidden");
    updateHUD();
  }

  function startGame() {
    startLevel(1);
  }

  function resetGame() {
    resetKeys();
    state.score = 0;
    state.precision = null;
    state.mistakes = 0;
    state.dryTimeLeft = state.dryTimeMax;
    state.pointer.active = false;
    state.caliper.span = 140;
    state.caliper.targetSpan = 140;
    state.caliper.pivotX = state.width * 0.5;
    state.caliper.targetPivotX = state.width * 0.5;
    state.player.x = state.width * 0.5;
    state.player.y = state.height * 0.84;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.facing = 1;
    state.player.onGround = true;
    state.player.walkPhase = 0;
    state.player.squash = 1;
    state.player.interactTimer = 0;
    state.ripples = [];
    state.particles = [];
    state.parts = [];
    state.feedback = [];
    state.spawnTimer = 0.6;
    state.totalChecked = 0;
    state.totalMatched = 0;
    state.level = 1;
    state.levelQueue = [];
    state.levelDone = false;
    state.guideMessage = "";
    state.mode = "menu";
    showMenuPanel("home");
    overlay.classList.remove("hidden");
    if (resultOverlay) resultOverlay.classList.add("hidden");
    updateHUD();
  }

  // ---------------------------------------------------------------------------
  // Input Handling
  // ---------------------------------------------------------------------------
  function getPointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function bindEvents() {
    window.addEventListener("resize", resizeCanvas);

    startBtn.addEventListener("click", startGame);
    levelsBtn.addEventListener("click", () => showMenuPanel("levels"));
    instructionsBtn.addEventListener("click", () => showMenuPanel("instructions"));
    levelsBackBtn.addEventListener("click", () => showMenuPanel("home"));
    instructionsBackBtn.addEventListener("click", () => showMenuPanel("home"));
    selectL1Btn.addEventListener("click", () => startLevel(1));
    selectL2Btn.addEventListener("click", () => {
      if (state.level2Unlocked) startLevel(2);
    });
    resetBtn.addEventListener("click", resetGame);
    retryBtn.addEventListener("click", () => startLevel(state.level));
    nextLevelBtn.addEventListener("click", () => {
      if (state.level === 2 && state.levelDone && state.laneSorted.left && state.laneSorted.right) {
        startLevel(1);
      } else if (state.level2Unlocked) {
        startLevel(2);
      }
    });
    processBtn.addEventListener("click", processWaitingPart);
    widthDecBtn.addEventListener("click", () => adjustCaliperWidth(-state.caliper.step));
    widthIncBtn.addEventListener("click", () => adjustCaliperWidth(state.caliper.step));

    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const delta = event.deltaY < 0 ? state.caliper.step : -state.caliper.step;
        adjustCaliperWidth(delta);
      },
      { passive: false }
    );

    canvas.addEventListener("pointermove", (event) => {
      const pos = getPointerPosition(event);
      state.pointer.x = pos.x;
      state.pointer.y = pos.y;
      state.pointer.active = true;
    });

    canvas.addEventListener("pointerdown", (event) => {
      const pos = getPointerPosition(event);
      state.pointer.x = pos.x;
      state.pointer.y = pos.y;
      state.pointer.active = true;
      state.pointer.down = true;

      if (state.mode === "playing") {
        // Trigger interact animation & golden chalk ripple
        state.player.interactTimer = 0.28;
        state.player.facing = pos.x >= state.player.x ? 1 : -1;
        state.ripples.push({ x: pos.x, y: pos.y, life: 0, maxLife: 0.45 });

        // In Level 2, clicking switches to that lane first if different
        if (state.level === 2) {
          const clickedLane = pos.x < state.width * 0.5 ? "left" : "right";
          if (clickedLane !== state.activeLane) {
            setActiveLane(clickedLane);
            return;
          }
        }

        // If a part is waiting in the active lane, clicking processes it
        processWaitingPart();
      }
    });

    window.addEventListener("pointerup", () => {
      state.pointer.down = false;
    });

    canvas.addEventListener("pointerleave", () => {
      state.pointer.active = false;
    });

    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (event.key === "Enter") {
        if (state.mode === "menu") {
          startGame();
        } else if (state.mode === "playing") {
          processWaitingPart();
        }
        return;
      }
      if (key === "r") {
        resetGame();
        return;
      }
      if (key === "arrowleft" || key === "a") state.keys.left = true;
      if (key === "arrowright" || key === "d") state.keys.right = true;
      if (key === "arrowup" || key === "w" || event.key === " ") {
        if (state.mode === "playing") event.preventDefault();
        state.keys.up = true;
      }
      if (key === "q" || key === "[") state.keys.shrink = true;
      if (key === "e" || key === "]") state.keys.grow = true;
      if (state.level === 2 && state.mode === "playing") {
        if (event.key === "Tab") {
          event.preventDefault();
          setActiveLane(state.activeLane === "left" ? "right" : "left");
        } else if (key === "1") {
          setActiveLane("left");
        } else if (key === "2") {
          setActiveLane("right");
        }
      }
    });

    window.addEventListener("keyup", (event) => {
      const key = event.key.toLowerCase();
      if (key === "arrowleft" || key === "a") state.keys.left = false;
      if (key === "arrowright" || key === "d") state.keys.right = false;
      if (key === "arrowup" || key === "w" || event.key === " ") state.keys.up = false;
      if (key === "q" || key === "[") state.keys.shrink = false;
      if (key === "e" || key === "]") state.keys.grow = false;
    });
  }

  // ---------------------------------------------------------------------------
  // Update & Render Loop
  // ---------------------------------------------------------------------------
  function getScaffoldPlatforms() {
    const { width, height } = state;
    const postInset = Math.max(24, width * 0.06);
    const leftPostX = postInset;
    const rightPostX = width - postInset;
    const upperDeckY = height * 0.58;
    const lowerDeckY = height * 0.84;
    const sideDeckW = Math.min(width * 0.24, 210);

    return {
      minX: leftPostX + 14,
      maxX: rightPostX - 14,
      lower: { x1: leftPostX - 10, x2: rightPostX + 10, y: lowerDeckY },
      uppers: [
        { x1: leftPostX - 8, x2: leftPostX + sideDeckW + 2, y: upperDeckY },
        { x1: rightPostX - sideDeckW - 2, x2: rightPostX + 8, y: upperDeckY },
      ],
    };
  }

  function updatePlayer(dt) {
    const p = state.player;
    const plat = getScaffoldPlatforms();
    const moveSpeed = Math.max(220, Math.min(340, state.width * 0.34));
    const accel = p.onGround ? 14 : 8;
    const jumpVel = -Math.max(460, Math.min(620, state.height * 0.92));
    const gravity = Math.max(1250, state.height * 2.1);

    // Input direction (only active during playing mode)
    let dir = 0;
    if (state.mode === "playing") {
      if (state.keys.left) dir -= 1;
      if (state.keys.right) dir += 1;
    }

    // Smooth horizontal velocity easing
    const targetVx = dir * moveSpeed;
    p.vx += (targetVx - p.vx) * (1 - Math.exp(-accel * dt));
    if (Math.abs(p.vx) < 2 && dir === 0) p.vx = 0;

    if (dir !== 0) {
      p.facing = dir;
    } else if (state.mode === "playing" && state.pointer.active && Math.abs(state.pointer.x - p.x) > 18) {
      p.facing = state.pointer.x > p.x ? 1 : -1;
    }

    // Jump
    if (state.mode === "playing" && state.keys.up && p.onGround) {
      p.vy = jumpVel;
      p.onGround = false;
      p.squash = 1.18;
    }

    // Apply gravity & integrate
    const prevY = p.y;
    p.vy += gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Keep inside scaffold horizontal bounds
    if (p.x < plat.minX) {
      p.x = plat.minX;
      p.vx = 0;
    } else if (p.x > plat.maxX) {
      p.x = plat.maxX;
      p.vx = 0;
    }

    // Platform collisions (one-way upper side platforms + solid lower walkway)
    const wasOnGround = p.onGround;
    p.onGround = false;

    if (p.vy >= 0) {
      for (const u of plat.uppers) {
        if (p.x >= u.x1 && p.x <= u.x2 && prevY <= u.y + 8 && p.y >= u.y) {
          p.y = u.y;
          p.vy = 0;
          p.onGround = true;
          break;
        }
      }
      if (!p.onGround && p.y >= plat.lower.y) {
        p.y = plat.lower.y;
        p.vy = 0;
        p.onGround = true;
      }
    }

    // Soft landing squash
    if (!wasOnGround && p.onGround) {
      p.squash = 0.82;
    }
    p.squash += (1 - p.squash) * (1 - Math.exp(-12 * dt));

    // Walk animation phase
    if (p.onGround && Math.abs(p.vx) > 12) {
      p.walkPhase += dt * (Math.abs(p.vx) * 0.048);
    } else if (p.onGround) {
      p.walkPhase *= 0.85;
    }

    // Interact timer
    if (p.interactTimer > 0) {
      p.interactTimer = Math.max(0, p.interactTimer - dt);
    }
  }

  function getCaliperTipY() {
    const { span } = state.caliper;
    const armLength = Math.min(state.width, state.height) * 0.36;
    const halfSpan = Math.min(span * 0.5, armLength * 0.92);
    return (
      state.caliper.pivotY +
      Math.sqrt(Math.max(0, armLength * armLength - halfSpan * halfSpan))
    );
  }

  function spawnPart() {
    if (state.levelQueue.length > 0) {
      const next = state.levelQueue.shift();
      const clampedW = Math.round(clampCaliper(next.width) / 10) * 10;
      const isL2 = state.level === 2;
      let lane = "center";
      if (isL2) {
        const leftBusy = state.parts.some((pt) => !pt.checked && pt.lane === "left");
        const rightBusy = state.parts.some((pt) => !pt.checked && pt.lane === "right");
        if (leftBusy && !rightBusy) {
          lane = "right";
        } else if (rightBusy && !leftBusy) {
          lane = "left";
        } else {
          lane = state.levelQueue.length % 2 === 0 ? "left" : "right";
        }
      }
      const laneX =
        lane === "left"
          ? state.width * 0.3
          : lane === "right"
            ? state.width * 0.7
            : state.width * 0.5;

      if (!isL2) {
        state.caliper.pivotX = laneX;
      }

      state.parts.push({
        x: laneX,
        y: state.height * 0.14,
        vy: isL2 ? Math.max(92, state.height * 0.16) : Math.max(52, state.height * 0.1),
        width: clampedW,
        height: 30,
        tolerance: next.tolerance,
        kind: next.kind,
        lane,
        swayPhase: Math.random() * Math.PI * 2,
        waitLimit: isL2 ? 7.5 : 0, // Fair processing window in Level 2
        waitLeft: isL2 ? 7.5 : 0,
        waiting: false,
        checked: false,
        result: null, // "match" | "wide" | "narrow"
        fade: 1,
      });
      updateHUD();
      return;
    }

    state.levelDone = true;
    state.guideMessage = `Level 1 Complete! Score ${state.score} · Precision ${state.precision ?? 0}% · Press R to replay`;
  }

  function evaluateLevelCompletion(lastWasMatch) {
    if (state.mistakes >= state.maxMistakes) {
      state.guideMessage = `Too many mistakes (${state.mistakes}/${state.maxMistakes})`;
      showResultScreen(false, "Too Many Mistakes");
      return true;
    }

    const stillActive = state.parts.some((pt) => !pt.checked);
    if (state.levelQueue.length > 0 || stillActive) {
      state.guideMessage = lastWasMatch
        ? `Exact match! ${state.levelQueue.length} part(s) remaining`
        : `Mismatch (${state.mistakes}/${state.maxMistakes}) · Adjust carefully · ${state.levelQueue.length} left`;
      updateHUD();
      return false;
    }

    if (
      state.level === 2 &&
      (!state.laneSorted.left || !state.laneSorted.right)
    ) {
      state.guideMessage = "Both Lane A and Lane B must be sorted to win Level 2.";
      showResultScreen(false, "Both Lanes Required");
      return true;
    }

    state.guideMessage = `Level ${state.level} Complete!`;
    showResultScreen(true);
    return true;
  }

  function processWaitingPart() {
    const part = state.parts.find(
      (pt) =>
        pt.waiting &&
        !pt.checked &&
        (state.level !== 2 || pt.lane === state.activeLane)
    );
    if (!part) return;

    const tipY = getCaliperTipY();
    const measured = Math.round(state.caliper.targetSpan);
    const diff = measured - part.width;
    const absDiff = Math.abs(diff);

    part.waiting = false;
    part.checked = true;
    state.totalChecked += 1;

    if (absDiff <= part.tolerance) {
      part.result = "match";
      state.totalMatched += 1;
      if (part.lane === "left" || part.lane === "right") {
        state.laneSorted[part.lane] = true;
      }
      const bonus = Math.round((1 - absDiff / Math.max(1, part.tolerance)) * 5);
      const reward = 10 + bonus;
      state.score += reward;
      state.feedback.push({
        x: part.x,
        y: tipY - 22,
        text: `SORTED! +${reward} pts (${absDiff === 0 ? "EXACT" : `±${absDiff} px`})`,
        color: "#2e7d4f",
        life: 0,
        maxLife: 1.2,
      });
      state.ripples.push({ x: part.x, y: tipY, life: 0, maxLife: 0.55 });
      spawnParticles(part.x, tipY, "#e2c275", 12);
      sfx.success();
    } else {
      part.result = diff > 0 ? "wide" : "narrow";
      state.mistakes += 1;
      const sign = diff > 0 ? `+${diff}` : `${diff}`;
      state.feedback.push({
        x: part.x,
        y: tipY - 22,
        text: `MISTAKE! Needs ${part.width} ±${part.tolerance} px (${sign} px)`,
        color: "#b5543a",
        life: 0,
        maxLife: 1.35,
      });
      spawnParticles(part.x, tipY, "#b5543a", 8);
      sfx.error();
    }

    state.precision = Math.round((state.totalMatched / state.totalChecked) * 100);
    evaluateLevelCompletion(part.result === "match");
  }

  function updateParts(dt) {
    if (state.mode !== "playing") return;

    state.spawnTimer -= dt;
    const maxActive = state.level === 2 ? 2 : 1;
    if (
      !state.levelDone &&
      state.spawnTimer <= 0 &&
      state.parts.filter((pt) => !pt.checked).length < maxActive
    ) {
      spawnPart();
      state.spawnTimer = state.level === 2 ? 1.15 : 1.6;
    }

    const tipY = getCaliperTipY();

    for (let i = state.parts.length - 1; i >= 0; i--) {
      const part = state.parts[i];

      if (!part.checked && !part.waiting) {
        part.y += part.vy * dt;
        // Pause at caliper tips so player can adjust width before processing
        if (part.y >= tipY - part.height * 0.5) {
          part.y = tipY - part.height * 0.5;
          part.waiting = true;
          state.guideMessage = `Match ${part.width} ±${part.tolerance} px, then click Process (or Enter)`;
          updateHUD();
        }
      } else if (part.waiting && !part.checked) {
        part.y = tipY - part.height * 0.5;
        // Count down processing window in Level 2
        if (part.waitLimit > 0) {
          part.waitLeft -= dt;
          if (part.waitLeft <= 0) {
            part.waiting = false;
            part.checked = true;
            part.result = "timeout";
            state.totalChecked += 1;
            state.mistakes += 1;
            state.precision = Math.round((state.totalMatched / state.totalChecked) * 100);
            state.feedback.push({
              x: part.x,
              y: tipY - 22,
              text: "TIME OUT! Too slow",
              color: "#b5543a",
              life: 0,
              maxLife: 1.25,
            });
            spawnParticles(part.x, tipY, "#b5543a", 8);
            sfx.error();
            if (evaluateLevelCompletion(false)) {
              return;
            }
          }
        }
      } else if (part.checked) {
        part.y += part.vy * 0.65 * dt;
        part.fade -= dt * 1.8;
        if (part.fade <= 0 || part.y > state.height * 0.84) {
          state.parts.splice(i, 1);
        }
      }
    }

    // Update floating sorting feedback labels
    for (let i = state.feedback.length - 1; i >= 0; i--) {
      const f = state.feedback[i];
      f.life += dt;
      f.y -= 28 * dt;
      if (f.life >= f.maxLife) {
        state.feedback.splice(i, 1);
      }
    }
  }

  function update(dt) {
    state.time += dt;

    // Lime plaster drying timer (counts down during Level 1)
    if (state.mode === "playing" && !state.levelDone) {
      const prevSec = Math.ceil(state.dryTimeLeft);
      state.dryTimeLeft = Math.max(0, state.dryTimeLeft - dt);
      const nextSec = Math.ceil(state.dryTimeLeft);
      if (nextSec !== prevSec) {
        updateHUD();
      }
      if (state.dryTimeLeft <= 0) {
        state.guideMessage = "Plaster dried before all parts were sorted.";
        showResultScreen(false, "Plaster Dried");
      }
    }

    // Continuous keyboard caliper adjustment (Q/[ to shrink, E/] to grow)
    const adjustRate = 180;
    if (state.keys.shrink || state.keys.grow) {
      const dir = (state.keys.grow ? 1 : 0) - (state.keys.shrink ? 1 : 0);
      const prev = state.caliper.targetSpan;
      state.caliper.targetSpan = clampCaliper(state.caliper.targetSpan + dir * adjustRate * dt);
      if (Math.abs(state.caliper.targetSpan - prev) > 0.2) {
        state.caliper.pulse = Math.max(state.caliper.pulse, 0.5);
        sfx.tick();
      }
      if (state.level === 2 && state.mode === "playing") {
        state.alertLevel = Math.min(100, state.alertLevel + dt * 28);
      }
      updateHUD();
    } else if (state.level === 2 && state.alertLevel > 0) {
      state.alertLevel = Math.max(0, state.alertLevel - dt * 16);
    }

    // Update patrolling sentries in Level 2
    if (state.level === 2 && state.mode === "playing") {
      const alerted = state.alertLevel >= 65;
      for (const s of state.sentries) {
        const mult = alerted ? 1.85 : 1;
        s.x += s.dir * s.speed * mult * dt;
        s.phase += dt * (alerted ? 9 : 4.8);
        if (s.x <= s.minX) {
          s.x = s.minX;
          s.dir = 1;
        } else if (s.x >= s.maxX) {
          s.x = s.maxX;
          s.dir = -1;
        }
      }
    }

    // Smoothly ease caliper span & pivot position toward target
    const easing = 1 - Math.exp(-14 * dt);
    state.caliper.span += (state.caliper.targetSpan - state.caliper.span) * easing;
    state.caliper.pivotX += (state.caliper.targetPivotX - state.caliper.pivotX) * easing;
    state.caliper.pulse = Math.max(0, state.caliper.pulse - dt * 4.5);

    // Update lightweight sorting particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life += dt;
      pt.vy += 180 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life >= pt.maxLife) {
        state.particles.splice(i, 1);
      }
    }

    updateParts(dt);
    updatePlayer(dt);

    // Update golden chalk ripples
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const r = state.ripples[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        state.ripples.splice(i, 1);
      }
    }
  }

  function renderDomeToContext(targetCtx) {
    const { width, height } = state;
    const cx = width * 0.5;
    const domeBaseY = height * 0.96;
    const domeR = Math.max(width * 0.58, height * 0.98);
    const oculusY = height * 0.085;
    const oculusRx = Math.min(width * 0.11, 88);
    const oculusRy = Math.max(12, oculusRx * 0.28);

    // Warm interior dome gradient (richer twilight lapis & ochre in Level 2)
    const isL2 = state.level === 2;
    const bg = targetCtx.createRadialGradient(
      cx,
      oculusY + 20,
      Math.min(width, height) * 0.04,
      cx,
      height * 0.55,
      Math.max(width, height) * 0.92
    );
    if (isL2) {
      bg.addColorStop(0, "#f5d79b");
      bg.addColorStop(0.28, "#b79973");
      bg.addColorStop(0.65, "#425870");
      bg.addColorStop(1, "#1f2a38");
    } else {
      bg.addColorStop(0, "#f7e8c1");
      bg.addColorStop(0.28, "#e6d2ab");
      bg.addColorStop(0.65, "#cbb28b");
      bg.addColorStop(1, "#6f563d");
    }
    targetCtx.fillStyle = bg;
    targetCtx.fillRect(0, 0, width, height);

    // Soft lime plaster texture overlay
    if (state.plasterPattern) {
      targetCtx.fillStyle = state.plasterPattern;
      targetCtx.fillRect(0, 0, width, height);
    }

    // Converging stone dome ribs
    targetCtx.save();
    const ribCount = 8;
    for (let i = 0; i <= ribCount; i++) {
      const t = i / ribCount;
      const topX = cx + (t - 0.5) * oculusRx * 1.9;
      const botX = cx + (t - 0.5) * width * 1.28;
      const ctrlX = cx + (t - 0.5) * width * 0.86;
      const ctrlY = height * 0.34;

      targetCtx.strokeStyle = "rgba(92, 69, 48, 0.28)";
      targetCtx.lineWidth = Math.max(2, width * 0.008);
      targetCtx.beginPath();
      targetCtx.moveTo(topX, oculusY);
      targetCtx.quadraticCurveTo(ctrlX, ctrlY, botX, domeBaseY + 24);
      targetCtx.stroke();

      // Highlight edge on each rib
      targetCtx.strokeStyle = "rgba(255, 244, 214, 0.32)";
      targetCtx.lineWidth = 1.5;
      targetCtx.beginPath();
      targetCtx.moveTo(topX + 2, oculusY);
      targetCtx.quadraticCurveTo(ctrlX + 3, ctrlY, botX + 4, domeBaseY + 24);
      targetCtx.stroke();
    }
    targetCtx.restore();

    // Curved mosaic tile bands across the dome vault
    drawMosaicBand(targetCtx, cx, height * 0.24, width * 0.44, height * 0.055, 24, "#2d4e6b", "#c49a45", "#efe6d5");
    drawMosaicBand(targetCtx, cx, height * 0.46, width * 0.56, height * 0.075, 30, "#b5543a", "#e2c275", "#2d4e6b");
    drawMosaicBand(targetCtx, cx, height * 0.72, width * 0.68, height * 0.095, 36, "#2d4e6b", "#b5543a", "#e2c275");

    // Fresh lime plaster (intonaco) work patches
    drawLimePlasterPatch(targetCtx, cx - width * 0.22, height * 0.38, width * 0.14, height * 0.11, -0.14);
    drawLimePlasterPatch(targetCtx, cx + width * 0.24, height * 0.52, width * 0.13, height * 0.1, 0.12);
    drawLimePlasterPatch(targetCtx, cx, height * 0.61, width * 0.19, height * 0.12, 0.03);

    // Sunlit oculus sky aperture at top center
    targetCtx.save();
    const beamGrad = targetCtx.createLinearGradient(cx, oculusY, cx, height * 0.78);
    beamGrad.addColorStop(0, "rgba(255, 248, 214, 0.36)");
    beamGrad.addColorStop(0.55, "rgba(255, 236, 179, 0.10)");
    beamGrad.addColorStop(1, "rgba(255, 236, 179, 0)");
    targetCtx.fillStyle = beamGrad;
    targetCtx.beginPath();
    targetCtx.moveTo(cx - oculusRx * 0.9, oculusY);
    targetCtx.lineTo(cx + oculusRx * 0.9, oculusY);
    targetCtx.lineTo(cx + width * 0.28, height * 0.85);
    targetCtx.lineTo(cx - width * 0.28, height * 0.85);
    targetCtx.closePath();
    targetCtx.fill();

    // Oculus stone rim
    targetCtx.fillStyle = "#4d3c2d";
    targetCtx.beginPath();
    targetCtx.ellipse(cx, oculusY, oculusRx + 10, oculusRy + 7, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Oculus sky opening
    const skyGrad = targetCtx.createRadialGradient(cx, oculusY - 4, 4, cx, oculusY, oculusRx);
    skyGrad.addColorStop(0, "#fffdf5");
    skyGrad.addColorStop(0.6, "#b8d9eb");
    skyGrad.addColorStop(1, "#6f9ab5");
    targetCtx.fillStyle = skyGrad;
    targetCtx.beginPath();
    targetCtx.ellipse(cx, oculusY, oculusRx, oculusRy, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Gold inner trim
    targetCtx.strokeStyle = "#d9b763";
    targetCtx.lineWidth = 2.5;
    targetCtx.beginPath();
    targetCtx.ellipse(cx, oculusY, oculusRx + 3, oculusRy + 2, 0, 0, Math.PI * 2);
    targetCtx.stroke();
    targetCtx.restore();

    // Subtle dark outer arch vignette for depth
    targetCtx.save();
    targetCtx.strokeStyle = "rgba(44, 32, 22, 0.42)";
    targetCtx.lineWidth = Math.max(10, width * 0.018);
    targetCtx.beginPath();
    targetCtx.arc(cx, domeBaseY, domeR, Math.PI * 1.05, Math.PI * 1.95);
    targetCtx.stroke();
    targetCtx.restore();
  }

  function drawDomeArchitecture() {
    const { width, height, dpr, level } = state;
    if (
      !state.bgCacheCanvas ||
      state.bgCacheW !== width ||
      state.bgCacheH !== height ||
      state.bgCacheDpr !== dpr ||
      state.bgCacheLevel !== level
    ) {
      if (!state.bgCacheCanvas) {
        state.bgCacheCanvas = document.createElement("canvas");
      }
      state.bgCacheCanvas.width = Math.max(1, Math.floor(width * dpr));
      state.bgCacheCanvas.height = Math.max(1, Math.floor(height * dpr));
      const bctx = state.bgCacheCanvas.getContext("2d");
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderDomeToContext(bctx);
      state.bgCacheW = width;
      state.bgCacheH = height;
      state.bgCacheDpr = dpr;
      state.bgCacheLevel = level;
    }

    ctx.drawImage(state.bgCacheCanvas, 0, 0, width, height);
  }

  function drawMosaicBand(targetCtx, cx, y, halfSpan, archDrop, count, c1, c2, c3) {
    targetCtx.save();
    const bandH = Math.max(10, Math.min(18, state.height * 0.026));

    // Backing strip
    targetCtx.strokeStyle = "rgba(44, 36, 29, 0.25)";
    targetCtx.lineWidth = bandH + 4;
    targetCtx.beginPath();
    targetCtx.moveTo(cx - halfSpan, y + archDrop);
    targetCtx.quadraticCurveTo(cx, y - archDrop, cx + halfSpan, y + archDrop);
    targetCtx.stroke();

    // Alternating diamond mosaic tesserae
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const omt = 1 - t;
      const px = omt * omt * (cx - halfSpan) + 2 * omt * t * cx + t * t * (cx + halfSpan);
      const py = omt * omt * (y + archDrop) + 2 * omt * t * (y - archDrop) + t * t * (y + archDrop);
      const s = bandH * 0.46;

      targetCtx.fillStyle = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
      targetCtx.beginPath();
      targetCtx.moveTo(px, py - s);
      targetCtx.lineTo(px + s * 0.9, py);
      targetCtx.lineTo(px, py + s);
      targetCtx.lineTo(px - s * 0.9, py);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.strokeStyle = "rgba(44, 36, 29, 0.22)";
      targetCtx.lineWidth = 0.8;
      targetCtx.stroke();
    }
    targetCtx.restore();
  }

  function drawLimePlasterPatch(targetCtx, x, y, rx, ry, angle) {
    targetCtx.save();
    targetCtx.translate(x, y);
    targetCtx.rotate(angle);

    // Subtle recessed edge shadow
    targetCtx.fillStyle = "rgba(88, 69, 49, 0.16)";
    targetCtx.beginPath();
    targetCtx.ellipse(2, 3, rx * 1.03, ry * 1.04, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Fresh wet lime plaster surface
    const pGrad = targetCtx.createRadialGradient(-rx * 0.2, -ry * 0.2, 4, 0, 0, rx);
    pGrad.addColorStop(0, "rgba(248, 243, 232, 0.9)");
    pGrad.addColorStop(0.75, "rgba(235, 224, 202, 0.78)");
    pGrad.addColorStop(1, "rgba(216, 200, 172, 0.55)");
    targetCtx.fillStyle = pGrad;
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.strokeStyle = "rgba(181, 84, 58, 0.28)";
    targetCtx.lineWidth = 1.5;
    targetCtx.setLineDash([4, 4]);
    targetCtx.stroke();
    targetCtx.setLineDash([]);

    targetCtx.restore();
  }

  function drawScaffold() {
    const { width, height } = state;
    const postInset = Math.max(24, width * 0.06);
    const leftPostX = postInset;
    const rightPostX = width - postInset;
    const topY = height * 0.28;
    const botY = height - 4;
    const upperDeckY = height * 0.58;
    const lowerDeckY = height * 0.84;
    const sideDeckW = Math.min(width * 0.24, 210);

    ctx.save();

    // Cross-bracing behind side platforms
    ctx.strokeStyle = "rgba(92, 61, 36, 0.72)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    // Left bay brace
    ctx.moveTo(leftPostX, upperDeckY);
    ctx.lineTo(leftPostX + sideDeckW - 22, lowerDeckY);
    ctx.moveTo(leftPostX + sideDeckW - 22, upperDeckY);
    ctx.lineTo(leftPostX, lowerDeckY);
    // Right bay brace
    ctx.moveTo(rightPostX, upperDeckY);
    ctx.lineTo(rightPostX - sideDeckW + 22, lowerDeckY);
    ctx.moveTo(rightPostX - sideDeckW + 22, upperDeckY);
    ctx.lineTo(rightPostX, lowerDeckY);
    ctx.stroke();

    // Vertical timber poles
    const poles = [
      leftPostX,
      leftPostX + sideDeckW - 22,
      rightPostX - sideDeckW + 22,
      rightPostX,
    ];
    for (const px of poles) {
      drawTimberPost(px, topY, botY, 10);
    }

    // Upper left and right artist platforms
    drawTimberPlatform(leftPostX - 8, upperDeckY, sideDeckW + 10, 14);
    drawTimberPlatform(rightPostX - sideDeckW - 2, upperDeckY, sideDeckW + 10, 14);

    // Level 2: extra center truss bridge & split sorting lane divider
    if (state.level === 2) {
      const midW = Math.min(width * 0.2, 170);
      const midY = height * 0.69;
      drawTimberPost(width * 0.5, midY, lowerDeckY, 9);
      drawTimberPlatform(width * 0.5 - midW * 0.5, midY, midW, 13);

      // Glowing brass split-lane divider
      ctx.save();
      ctx.strokeStyle = "rgba(226, 194, 117, 0.72)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(width * 0.5, height * 0.17);
      ctx.lineTo(width * 0.5, lowerDeckY - 6);
      ctx.stroke();
      ctx.setLineDash([]);

      // Lane header banners & active lane highlight
      const leftActive = state.activeLane === "left";
      ctx.fillStyle = leftActive
        ? "rgba(226, 194, 117, 0.14)"
        : "rgba(226, 194, 117, 0.0)";
      ctx.fillRect(leftPostX, height * 0.16, width * 0.5 - leftPostX, lowerDeckY - height * 0.16);
      ctx.fillStyle = !leftActive
        ? "rgba(226, 194, 117, 0.14)"
        : "rgba(226, 194, 117, 0.0)";
      ctx.fillRect(width * 0.5, height * 0.16, rightPostX - width * 0.5, lowerDeckY - height * 0.16);

      ctx.font = '700 11px Georgia, "Times New Roman", serif';
      ctx.textAlign = "center";
      ctx.fillStyle = leftActive ? "#f5d79b" : "rgba(247, 238, 219, 0.55)";
      ctx.fillText(
        leftActive ? "▶ LANE A · LEFT [1]" : "LANE A · LEFT [1]",
        width * 0.3,
        height * 0.19
      );
      ctx.fillStyle = !leftActive ? "#f5d79b" : "rgba(247, 238, 219, 0.55)";
      ctx.fillText(
        !leftActive ? "▶ LANE B · RIGHT [2]" : "LANE B · RIGHT [2]",
        width * 0.7,
        height * 0.19
      );
      ctx.restore();
    }

    // Full lower walkway platform
    drawTimberPlatform(leftPostX - 10, lowerDeckY, rightPostX - leftPostX + 20, 16);

    // Rope lashings at joints
    const ropeY = [upperDeckY + 2, lowerDeckY + 2];
    for (const px of poles) {
      for (const ry of ropeY) {
        drawRopeLashing(px, ry);
      }
    }

    // Terracotta pigment pots resting on upper platforms
    drawPigmentPot(leftPostX + 36, upperDeckY, "#b5543a");
    drawPigmentPot(leftPostX + 60, upperDeckY, "#2d4e6b");
    drawPigmentPot(rightPostX - 48, upperDeckY, "#c49a45");
    drawPigmentPot(rightPostX - 72, upperDeckY, "#5d7d52");

    // Decorative corner medallions on the lower frame
    drawCornerMedallion(leftPostX + 18, height * 0.14);
    drawCornerMedallion(rightPostX - 18, height * 0.14);

    ctx.restore();
  }

  function drawTimberPost(x, y1, y2, w) {
    const grad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    grad.addColorStop(0, "#4b321e");
    grad.addColorStop(0.45, "#875c38");
    grad.addColorStop(1, "#3f2917");
    ctx.fillStyle = grad;
    ctx.fillRect(x - w / 2, y1, w, y2 - y1);
  }

  function drawTimberPlatform(x, y, w, h) {
    // Drop shadow
    ctx.fillStyle = "rgba(28, 19, 12, 0.35)";
    ctx.fillRect(x + 2, y + h, w, 6);

    // Plank body
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, "#a67549");
    grad.addColorStop(0.55, "#7d5330");
    grad.addColorStop(1, "#4d321c");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Plank bevel highlight
    ctx.fillStyle = "rgba(242, 212, 166, 0.38)";
    ctx.fillRect(x, y, w, 2.5);

    ctx.strokeStyle = "#362213";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, w, h);
  }

  function drawRopeLashing(x, y) {
    ctx.strokeStyle = "#c9a66b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 4);
    ctx.lineTo(x + 7, y + 4);
    ctx.moveTo(x + 7, y - 4);
    ctx.lineTo(x - 7, y + 4);
    ctx.stroke();
  }

  function drawPigmentPot(x, groundY, pigmentColor) {
    // Pot rim shadow
    ctx.fillStyle = "rgba(28, 19, 12, 0.3)";
    ctx.beginPath();
    ctx.ellipse(x, groundY + 1, 9, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Terracotta body
    ctx.fillStyle = "#b55d3c";
    ctx.beginPath();
    ctx.moveTo(x - 7, groundY - 12);
    ctx.lineTo(x + 7, groundY - 12);
    ctx.lineTo(x + 5, groundY);
    ctx.lineTo(x - 5, groundY);
    ctx.closePath();
    ctx.fill();

    // Pigment top
    ctx.fillStyle = pigmentColor;
    ctx.beginPath();
    ctx.ellipse(x, groundY - 12, 7, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small brush sticking out
    ctx.strokeStyle = "#3d2817";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + 2, groundY - 12);
    ctx.lineTo(x + 8, groundY - 24);
    ctx.stroke();
  }

  function drawCornerMedallion(x, y) {
    const r = Math.min(20, Math.max(12, state.width * 0.024));
    ctx.save();
    ctx.fillStyle = "#2d4e6b";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#d9b763";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 8-point gold rosette star
    ctx.fillStyle = "#e2c275";
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(a) * r * 0.42,
        y + Math.sin(a) * r * 0.42,
        r * 0.22,
        r * 0.09,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.fillStyle = "#b5543a";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBrassCaliper() {
    const { pivotX, pivotY, span } = state.caliper;
    const armLength = Math.min(state.width, state.height) * 0.36;
    const halfSpan = Math.min(span * 0.5, armLength * 0.92);
    const tipY = pivotY + Math.sqrt(Math.max(0, armLength * armLength - halfSpan * halfSpan));
    const leftTipX = pivotX - halfSpan;
    const rightTipX = pivotX + halfSpan;

    ctx.save();

    // Soft measurement guide line between tips
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(45, 78, 107, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftTipX, tipY);
    ctx.lineTo(rightTipX, tipY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Caliper arms
    ctx.lineCap = "round";
    ctx.strokeStyle = "#8a6822";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(leftTipX, tipY);
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(rightTipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = "#d9b763";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(leftTipX, tipY);
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(rightTipX, tipY);
    ctx.stroke();

    // Steel drafting tips
    ctx.fillStyle = "#3a3532";
    ctx.beginPath();
    ctx.arc(leftTipX, tipY, 4, 0, Math.PI * 2);
    ctx.arc(rightTipX, tipY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Brass hinge pivot
    ctx.fillStyle = "#b5543a";
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f2dca2";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Live span readout badge on parchment pill
    const badgeText = `${Math.round(state.caliper.targetSpan)} px`;
    ctx.font = '700 13px Georgia, "Times New Roman", serif';
    const textW = ctx.measureText(badgeText).width;
    const bw = textW + 22;
    const bh = 24;
    const bx = pivotX - bw * 0.5;
    const by = tipY + 12;

    ctx.fillStyle = "rgba(247, 238, 219, 0.94)";
    ctx.strokeStyle = "#b5543a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2c241d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, pivotX, by + bh * 0.5 + 0.5);

    ctx.restore();
  }

  function drawPlayer() {
    const p = state.player;
    const moving = p.onGround && Math.abs(p.vx) > 12;
    const breath = Math.sin(state.time * 2.8) * 1.5;
    const bounce = moving ? Math.abs(Math.sin(p.walkPhase)) * 3.5 : 0;
    const legSwing = moving ? Math.sin(p.walkPhase) * 9 : p.onGround ? 0 : 7;
    const armSwing = moving ? -Math.sin(p.walkPhase) * 8 : 0;
    const interactLift = p.interactTimer > 0 ? Math.sin((p.interactTimer / 0.28) * Math.PI) * 18 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Contact shadow on platform
    ctx.fillStyle = "rgba(32, 22, 14, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 1, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Facing & squash-and-stretch
    ctx.scale(p.facing * (2 - p.squash), p.squash);
    ctx.translate(0, -bounce);

    // Flowing scarf tail
    ctx.strokeStyle = "#b5543a";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -36 + breath * 0.4);
    ctx.quadraticCurveTo(
      -15,
      -30 + Math.sin(state.time * 6 + p.walkPhase) * 3,
      -20 - Math.min(8, Math.abs(p.vx) * 0.025),
      -24
    );
    ctx.stroke();

    // Back leg
    ctx.strokeStyle = "#3f2e22";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.lineTo(-3 - legSwing, -3);
    ctx.stroke();

    // Front leg
    ctx.strokeStyle = "#4d392b";
    ctx.beginPath();
    ctx.moveTo(3, -18);
    ctx.lineTo(3 + legSwing, -3);
    ctx.stroke();

    // Renaissance tunic
    ctx.fillStyle = "#2d4e6b";
    ctx.beginPath();
    ctx.roundRect(-10, -39 + breath * 0.4, 20, 23, 5);
    ctx.fill();

    // Leather artisan apron
    ctx.fillStyle = "#c49a45";
    ctx.beginPath();
    ctx.roundRect(-6, -34 + breath * 0.4, 13, 18, 3);
    ctx.fill();

    // Belt
    ctx.fillStyle = "#4d321c";
    ctx.fillRect(-10, -25 + breath * 0.4, 20, 4);

    // Head
    ctx.fillStyle = "#f1cfa9";
    ctx.beginPath();
    ctx.arc(0, -48 + breath * 0.5, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye facing forward
    ctx.fillStyle = "#2c241d";
    ctx.beginPath();
    ctx.arc(4, -49 + breath * 0.5, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Terracotta Renaissance beret
    ctx.fillStyle = "#b5543a";
    ctx.beginPath();
    ctx.ellipse(-1, -55 + breath * 0.5, 12.5, 5.5, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a3822";
    ctx.fillRect(-9, -54 + breath * 0.5, 18, 3);

    // Front arm holding brush / brass caliper
    const handX = 11 + armSwing * 0.5 + interactLift * 0.45;
    const handY = -24 + breath * 0.4 - interactLift;
    ctx.strokeStyle = "#f1cfa9";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(5, -35 + breath * 0.4);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Small golden brush in hand
    ctx.strokeStyle = "#e2c275";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(handX - 2, handY + 2);
    ctx.lineTo(handX + 10, handY - 10);
    ctx.stroke();

    ctx.restore();
  }

  function drawRipples() {
    ctx.save();
    for (const r of state.ripples) {
      const t = r.life / r.maxLife;
      const radius = 8 + t * 34;
      ctx.strokeStyle = `rgba(226, 194, 117, ${1 - t})`;
      ctx.lineWidth = 2.5 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParts() {
    ctx.save();
    for (const part of state.parts) {
      const swayX =
        !part.waiting && !part.checked
          ? Math.sin(state.time * 2.6 + (part.swayPhase || 0)) * 2.5
          : 0;
      const pulseScale = part.waiting
        ? 1 + Math.sin(state.time * 5.2) * 0.018
        : part.result === "match"
          ? 1 + (1 - part.fade) * 0.14
          : 1;
      const px = part.x + swayX;
      const x = px - (part.width * pulseScale) * 0.5;
      const y = part.y - (part.height * pulseScale) * 0.5;
      const w = part.width * pulseScale;
      const h = part.height * pulseScale;
      ctx.globalAlpha = Math.max(0, part.fade);

      // Tolerance bracket markers
      const tolOuterL = part.x - part.width * 0.5 - part.tolerance;
      const tolOuterR = part.x + part.width * 0.5 + part.tolerance;
      ctx.strokeStyle =
        part.result === "match"
          ? "#2e7d4f"
          : part.checked
            ? "#b5543a"
            : "rgba(45, 78, 107, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(tolOuterL, y - 4);
      ctx.lineTo(tolOuterL, y + part.height + 4);
      ctx.moveTo(tolOuterR, y - 4);
      ctx.lineTo(tolOuterR, y + part.height + 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Part body
      if (part.kind === "mosaic") {
        ctx.fillStyle = part.result === "match" ? "#3c7a57" : "#2d4e6b";
        ctx.strokeStyle = "#e2c275";
      } else {
        ctx.fillStyle = part.result === "match" ? "#dceee0" : "#f2e8d5";
        ctx.strokeStyle = "#b5543a";
      }
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();
      ctx.stroke();

      // Subtle mosaic diamond inlay
      if (part.kind === "mosaic") {
        const tiles = Math.max(3, Math.floor(part.width / 22));
        ctx.fillStyle = "rgba(226, 194, 117, 0.35)";
        for (let i = 0; i < tiles; i++) {
          const tx = x + ((i + 0.5) / tiles) * w;
          ctx.beginPath();
          ctx.moveTo(tx, part.y - 6);
          ctx.lineTo(tx + 5, part.y);
          ctx.lineTo(tx, part.y + 6);
          ctx.lineTo(tx - 5, part.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Required width & tolerance label
      ctx.fillStyle = part.kind === "mosaic" ? "#fff8e8" : "#2c241d";
      ctx.font = '700 12px Georgia, "Times New Roman", serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        part.waiting ? `${part.width} ±${part.tolerance} px · READY` : `${part.width} ±${part.tolerance} px`,
        px,
        part.y + 0.5
      );

      // Processing window bar in Level 2
      if (part.waiting && part.waitLimit > 0) {
        const ratio = Math.max(0, part.waitLeft / part.waitLimit);
        const bw = part.width - 8;
        ctx.fillStyle = "rgba(28, 20, 14, 0.55)";
        ctx.fillRect(part.x - bw * 0.5, y + part.height + 4, bw, 4);
        ctx.fillStyle = ratio < 0.35 ? "#f08a6c" : "#e2c275";
        ctx.fillRect(part.x - bw * 0.5, y + part.height + 4, bw * ratio, 4);
      }
    }
    ctx.restore();
  }

  function drawFeedback() {
    ctx.save();
    for (const f of state.feedback) {
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = '700 14px Georgia, "Times New Roman", serif';
      const w = ctx.measureText(f.text).width + 18;
      ctx.fillStyle = "rgba(247, 238, 219, 0.94)";
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(f.x - w * 0.5, f.y - 12, w, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = f.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  function drawSentries() {
    if (state.level !== 2 || state.sentries.length === 0) return;

    const groundY = state.height * 0.84;
    const alerted = state.alertLevel >= 65;

    ctx.save();

    // Compact Noise Alert gauge centered on the walkway floor
    const barW = 140;
    const barH = 8;
    const barX = state.width * 0.5 - barW * 0.5;
    const barY = groundY - 62;
    ctx.fillStyle = "rgba(32, 24, 18, 0.72)";
    ctx.beginPath();
    ctx.roundRect(barX - 4, barY - 14, barW + 8, barH + 18, 5);
    ctx.fill();

    ctx.font = '700 9px Georgia, "Times New Roman", serif';
    ctx.textAlign = "center";
    ctx.fillStyle = alerted ? "#f08a6c" : "#e2c275";
    ctx.fillText(alerted ? "SENTRIES ALERTED!" : "NOISE LEVEL", state.width * 0.5, barY - 4);

    ctx.fillStyle = "rgba(255, 248, 232, 0.16)";
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = alerted ? "#b5543a" : "#c49a45";
    ctx.fillRect(barX, barY, barW * (state.alertLevel / 100), barH);

    // Draw each patrolling sentry
    for (const s of state.sentries) {
      const bob = Math.abs(Math.sin(s.phase)) * 2.5;
      ctx.save();
      ctx.translate(s.x, groundY - bob);
      ctx.scale(s.dir, 1);

      // Alerted lantern glow
      if (alerted) {
        const glow = ctx.createRadialGradient(0, -34, 4, 0, -34, 34);
        glow.addColorStop(0, "rgba(181, 84, 58, 0.42)");
        glow.addColorStop(1, "rgba(181, 84, 58, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -34, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shadow
      ctx.fillStyle = "rgba(20, 14, 10, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, bob + 1, 13, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Spear shaft & tip
      ctx.strokeStyle = "#4d321c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.lineTo(12, -52);
      ctx.stroke();
      ctx.fillStyle = "#b8c4ce";
      ctx.beginPath();
      ctx.moveTo(12, -62);
      ctx.lineTo(16, -50);
      ctx.lineTo(8, -50);
      ctx.closePath();
      ctx.fill();

      // Cloak & armored torso
      ctx.fillStyle = alerted ? "#8f3224" : "#3a4552";
      ctx.beginPath();
      ctx.roundRect(-9, -36, 18, 22, 4);
      ctx.fill();

      // Boots
      ctx.strokeStyle = "#2b211a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(-4 - Math.sin(s.phase) * 5, -2);
      ctx.moveTo(4, -14);
      ctx.lineTo(4 + Math.sin(s.phase) * 5, -2);
      ctx.stroke();

      // Head & steel morion helmet
      ctx.fillStyle = "#e6c39c";
      ctx.beginPath();
      ctx.arc(0, -44, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#6c7680";
      ctx.beginPath();
      ctx.arc(0, -47, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-11, -48, 22, 3);

      // Exclamation alert icon
      if (alerted) {
        ctx.scale(s.dir, 1);
        ctx.fillStyle = "#f08a6c";
        ctx.font = '800 18px Georgia, "Times New Roman", serif';
        ctx.textAlign = "center";
        ctx.fillText("!", 0, -64);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  function drawParticles() {
    if (state.particles.length === 0) return;
    ctx.save();
    for (const pt of state.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function render() {
    drawDomeArchitecture();
    drawScaffold();
    drawRipples();
    drawParts();
    drawParticles();
    drawSentries();
    drawPlayer();
    drawBrassCaliper();
    drawFeedback();

    if (state.mode === "playing") {
      ctx.save();
      const msg =
        state.guideMessage ||
        "Q / E or Scroll to match part width · A / D to move · W / Space to jump";
      ctx.font = '600 13px Georgia, "Times New Roman", serif';
      const mw = ctx.measureText(msg).width + 26;
      const mx = state.width * 0.5 - mw * 0.5;
      const my = state.height * 0.84 + 22;

      ctx.fillStyle = "rgba(44, 36, 29, 0.84)";
      ctx.strokeStyle = "rgba(226, 194, 117, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, 26, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f7eedb";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(msg, state.width * 0.5, my + 13.5);
      ctx.restore();
    }
  }

  function gameLoop(timestamp) {
    if (!state.lastFrameTime) {
      state.lastFrameTime = timestamp;
    }
    const dt = Math.min((timestamp - state.lastFrameTime) / 1000, 0.05);
    state.lastFrameTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  // ---------------------------------------------------------------------------
  // Initialize
  // ---------------------------------------------------------------------------
  function init() {
    buildPlasterPattern();
    resizeCanvas();
    bindEvents();
    updateHUD();
    requestAnimationFrame(gameLoop);
  }

  init();
})();
