(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const config = {
    logicalWidth: 1280,
    logicalHeight: 720,
    snowCount: 90,
  };

  const state = {
    running: false,
    lastTime: 0,
    elapsedTime: 0,
    fps: 0,
    frameCount: 0,
    fpsTimer: 0,
    animationFrameId: null,
    snowflakes: [],
    clouds: [],
    platforms: [],
    crevasses: [],
  };

  /**
   * Deterministic-ish seeded helper for natural mountain/glacier shapes.
   */
  function createPlatforms() {
    return [
      { x: 0, y: 540, w: 290, h: 200, snowDepth: 22 },
      { x: 375, y: 495, w: 250, h: 245, snowDepth: 20 },
      { x: 705, y: 530, w: 230, h: 210, snowDepth: 22 },
      { x: 1020, y: 470, w: 260, h: 270, snowDepth: 24 },
      // Elevated floating ice ledges
      { x: 215, y: 395, w: 145, h: 36, snowDepth: 12, floating: true },
      { x: 560, y: 365, w: 175, h: 38, snowDepth: 13, floating: true },
      { x: 890, y: 350, w: 155, h: 36, snowDepth: 12, floating: true },
    ];
  }

  function createCrevasses() {
    return [
      { x: 290, y: 540, w: 85, h: 180 },
      { x: 625, y: 495, w: 80, h: 225 },
      { x: 935, y: 530, w: 85, h: 190 },
    ];
  }

  function createSnowflakes() {
    const flakes = [];
    for (let i = 0; i < config.snowCount; i++) {
      flakes.push({
        x: Math.random() * config.logicalWidth,
        y: Math.random() * config.logicalHeight,
        r: 1.2 + Math.random() * 2.8,
        speedY: 22 + Math.random() * 48,
        speedX: -12 + Math.random() * 24,
        driftOffset: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.55,
      });
    }
    return flakes;
  }

  function createClouds() {
    return [
      { x: 140, y: 110, w: 220, h: 34, speed: 6, alpha: 0.32 },
      { x: 540, y: 80, w: 290, h: 42, speed: 4.5, alpha: 0.26 },
      { x: 980, y: 130, w: 240, h: 36, speed: 5.5, alpha: 0.28 },
    ];
  }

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
   * Initialize game state, environment geometry, and event listeners.
   */
  function init() {
    state.running = true;
    state.lastTime = 0;
    state.elapsedTime = 0;
    state.fps = 0;
    state.frameCount = 0;
    state.fpsTimer = 0;
    state.platforms = createPlatforms();
    state.crevasses = createCrevasses();
    state.snowflakes = createSnowflakes();
    state.clouds = createClouds();

    handleResize();
    window.addEventListener("resize", handleResize);

    if (state.animationFrameId !== null) {
      cancelAnimationFrame(state.animationFrameId);
    }

    state.animationFrameId = requestAnimationFrame(gameLoop);
  }

  /**
   * Update animated environment elements (clouds, snowfall, FPS).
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

    // Drift clouds gently across the sky
    for (const cloud of state.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - cloud.w > config.logicalWidth) {
        cloud.x = -cloud.w;
      }
    }

    // Update falling snow
    for (const flake of state.snowflakes) {
      const sway = Math.sin(state.elapsedTime * 1.4 + flake.driftOffset) * 14;
      flake.x += (flake.speedX + sway) * dt;
      flake.y += flake.speedY * dt;

      if (flake.y > config.logicalHeight + 8) {
        flake.y = -8;
        flake.x = Math.random() * config.logicalWidth;
      }
      if (flake.x < -10) flake.x = config.logicalWidth + 10;
      if (flake.x > config.logicalWidth + 10) flake.x = -10;
    }
  }

  function drawSky() {
    const { logicalWidth, logicalHeight } = config;
    const sky = ctx.createLinearGradient(0, 0, 0, logicalHeight * 0.72);
    sky.addColorStop(0, "#102542");
    sky.addColorStop(0.38, "#2c5d8f");
    sky.addColorStop(0.75, "#7fb2d9");
    sky.addColorStop(1, "#d9effa");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    // Cold alpine sun and halo
    const sunX = 960;
    const sunY = 145;
    const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 180);
    halo.addColorStop(0, "rgba(255, 252, 240, 0.95)");
    halo.addColorStop(0.2, "rgba(224, 242, 255, 0.5)");
    halo.addColorStop(0.55, "rgba(180, 220, 250, 0.16)");
    halo.addColorStop(1, "rgba(180, 220, 250, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 180, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fffdf5";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 24, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting clouds
    for (const c of state.clouds) {
      ctx.save();
      ctx.fillStyle = `rgba(235, 246, 255, ${c.alpha})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.w * 0.25, c.y + 6, c.w * 0.3, c.h * 0.38, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.w * 0.28, c.y + 8, c.w * 0.32, c.h * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMountainRange(peaks, baseColor, shadowColor, mistAlpha) {
    const { logicalWidth, logicalHeight } = config;

    // Main mountain silhouette
    ctx.beginPath();
    ctx.moveTo(0, logicalHeight);
    for (const p of peaks) {
      ctx.lineTo(p.x, p.y);
    }
    ctx.lineTo(logicalWidth, logicalHeight);
    ctx.closePath();
    ctx.fillStyle = baseColor;
    ctx.fill();

    // Shadowed left slopes for crisp alpine facets
    ctx.fillStyle = shadowColor;
    for (let i = 1; i < peaks.length - 1; i++) {
      const prev = peaks[i - 1];
      const curr = peaks[i];
      if (curr.y < prev.y && curr.y < peaks[i + 1].y) {
        const midX = curr.x + (peaks[i + 1].x - curr.x) * 0.22;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.lineTo(midX, curr.y + (peaks[i + 1].y - curr.y) * 0.65);
        ctx.lineTo(prev.x + (curr.x - prev.x) * 0.6, logicalHeight);
        ctx.lineTo(prev.x, logicalHeight);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Subtle atmospheric haze between mountain layers
    if (mistAlpha > 0) {
      const mist = ctx.createLinearGradient(0, 320, 0, 560);
      mist.addColorStop(0, "rgba(217, 239, 250, 0)");
      mist.addColorStop(1, `rgba(217, 239, 250, ${mistAlpha})`);
      ctx.fillStyle = mist;
      ctx.fillRect(0, 320, logicalWidth, 240);
    }
  }

  function drawMountains() {
    // Far jagged frozen peaks
    drawMountainRange(
      [
        { x: 0, y: 420 },
        { x: 110, y: 270 },
        { x: 225, y: 345 },
        { x: 360, y: 205 },
        { x: 495, y: 330 },
        { x: 640, y: 230 },
        { x: 775, y: 340 },
        { x: 920, y: 215 },
        { x: 1065, y: 315 },
        { x: 1190, y: 245 },
        { x: 1280, y: 355 },
      ],
      "#e7f4fc",
      "rgba(90, 138, 178, 0.35)",
      0.38
    );

    // Mid-distance glacier peaks
    drawMountainRange(
      [
        { x: 0, y: 465 },
        { x: 155, y: 330 },
        { x: 280, y: 410 },
        { x: 430, y: 295 },
        { x: 575, y: 415 },
        { x: 730, y: 310 },
        { x: 865, y: 420 },
        { x: 1020, y: 300 },
        { x: 1150, y: 390 },
        { x: 1280, y: 340 },
      ],
      "#c8e4f5",
      "rgba(55, 102, 145, 0.42)",
      0.32
    );
  }

  function drawGlacierWall() {
    const { logicalWidth } = config;
    const baseY = 470;

    // Towering glacial ice shelf in the background
    const grad = ctx.createLinearGradient(0, baseY - 60, 0, baseY + 120);
    grad.addColorStop(0, "#d8f2ff");
    grad.addColorStop(0.45, "#82c4e6");
    grad.addColorStop(1, "#356d96");

    ctx.beginPath();
    ctx.moveTo(0, baseY + 15);
    ctx.lineTo(130, baseY - 25);
    ctx.lineTo(290, baseY - 5);
    ctx.lineTo(440, baseY - 38);
    ctx.lineTo(610, baseY - 10);
    ctx.lineTo(790, baseY - 42);
    ctx.lineTo(960, baseY - 12);
    ctx.lineTo(1120, baseY - 36);
    ctx.lineTo(logicalWidth, baseY - 8);
    ctx.lineTo(logicalWidth, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Vertical glacier fracture highlights
    ctx.save();
    ctx.strokeStyle = "rgba(235, 250, 255, 0.28)";
    ctx.lineWidth = 2;
    const cracks = [95, 240, 395, 550, 710, 880, 1055, 1185];
    for (const x of cracks) {
      ctx.beginPath();
      ctx.moveTo(x, baseY - 18);
      ctx.lineTo(x + 12, baseY + 35);
      ctx.lineTo(x - 6, baseY + 95);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCrevasses() {
    for (const c of state.crevasses) {
      const grad = ctx.createLinearGradient(0, c.y, 0, config.logicalHeight);
      grad.addColorStop(0, "#0b223a");
      grad.addColorStop(0.5, "#061526");
      grad.addColorStop(1, "#02070e");
      ctx.fillStyle = grad;
      ctx.fillRect(c.x, c.y, c.w, c.h + 40);

      // Jagged inner ice walls along both sides of the crevasse
      ctx.fillStyle = "rgba(92, 165, 209, 0.22)";
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + 16, c.y + 42);
      ctx.lineTo(c.x + 7, c.y + 92);
      ctx.lineTo(c.x + 22, c.y + 150);
      ctx.lineTo(c.x, c.y + 185);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(c.x + c.w, c.y);
      ctx.lineTo(c.x + c.w - 18, c.y + 38);
      ctx.lineTo(c.x + c.w - 8, c.y + 88);
      ctx.lineTo(c.x + c.w - 20, c.y + 148);
      ctx.lineTo(c.x + c.w, c.y + 185);
      ctx.closePath();
      ctx.fill();

      // Rising cold mist inside the crevasse
      const mistOffset = Math.sin(state.elapsedTime * 1.2 + c.x * 0.01) * 8;
      const mist = ctx.createLinearGradient(0, c.y + 10, 0, c.y + 120);
      mist.addColorStop(0, "rgba(195, 232, 255, 0)");
      mist.addColorStop(0.5, "rgba(195, 232, 255, 0.14)");
      mist.addColorStop(1, "rgba(195, 232, 255, 0)");
      ctx.fillStyle = mist;
      ctx.fillRect(c.x, c.y + 10 + mistOffset, c.w, 110);
    }
  }

  function drawPlatform(p) {
    ctx.save();

    // Ice block body
    const iceGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
    iceGrad.addColorStop(0, "#6fb5dc");
    iceGrad.addColorStop(0.35, "#3b7ea8");
    iceGrad.addColorStop(1, "#12324f");

    ctx.fillStyle = iceGrad;
    if (p.floating) {
      // Tapered crystalline underside for floating ice ledges
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 8);
      ctx.lineTo(p.x + p.w, p.y + 8);
      ctx.lineTo(p.x + p.w - 14, p.y + p.h - 4);
      ctx.lineTo(p.x + p.w * 0.65, p.y + p.h + 12);
      ctx.lineTo(p.x + p.w * 0.32, p.y + p.h + 8);
      ctx.lineTo(p.x + 16, p.y + p.h - 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(p.x, p.y + 6, p.w, p.h);
    }

    // Subtle diagonal ice facet shimmer
    ctx.fillStyle = "rgba(215, 244, 255, 0.18)";
    ctx.beginPath();
    ctx.moveTo(p.x + p.w * 0.18, p.y + 10);
    ctx.lineTo(p.x + p.w * 0.38, p.y + 10);
    ctx.lineTo(p.x + p.w * 0.24, p.y + Math.min(p.h, 110));
    ctx.lineTo(p.x + p.w * 0.08, p.y + Math.min(p.h, 110));
    ctx.closePath();
    ctx.fill();

    // Thick snow cap with soft scalloped overhanging edge
    const snowGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.snowDepth);
    snowGrad.addColorStop(0, "#ffffff");
    snowGrad.addColorStop(0.65, "#e6f5ff");
    snowGrad.addColorStop(1, "#b9ddf2");

    ctx.fillStyle = snowGrad;
    ctx.beginPath();
    ctx.moveTo(p.x - 2, p.y + p.snowDepth * 0.5);
    ctx.quadraticCurveTo(p.x + 6, p.y - 3, p.x + 18, p.y);
    ctx.lineTo(p.x + p.w - 18, p.y);
    ctx.quadraticCurveTo(p.x + p.w - 6, p.y - 3, p.x + p.w + 2, p.y + p.snowDepth * 0.5);
    ctx.quadraticCurveTo(
      p.x + p.w * 0.78,
      p.y + p.snowDepth + 5,
      p.x + p.w * 0.6,
      p.y + p.snowDepth - 2
    );
    ctx.quadraticCurveTo(
      p.x + p.w * 0.42,
      p.y + p.snowDepth + 6,
      p.x + p.w * 0.24,
      p.y + p.snowDepth - 2
    );
    ctx.quadraticCurveTo(
      p.x + p.w * 0.1,
      p.y + p.snowDepth + 4,
      p.x - 2,
      p.y + p.snowDepth * 0.5
    );
    ctx.closePath();
    ctx.fill();

    // Crisp rim highlight along the top snow edge
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + 10, p.y + 1);
    ctx.lineTo(p.x + p.w - 10, p.y + 1);
    ctx.stroke();

    ctx.restore();
  }

  function drawSnowfall() {
    ctx.save();
    for (const flake of state.snowflakes) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flake.alpha})`;
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud() {
    ctx.save();
    ctx.fillStyle = "rgba(10, 26, 46, 0.45)";
    ctx.beginPath();
    ctx.roundRect(16, 16, 280, 56, 8);
    ctx.fill();

    ctx.fillStyle = "#f2f8ff";
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Monolocard — Alpine Icefield", 28, 25);

    ctx.fillStyle = "#c7e2f7";
    ctx.font = "500 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Phase 2  |  FPS: ${state.fps}`, 28, 48);
    ctx.restore();
  }

  /**
   * Render the current frame onto the canvas.
   */
  function render() {
    drawSky();
    drawMountains();
    drawGlacierWall();
    drawCrevasses();

    for (const platform of state.platforms) {
      drawPlatform(platform);
    }

    drawSnowfall();
    drawHud();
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
