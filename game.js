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
  const startBtn = document.getElementById("start-btn");
  const resetBtn = document.getElementById("reset-btn");
  const scoreEl = document.getElementById("score-value");
  const precisionEl = document.getElementById("precision-value");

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
    pointer: {
      x: 0,
      y: 0,
      active: false,
      down: false,
    },
    caliper: {
      pivotX: 0,
      pivotY: 0,
      span: 140,
      targetSpan: 140,
    },
  };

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
    state.caliper.pivotX = state.width * 0.5;
    state.caliper.pivotY = state.height * 0.34;
    if (!state.pointer.active) {
      state.pointer.x = state.width * 0.5;
      state.pointer.y = state.height * 0.62;
    }
  }

  // ---------------------------------------------------------------------------
  // HUD & Lifecycle Controls
  // ---------------------------------------------------------------------------
  function updateHUD() {
    scoreEl.textContent = String(state.score);
    precisionEl.textContent =
      state.precision === null ? "--%" : `${state.precision}%`;
  }

  function startGame() {
    state.mode = "playing";
    state.score = 0;
    state.precision = null;
    overlay.classList.add("hidden");
    updateHUD();
  }

  function resetGame() {
    state.score = 0;
    state.precision = null;
    state.pointer.active = false;
    state.caliper.span = 140;
    state.caliper.targetSpan = 140;
    state.mode = "menu";
    overlay.classList.remove("hidden");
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
    resetBtn.addEventListener("click", resetGame);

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
    });

    window.addEventListener("pointerup", () => {
      state.pointer.down = false;
    });

    canvas.addEventListener("pointerleave", () => {
      state.pointer.active = false;
    });

    window.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && state.mode === "menu") {
        startGame();
      } else if (event.key.toLowerCase() === "r") {
        resetGame();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Update & Render Loop
  // ---------------------------------------------------------------------------
  function update(dt) {
    state.time += dt;

    const minDim = Math.min(state.width, state.height);
    const maxSpan = Math.max(80, minDim * 0.62);

    if (state.pointer.active) {
      const dist = Math.abs(state.pointer.x - state.caliper.pivotX) * 2;
      state.caliper.targetSpan = Math.max(36, Math.min(maxSpan, dist));
    } else {
      const idleWave = (Math.sin(state.time * 1.1) + 1) * 0.5;
      state.caliper.targetSpan = minDim * (0.2 + idleWave * 0.16);
    }

    // Smoothly ease caliper span toward target
    const easing = 1 - Math.exp(-10 * dt);
    state.caliper.span += (state.caliper.targetSpan - state.caliper.span) * easing;
  }

  function drawPlasterBackground() {
    const { width, height } = state;

    // Warm fresco plaster gradient
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      Math.min(width, height) * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    bg.addColorStop(0, "#f5eee0");
    bg.addColorStop(0.65, "#e6d8be");
    bg.addColorStop(1, "#d1bf9e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle Renaissance drafting grid
    const gridSize = 40;
    ctx.save();
    ctx.strokeStyle = "rgba(110, 95, 80, 0.12)";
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

    // Inner fresco border frame
    const pad = 16;
    ctx.strokeStyle = "rgba(181, 84, 58, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, Math.max(0, width - pad * 2), Math.max(0, height - pad * 2));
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

    // Live span readout
    ctx.fillStyle = "#2d4e6b";
    ctx.font = '600 13px Georgia, "Times New Roman", serif';
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(span)} px`, pivotX, tipY + 24);

    ctx.restore();
  }

  function render() {
    drawPlasterBackground();
    drawBrassCaliper();

    if (state.mode === "playing") {
      ctx.save();
      ctx.fillStyle = "rgba(44, 36, 29, 0.72)";
      ctx.font = 'italic 14px Georgia, "Times New Roman", serif';
      ctx.textAlign = "center";
      ctx.fillText(
        "Canvas initialized — move pointer to adjust caliper span",
        state.width * 0.5,
        state.height - 28
      );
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
    resizeCanvas();
    bindEvents();
    updateHUD();
    requestAnimationFrame(gameLoop);
  }

  init();
})();
