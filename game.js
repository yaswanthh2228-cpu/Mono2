(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const config = {
    logicalWidth: 1280,
    logicalHeight: 720,
    gridSize: 40,
    backgroundColor: "#161922",
    gridColor: "rgba(255, 255, 255, 0.04)",
    accentColor: "#6c8cff",
    textColor: "#e6e9ef",
    mutedTextColor: "#8b93a7",
  };

  const state = {
    running: false,
    lastTime: 0,
    elapsedTime: 0,
    fps: 0,
    frameCount: 0,
    fpsTimer: 0,
    animationFrameId: null,
  };

  /**
   * Resize the canvas backing buffer to match its displayed size
   * while accounting for devicePixelRatio for sharp rendering.
   */
  function handleResize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));

    ctx.setTransform(
      canvas.width / config.logicalWidth,
      0,
      0,
      canvas.height / config.logicalHeight,
      0,
      0
    );
  }

  /**
   * Initialize game state, canvas sizing, and event listeners.
   */
  function init() {
    state.running = true;
    state.lastTime = 0;
    state.elapsedTime = 0;
    state.fps = 0;
    state.frameCount = 0;
    state.fpsTimer = 0;

    handleResize();
    window.addEventListener("resize", handleResize);

    if (state.animationFrameId !== null) {
      cancelAnimationFrame(state.animationFrameId);
    }

    state.animationFrameId = requestAnimationFrame(gameLoop);
  }

  /**
   * Update game state for the current frame.
   * @param {number} dt - Delta time in seconds (clamped).
   */
  function update(dt) {
    state.elapsedTime += dt;

    // Update FPS counter roughly once every 0.5 seconds.
    state.frameCount += 1;
    state.fpsTimer += dt;
    if (state.fpsTimer >= 0.5) {
      state.fps = Math.round(state.frameCount / state.fpsTimer);
      state.frameCount = 0;
      state.fpsTimer = 0;
    }
  }

  /**
   * Render a subtle background grid.
   */
  function drawGrid() {
    const { logicalWidth, logicalHeight, gridSize, gridColor } = config;

    ctx.save();
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = gridSize; x < logicalWidth; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, logicalHeight);
    }

    for (let y = gridSize; y < logicalHeight; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(logicalWidth, y);
    }

    ctx.stroke();
    ctx.restore();
  }

  /**
   * Render the current frame onto the canvas.
   */
  function render() {
    const { logicalWidth, logicalHeight } = config;

    // Clear background
    ctx.fillStyle = config.backgroundColor;
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    drawGrid();

    // Animated pulse indicator to verify the rendering loop is active
    const centerX = logicalWidth / 2;
    const centerY = logicalHeight / 2;
    const pulse = 1 + Math.sin(state.elapsedTime * 3) * 0.08;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = config.accentColor;
    ctx.beginPath();
    ctx.arc(0, -40, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Title & status text
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = config.textColor;
    ctx.font = "600 32px system-ui, -apple-system, sans-serif";
    ctx.fillText("Monolocard", centerX, centerY + 12);

    ctx.fillStyle = config.mutedTextColor;
    ctx.font = "400 16px system-ui, -apple-system, sans-serif";
    ctx.fillText("Phase 1: Game Foundation Ready", centerX, centerY + 46);

    // Lightweight FPS HUD
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "500 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`FPS: ${state.fps}`, 20, 20);
    ctx.restore();
  }

  /**
   * Main requestAnimationFrame loop.
   * @param {number} timestamp - High-resolution timestamp from rAF.
   */
  function gameLoop(timestamp) {
    if (!state.running) return;

    if (state.lastTime === 0) {
      state.lastTime = timestamp;
    }

    // Clamp delta time to avoid large jumps when switching tabs
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.1);
    state.lastTime = timestamp;

    update(dt);
    render();

    state.animationFrameId = requestAnimationFrame(gameLoop);
  }

  // Start the game once the DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
