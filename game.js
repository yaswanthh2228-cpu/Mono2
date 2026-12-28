(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const config = {
    logicalWidth: 1280,
    logicalHeight: 720,
    snowCount: 90,
    // Physics constants
    gravity: 1380,
    maxFallSpeed: 820,
    playerSpeed: 300,
    groundAccel: 2100,
    airAccel: 1350,
    groundFriction: 1150,
    airDrag: 220,
    jumpVelocity: -575,
    jumpCutMultiplier: 0.52,
    coyoteTime: 0.12,
    jumpBufferTime: 0.12,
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
    keys: {
      left: false,
      right: false,
      jump: false,
    },
    camera: {
      x: 0,
      y: 0,
      width: 1280,
      height: 720,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    },
    player: null,
    gameStatus: "playing", // "playing" | "failed"
    failReason: "",
    interactPulse: 0,
    statusMessage: "",
    statusTimer: 0,
    monochord: null,
    draggingStringIndex: -1,
    audioCtx: null,
    polarityBlocks: [],
    bridgeActivated: false,
    bridgeGlow: 0,
    bridges: [],
    resources: null,
    switches: [],
  };

  function createSwitches() {
    return [
      {
        id: "resonance",
        label: "Resonance Switch",
        x: 525,
        y: 495,
        activated: false,
        color: "#6ce5ff",
      },
      {
        id: "beacon",
        label: "Summit Beacon",
        x: 1135,
        y: 470,
        activated: false,
        color: "#ffd166",
      },
    ];
  }

  function createResources() {
    return {
      energy: 100,
      maxEnergy: 100,
      bridgeMoves: 6,
      maxBridgeMoves: 6,
      interactions: 10,
      maxInteractions: 10,
    };
  }

  function createBridges() {
    return [
      {
        id: "polarity",
        x: 290,
        targetY: 536,
        startY: 625,
        w: 85,
        h: 16,
        progress: 0,
        active: false,
        stability: 0,
        locked: false,
        shake: 0,
        colorA: "#ff9d6e",
        colorB: "#6ce5ff",
        hint: "+ / −",
      },
      {
        id: "monochord",
        x: 625,
        targetY: 515,
        startY: 620,
        w: 80,
        h: 16,
        progress: 0,
        active: false,
        stability: 0,
        locked: false,
        shake: 0,
        colorA: "#7fe3ff",
        colorB: "#a7f0d2",
        hint: "1:2 + 1:3",
      },
      {
        id: "harmonic",
        x: 935,
        targetY: 500,
        startY: 620,
        w: 85,
        h: 16,
        progress: 0,
        active: false,
        stability: 0,
        locked: false,
        shake: 0,
        colorA: "#ffd98a",
        colorB: "#7fe3ff",
        hint: "ALL",
      },
    ];
  }

  function createPolarityBlocks() {
    return [
      {
        id: "pos",
        polarity: "+",
        x: 195,
        y: 500,
        w: 38,
        h: 38,
        vx: 0,
        vy: 0,
      },
      {
        id: "neg",
        polarity: "-",
        x: 410,
        y: 457,
        w: 38,
        h: 38,
        vx: 0,
        vy: 0,
      },
    ];
  }

  function createMonochord() {
    const x = 355;
    const w = 570;
    return {
      x,
      y: 44,
      w,
      h: 176,
      baseFreq: 220,
      solved: false,
      strings: [
        {
          label: "String I",
          targetRatio: [1, 2],
          targetPos: 1 / 3, // 1 part left, 2 parts right
          bridgePos: 0.56,
          locked: false,
          vibration: 0.25,
          phase: 0,
          color: "#7fe3ff",
        },
        {
          label: "String II",
          targetRatio: [1, 3],
          targetPos: 1 / 4, // 1 part left, 3 parts right
          bridgePos: 0.62,
          locked: false,
          vibration: 0.2,
          phase: 1.4,
          color: "#a7f0d2",
        },
        {
          label: "String III",
          targetRatio: [2, 3],
          targetPos: 2 / 5, // 2 parts left, 3 parts right
          bridgePos: 0.26,
          locked: false,
          vibration: 0.2,
          phase: 2.7,
          color: "#ffd98a",
        },
      ],
    };
  }

  function playHarmonicTone(freq, isCorrect) {
    try {
      if (!state.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        state.audioCtx = new AudioCtx();
      }
      const ctxAudio = state.audioCtx;
      if (ctxAudio.state === "suspended") {
        ctxAudio.resume();
      }

      const now = ctxAudio.currentTime;
      const osc = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      osc.type = isCorrect ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

      osc.connect(gain);
      gain.connect(ctxAudio.destination);
      osc.start(now);
      osc.stop(now + 0.88);
    } catch (_) {
      // Audio playback is optional if blocked by browser policy
    }
  }

  function createPlayer() {
    return {
      x: 110,
      y: 470,
      w: 32,
      h: 54,
      vx: 0,
      vy: 0,
      facing: 1, // 1 = right, -1 = left
      onGround: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      animState: "idle", // "idle" | "walking" | "jumping" | "falling"
      animTime: 0,
      blinkTimer: 2.5,
      isBlinking: false,
    };
  }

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
   * and configure the fixed single-screen camera to preserve aspect ratio
   * with full visibility of the entire puzzle screen.
   */
  function handleResize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));

    const scaleX = canvas.width / config.logicalWidth;
    const scaleY = canvas.height / config.logicalHeight;
    const scale = Math.min(scaleX, scaleY);

    state.camera.x = 0;
    state.camera.y = 0;
    state.camera.width = config.logicalWidth;
    state.camera.height = config.logicalHeight;
    state.camera.scale = scale;
    state.camera.offsetX = (canvas.width - config.logicalWidth * scale) * 0.5;
    state.camera.offsetY = (canvas.height - config.logicalHeight * scale) * 0.5;
  }

  function applyCameraTransform() {
    const cam = state.camera;
    ctx.setTransform(
      cam.scale,
      0,
      0,
      cam.scale,
      cam.offsetX - cam.x * cam.scale,
      cam.offsetY - cam.y * cam.scale
    );
  }

  function triggerFailure(reason) {
    if (state.gameStatus === "failed") return;
    state.gameStatus = "failed";
    state.failReason = reason;
    state.keys.left = false;
    state.keys.right = false;
    state.keys.jump = false;
    state.statusMessage = "";
    state.statusTimer = 0;
  }

  function triggerInteract() {
    if (state.gameStatus !== "playing") return;
    if (state.resources && state.resources.interactions <= 0) {
      state.statusMessage = "No interactions left! Press R to Restart";
      state.statusTimer = 2.0;
      return;
    }
    if (state.resources) {
      state.resources.interactions -= 1;
    }
    state.interactPulse = 1;

    // Check nearby interactive switches first
    const p = state.player;
    if (p && state.switches) {
      const px = p.x + p.w * 0.5;
      const py = p.y + p.h * 0.5;
      for (const sw of state.switches) {
        if (!sw.activated && Math.hypot(px - sw.x, py - (sw.y - 20)) < 68) {
          sw.activated = true;
          playHarmonicTone(sw.id === "beacon" ? 523.25 : 440, true);
          if (sw.id === "resonance" && state.resources) {
            state.resources.energy = Math.min(
              state.resources.maxEnergy,
              state.resources.energy + 35
            );
            state.resources.bridgeMoves = Math.min(
              state.resources.maxBridgeMoves,
              state.resources.bridgeMoves + 2
            );
            state.statusMessage = "Resonance Switch ON! +35 Energy, +2 Moves";
          } else {
            state.statusMessage = "Summit Beacon activated!";
          }
          state.statusTimer = 2.6;
          return;
        }
      }
    }

    // Pluck the nearest unlocked string (or all strings) and evaluate ratio
    const m = state.monochord;
    if (m && !m.solved) {
      let checked = false;
      for (const s of m.strings) {
        if (!s.locked) {
          s.vibration = 1;
          const diff = Math.abs(s.bridgePos - s.targetPos);
          const ratioFreq = m.baseFreq / Math.max(0.12, s.bridgePos);
          if (diff <= 0.032) {
            s.bridgePos = s.targetPos;
            s.locked = true;
            playHarmonicTone(ratioFreq, true);
            state.statusMessage = `${s.label} (${s.targetRatio[0]}:${s.targetRatio[1]}) locked!`;
          } else {
            playHarmonicTone(ratioFreq, false);
            state.statusMessage = `Drag bridge to ${s.targetRatio[0]}:${s.targetRatio[1]} then press E`;
          }
          state.statusTimer = 2.0;
          checked = true;
          break;
        }
      }
      if (checked && m.strings.every((s) => s.locked)) {
        m.solved = true;
        state.statusMessage = "Monochord Harmonized!";
        state.statusTimer = 4.0;
      }
      return;
    }

    state.statusMessage = "Interact pressed (E)";
    state.statusTimer = 1.5;
  }

  function restartGame() {
    state.player = createPlayer();
    state.monochord = createMonochord();
    state.polarityBlocks = createPolarityBlocks();
    state.bridgeActivated = false;
    state.bridgeGlow = 0;
    state.bridges = createBridges();
    state.resources = createResources();
    state.switches = createSwitches();
    state.polarityBlocks = createPolarityBlocks();
    state.bridgeActivated = false;
    state.bridgeGlow = 0;
    state.bridges = createBridges();
    state.resources = createResources();
    state.switches = createSwitches();
    state.draggingStringIndex = -1;
    state.gameStatus = "playing";
    state.failReason = "";
    state.keys.left = false;
    state.keys.right = false;
    state.keys.jump = false;
    state.interactPulse = 0;
    state.statusMessage = "Game restarted (R)";
    state.statusTimer = 1.5;
  }

  function handleKeyDown(e) {
    if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = true;
    if (e.code === "KeyW" || e.code === "Space") {
      e.preventDefault();
      if (!e.repeat && state.player) {
        state.player.jumpBufferTimer = config.jumpBufferTime;
      }
      state.keys.jump = true;
    }
    if (e.code === "KeyE" && !e.repeat) {
      triggerInteract();
    }
    if (e.code === "KeyR" && !e.repeat) {
      restartGame();
    }
  }

  function handleKeyUp(e) {
    if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = false;
    if (e.code === "KeyW" || e.code === "Space") {
      state.keys.jump = false;
      // Variable jump height: cut upward velocity if jump is released early
      if (state.player && state.player.vy < -180) {
        state.player.vy *= config.jumpCutMultiplier;
      }
    }
  }

  function getCanvasLogicalPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const rawX = (e.clientX - rect.left) * dpr;
    const rawY = (e.clientY - rect.top) * dpr;
    const cam = state.camera;
    return {
      x: (rawX - cam.offsetX) / cam.scale + cam.x,
      y: (rawY - cam.offsetY) / cam.scale + cam.y,
    };
  }

  function getStringGeometry(index) {
    const m = state.monochord;
    const padX = 115;
    const lineX = m.x + padX;
    const lineW = m.w - padX - 88;
    const lineY = m.y + 62 + index * 42;
    return { lineX, lineW, lineY };
  }

  function handlePointerDown(e) {
    if (state.gameStatus !== "playing" || !state.monochord) return;
    const pt = getCanvasLogicalPoint(e);
    const strings = state.monochord.strings;

    for (let i = 0; i < strings.length; i++) {
      const s = strings[i];
      if (s.locked) continue;
      const g = getStringGeometry(i);
      const bridgeX = g.lineX + s.bridgePos * g.lineW;
      if (Math.abs(pt.y - g.lineY) <= 18 && pt.x >= g.lineX - 12 && pt.x <= g.lineX + g.lineW + 12) {
        state.draggingStringIndex = i;
        s.bridgePos = Math.max(0.1, Math.min(0.9, (pt.x - g.lineX) / g.lineW));
        s.vibration = 0.85;
        canvas.setPointerCapture?.(e.pointerId);
        // Quick snap if clicked near bridge
        if (Math.abs(pt.x - bridgeX) < 16) {
          playHarmonicTone(state.monochord.baseFreq / Math.max(0.12, s.bridgePos), false);
        }
        return;
      }
    }
  }

  function handlePointerMove(e) {
    if (state.draggingStringIndex === -1 || !state.monochord) return;
    const pt = getCanvasLogicalPoint(e);
    const i = state.draggingStringIndex;
    const s = state.monochord.strings[i];
    const g = getStringGeometry(i);
    s.bridgePos = Math.max(0.1, Math.min(0.9, (pt.x - g.lineX) / g.lineW));
    s.vibration = Math.max(s.vibration, 0.45);
  }

  function handlePointerUp() {
    if (state.draggingStringIndex === -1 || !state.monochord) return;
    const i = state.draggingStringIndex;
    const s = state.monochord.strings[i];
    state.draggingStringIndex = -1;

    if (state.resources && state.resources.bridgeMoves <= 0) {
      state.statusMessage = "No bridge adjustments left! Press R to Restart";
      state.statusTimer = 2.2;
      return;
    }
    if (state.resources) {
      state.resources.bridgeMoves -= 1;
    }

    const diff = Math.abs(s.bridgePos - s.targetPos);
    const freq = state.monochord.baseFreq / Math.max(0.12, s.bridgePos);
    if (diff <= 0.032) {
      s.bridgePos = s.targetPos;
      s.locked = true;
      s.vibration = 1;
      playHarmonicTone(freq, true);
      state.statusMessage = `${s.label} (${s.targetRatio[0]}:${s.targetRatio[1]}) locked!`;
      state.statusTimer = 2.0;

      if (state.monochord.strings.every((st) => st.locked)) {
        state.monochord.solved = true;
        state.statusMessage = "Monochord Harmonized!";
        state.statusTimer = 4.0;
      }
    } else {
      playHarmonicTone(freq, false);
    }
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
    state.gameStatus = "playing";
    state.failReason = "";
    state.draggingStringIndex = -1;
    state.platforms = createPlatforms();
    state.crevasses = createCrevasses();
    state.snowflakes = createSnowflakes();
    state.clouds = createClouds();
    state.player = createPlayer();
    state.monochord = createMonochord();
    state.polarityBlocks = createPolarityBlocks();
    state.bridgeActivated = false;
    state.bridgeGlow = 0;
    state.bridges = createBridges();
    state.resources = createResources();
    state.switches = createSwitches();

    handleResize();
    window.addEventListener("resize", handleResize);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    if (state.animationFrameId !== null) {
      cancelAnimationFrame(state.animationFrameId);
    }

    state.animationFrameId = requestAnimationFrame(gameLoop);
  }

  function getActivePlatforms() {
    const active = [...state.platforms];
    if (state.bridges) {
      for (const br of state.bridges) {
        if (br.progress > 0.72) {
          const curY = br.startY + (br.targetY - br.startY) * br.progress;
          active.push({ x: br.x, y: curY, w: br.w, h: br.h, bridge: true });
        }
      }
    }
    return active;
  }

  function resolveHorizontalCollisions(p) {
    for (const plat of getActivePlatforms()) {
      const overlapX = p.x < plat.x + plat.w && p.x + p.w > plat.x;
      const overlapY = p.y + 4 < plat.y + plat.h && p.y + p.h - 4 > plat.y;
      if (overlapX && overlapY) {
        if (p.vx > 0) {
          p.x = plat.x - p.w;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
        }
      }
    }
  }

  function resolveVerticalCollisions(p) {
    p.onGround = false;
    for (const plat of getActivePlatforms()) {
      const overlapX = p.x + 4 < plat.x + plat.w && p.x + p.w - 4 > plat.x;
      const overlapY = p.y < plat.y + plat.h && p.y + p.h > plat.y;
      if (overlapX && overlapY) {
        if (p.vy >= 0) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }
  }

  function checkCrevasseHazard(p) {
    const footY = p.y + p.h;
    const centerX = p.x + p.w * 0.5;

    for (const c of state.crevasses) {
      if (centerX > c.x + 6 && centerX < c.x + c.w - 6 && footY > c.y + 52) {
        triggerFailure("Fell into a deep crevasse!");
        return true;
      }
    }

    if (p.y > config.logicalHeight + 40) {
      triggerFailure("Fell into the abyss!");
      return true;
    }

    return false;
  }

  function updatePolarityBlocks(dt) {
    const blocks = state.polarityBlocks;
    if (!blocks || blocks.length < 2) return;

    const p = state.player;

    for (const b of blocks) {
      // Allow player to push blocks horizontally
      if (p && state.gameStatus === "playing") {
        const overlapY = p.y + p.h > b.y + 4 && p.y < b.y + b.h - 4;
        const overlapX = p.x + p.w > b.x && p.x < b.x + b.w;
        if (overlapX && overlapY) {
          if (p.x + p.w * 0.5 < b.x + b.w * 0.5 && p.vx >= 0) {
            b.x = p.x + p.w;
            b.vx = Math.max(b.vx, p.vx * 0.72);
            if (state.resources) state.resources.energy = Math.max(0, state.resources.energy - 10 * dt);
          } else if (p.x + p.w * 0.5 >= b.x + b.w * 0.5 && p.vx <= 0) {
            b.x = p.x - b.w;
            b.vx = Math.min(b.vx, p.vx * 0.72);
            if (state.resources) state.resources.energy = Math.max(0, state.resources.energy - 10 * dt);
          }
        }
      }

      // Apply friction & gravity
      b.vx *= Math.max(0, 1 - 9 * dt);
      b.vy = Math.min(config.maxFallSpeed, b.vy + config.gravity * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Clamp to screen bounds
      if (b.x < 8) {
        b.x = 8;
        b.vx = 0;
      } else if (b.x + b.w > config.logicalWidth - 8) {
        b.x = config.logicalWidth - 8 - b.w;
        b.vx = 0;
      }

      // Platform top landing
      for (const plat of state.platforms) {
        const overlapX = b.x + 2 < plat.x + plat.w && b.x + b.w - 2 > plat.x;
        const overlapY = b.y < plat.y + plat.h && b.y + b.h > plat.y;
        if (overlapX && overlapY && b.vy >= 0) {
          b.y = plat.y - b.h;
          b.vy = 0;
        }
      }
    }

    // Check opposite polarity pairing (+ and -)
    const pos = blocks[0];
    const neg = blocks[1];
    const dx = (neg.x + neg.w * 0.5) - (pos.x + pos.w * 0.5);
    const dy = (neg.y + neg.h * 0.5) - (pos.y + pos.h * 0.5);
    const dist = Math.hypot(dx, dy);

    if (dist < 175 && !state.bridgeActivated) {
      state.bridgeActivated = true;
      state.statusMessage = "Opposite polarities paired! Bridge activated!";
      state.statusTimer = 3.0;
      playHarmonicTone(330, true);
    }

    const targetGlow = state.bridgeActivated ? 1 : 0;
    state.bridgeGlow += (targetGlow - state.bridgeGlow) * Math.min(1, 5 * dt);
  }

  function stringAlignmentScore(s) {
    if (!s) return 0;
    if (s.locked) return 1;
    const err = Math.abs(s.bridgePos - s.targetPos);
    return Math.max(0, Math.min(1, 1 - err / 0.35));
  }

  function updateBridges(dt) {
    if (!state.bridges || state.bridges.length < 3) return;
    const m = state.monochord;
    const s0 = m ? m.strings[0] : null;
    const s1 = m ? m.strings[1] : null;
    const s2 = m ? m.strings[2] : null;

    const s0Score = stringAlignmentScore(s0);
    const s1Score = stringAlignmentScore(s1);
    const s2Score = stringAlignmentScore(s2);

    // Bridge 0: Polarity bridge stability
    let polarityScore = 0;
    if (state.bridgeActivated) {
      polarityScore = 1;
    } else if (state.polarityBlocks && state.polarityBlocks.length >= 2) {
      const a = state.polarityBlocks[0];
      const b = state.polarityBlocks[1];
      const dist = Math.hypot(
        (b.x + b.w * 0.5) - (a.x + a.w * 0.5),
        (b.y + b.h * 0.5) - (a.y + a.h * 0.5)
      );
      polarityScore = Math.max(0, Math.min(0.85, 1 - (dist - 175) / 220));
    }

    const b0 = state.bridges[0];
    b0.stability = polarityScore;
    b0.locked = state.bridgeActivated;
    b0.active = b0.locked || b0.stability > 0.35;

    // Bridge 1: Monochord bridge (String I & II)
    const b1 = state.bridges[1];
    b1.stability = (s0Score + s1Score) * 0.5;
    b1.locked = Boolean(s0 && s0.locked && s1 && s1.locked);
    b1.active = b1.locked || b1.stability > 0.45;

    // Bridge 2: Harmonic bridge (all strings + polarity)
    const b2 = state.bridges[2];
    b2.stability = (s0Score + s1Score + s2Score + polarityScore) * 0.25;
    b2.locked = Boolean(m && m.solved && state.bridgeActivated);
    b2.active = b2.locked || b2.stability > 0.55;

    for (const br of state.bridges) {
      const targetProgress = br.locked ? 1 : br.active ? br.stability * 0.85 : 0;
      br.progress += (targetProgress - br.progress) * Math.min(1, 3.8 * dt);
      if (Math.abs(targetProgress - br.progress) < 0.005) {
        br.progress = targetProgress;
      }

      // Unstable bridges jitter slightly until locked into position
      if (br.active && !br.locked) {
        br.shake = Math.sin(state.elapsedTime * 34 + br.x) * (1 - br.stability) * 4.5;
      } else {
        br.shake = 0;
      }
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    if (!p || state.gameStatus !== "playing") return;

    // Horizontal input
    let moveDir = 0;
    if (state.keys.left) moveDir -= 1;
    if (state.keys.right) moveDir += 1;

    // Acceleration & friction / air drag
    if (moveDir !== 0) {
      const accel = p.onGround ? config.groundAccel : config.airAccel;
      p.vx += moveDir * accel * dt;
      if (Math.abs(p.vx) > config.playerSpeed) {
        p.vx = Math.sign(p.vx) * config.playerSpeed;
      }
      p.facing = moveDir;
    } else {
      const decel = p.onGround ? config.groundFriction : config.airDrag;
      if (Math.abs(p.vx) <= decel * dt) {
        p.vx = 0;
      } else {
        p.vx -= Math.sign(p.vx) * decel * dt;
      }
    }

    // Coyote time & jump buffer timers
    if (p.onGround) {
      p.coyoteTimer = config.coyoteTime;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // Execute jump if buffered, within coyote time, and enough energy
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      if (state.resources && state.resources.energy < 6) {
        state.statusMessage = "Low energy! Rest to recover.";
        state.statusTimer = 1.2;
        p.jumpBufferTimer = 0;
      } else {
        if (state.resources) {
          state.resources.energy = Math.max(0, state.resources.energy - 6);
        }
        p.vy = config.jumpVelocity;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
      }
    }

    // Regenerate energy slowly when resting on a platform
    if (p.onGround && state.resources && Math.abs(p.vx) < 30) {
      state.resources.energy = Math.min(
        state.resources.maxEnergy,
        state.resources.energy + 6 * dt
      );
    }

    // Gravity with terminal velocity clamp
    p.vy = Math.min(config.maxFallSpeed, p.vy + config.gravity * dt);

    // Axis-separated movement & AABB collision resolution
    p.x += p.vx * dt;
    if (p.x < 8) {
      p.x = 8;
      p.vx = 0;
    } else if (p.x + p.w > config.logicalWidth - 8) {
      p.x = config.logicalWidth - 8 - p.w;
      p.vx = 0;
    }
    resolveHorizontalCollisions(p);

    p.y += p.vy * dt;
    resolveVerticalCollisions(p);

    // Check dangerous crevasse hazard
    if (checkCrevasseHazard(p)) {
      return;
    }

    // Determine animation state
    if (!p.onGround) {
      p.animState = p.vy < 0 ? "jumping" : "falling";
    } else if (Math.abs(p.vx) > 20) {
      p.animState = "walking";
    } else {
      p.animState = "idle";
    }

    p.animTime += dt;

    // Blink logic
    p.blinkTimer -= dt;
    if (p.blinkTimer <= 0) {
      p.isBlinking = !p.isBlinking;
      p.blinkTimer = p.isBlinking ? 0.12 : 2.2 + Math.random() * 2.2;
    }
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

    // Update interaction pulse & status message timers
    if (state.interactPulse > 0) {
      state.interactPulse = Math.max(0, state.interactPulse - dt * 2.2);
    }
    if (state.statusTimer > 0) {
      state.statusTimer = Math.max(0, state.statusTimer - dt);
      if (state.statusTimer === 0) state.statusMessage = "";
    }

    // Update monochord string vibrations
    if (state.monochord) {
      for (const s of state.monochord.strings) {
        s.phase += dt * (18 + (1 - s.bridgePos) * 26);
        const minVib = s.locked ? 0.35 : 0.08;
        s.vibration = Math.max(minVib, s.vibration - dt * 0.9);
      }
    }

    updatePolarityBlocks(dt);
    updateBridges(dt);
    updatePlayer(dt);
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

  function drawPlayer() {
    const p = state.player;
    if (!p) return;

    const t = p.animTime;
    const centerX = p.x + p.w * 0.5;
    const footY = p.y + p.h;

    // Pose parameters driven by animation state
    let bobY = 0;
    let bodyLean = 0;
    let leftLegAngle = 0;
    let rightLegAngle = 0;
    let leftArmAngle = 0;
    let rightArmAngle = 0;
    let scarfWaveY = 0;
    let scarfLift = 0;

    if (p.animState === "idle") {
      bobY = Math.sin(t * 3.2) * 1.6;
      scarfWaveY = Math.sin(t * 4.5) * 3;
      leftArmAngle = 0.08 + Math.sin(t * 3.2) * 0.04;
      rightArmAngle = -0.08 - Math.sin(t * 3.2) * 0.04;
    } else if (p.animState === "walking") {
      const cycle = t * 11;
      bobY = -Math.abs(Math.sin(cycle)) * 3.5;
      bodyLean = 0.1;
      leftLegAngle = Math.sin(cycle) * 0.65;
      rightLegAngle = -Math.sin(cycle) * 0.65;
      leftArmAngle = -Math.sin(cycle) * 0.55;
      rightArmAngle = Math.sin(cycle) * 0.55;
      scarfWaveY = Math.sin(t * 14) * 4;
      scarfLift = -2;
    } else if (p.animState === "jumping") {
      bobY = -2;
      bodyLean = 0.12;
      leftLegAngle = -0.5;
      rightLegAngle = 0.55;
      leftArmAngle = -1.25;
      rightArmAngle = -0.9;
      scarfWaveY = Math.sin(t * 16) * 3;
      scarfLift = 8;
    } else {
      // falling
      bodyLean = -0.08;
      leftLegAngle = 0.38;
      rightLegAngle = -0.25;
      leftArmAngle = -1.6;
      rightArmAngle = 1.1;
      scarfWaveY = Math.sin(t * 18) * 5;
      scarfLift = -10;
    }

    ctx.save();
    ctx.translate(centerX, footY);

    // Grounded contact shadow when near or on a platform
    if (p.onGround) {
      ctx.fillStyle = "rgba(18, 50, 79, 0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 1, 15, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Visual pulse ring when pressing E to interact
    if (state.interactPulse > 0) {
      const progress = 1 - state.interactPulse;
      ctx.save();
      ctx.strokeStyle = `rgba(120, 220, 255, ${state.interactPulse * 0.9})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -28, 22 + progress * 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Flip horizontally based on facing direction
    ctx.scale(p.facing, 1);
    ctx.translate(0, bobY);

    // Back leg
    ctx.save();
    ctx.translate(-4, -18);
    ctx.rotate(rightLegAngle);
    ctx.fillStyle = "#1e3a5f";
    ctx.beginPath();
    ctx.roundRect(-4.5, 0, 9, 14, 4);
    ctx.fill();
    ctx.fillStyle = "#3d2b1f";
    ctx.beginPath();
    ctx.roundRect(-5, 11, 12, 6, 3);
    ctx.fill();
    ctx.restore();

    // Front leg
    ctx.save();
    ctx.translate(4, -18);
    ctx.rotate(leftLegAngle);
    ctx.fillStyle = "#2b4d78";
    ctx.beginPath();
    ctx.roundRect(-4.5, 0, 9, 14, 4);
    ctx.fill();
    ctx.fillStyle = "#4d3627";
    ctx.beginPath();
    ctx.roundRect(-5, 11, 12, 6, 3);
    ctx.fill();
    ctx.restore();

    // Torso group
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(bodyLean);

    // Flowing scarf (behind torso/neck)
    ctx.fillStyle = "#e2583e";
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.quadraticCurveTo(-18, -17 + scarfLift * 0.4 + scarfWaveY * 0.5, -28, -13 + scarfLift + scarfWaveY);
    ctx.lineTo(-26, -7 + scarfLift + scarfWaveY);
    ctx.quadraticCurveTo(-15, -11 + scarfLift * 0.4, -3, -12);
    ctx.closePath();
    ctx.fill();

    // Back arm
    ctx.save();
    ctx.translate(-5, -14);
    ctx.rotate(rightArmAngle);
    ctx.fillStyle = "#277199";
    ctx.beginPath();
    ctx.roundRect(-4, 0, 8, 15, 4);
    ctx.fill();
    ctx.fillStyle = "#f2e5d7";
    ctx.beginPath();
    ctx.arc(0, 15, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Alpine parka torso
    ctx.fillStyle = "#318ec0";
    ctx.beginPath();
    ctx.roundRect(-11, -20, 22, 23, 7);
    ctx.fill();

    // Cream fur trim at parka hem
    ctx.fillStyle = "#f3f8fc";
    ctx.beginPath();
    ctx.roundRect(-11.5, -2, 23, 5, 2.5);
    ctx.fill();

    // Scarf collar
    ctx.fillStyle = "#e2583e";
    ctx.beginPath();
    ctx.roundRect(-9.5, -21, 19, 6, 3);
    ctx.fill();

    // Head
    ctx.fillStyle = "#f7d5bd";
    ctx.beginPath();
    ctx.arc(0, -30, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Beanie / winter hat
    ctx.fillStyle = "#e2583e";
    ctx.beginPath();
    ctx.arc(0, -32.5, 11, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f3f8fc";
    ctx.beginPath();
    ctx.roundRect(-11.5, -35, 23, 5, 2.5);
    ctx.fill();
    // Pom-pom
    ctx.beginPath();
    ctx.arc(-1, -44, 4, 0, Math.PI * 2);
    ctx.fill();

    // Eye (blinks periodically)
    ctx.fillStyle = "#182436";
    if (p.isBlinking) {
      ctx.fillRect(2.5, -30.5, 4, 1.4);
    } else {
      ctx.beginPath();
      ctx.arc(4.5, -30, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheek
    ctx.fillStyle = "rgba(235, 120, 110, 0.45)";
    ctx.beginPath();
    ctx.ellipse(6.5, -26.5, 2.3, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Front arm
    ctx.save();
    ctx.translate(4, -14);
    ctx.rotate(leftArmAngle);
    ctx.fillStyle = "#3ca1d6";
    ctx.beginPath();
    ctx.roundRect(-4, 0, 8, 15, 4);
    ctx.fill();
    ctx.fillStyle = "#f2e5d7";
    ctx.beginPath();
    ctx.arc(0, 15, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore(); // torso
    ctx.restore(); // player
  }

  function drawFailureOverlay() {
    if (state.gameStatus !== "failed") return;

    const { logicalWidth, logicalHeight } = config;
    const cx = logicalWidth * 0.5;
    const cy = logicalHeight * 0.46;

    ctx.save();
    ctx.fillStyle = "rgba(4, 12, 24, 0.62)";
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    ctx.fillStyle = "rgba(10, 26, 46, 0.92)";
    ctx.strokeStyle = "rgba(255, 118, 118, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 210, cy - 82, 420, 164, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#ff8a8a";
    ctx.font = "700 30px system-ui, -apple-system, sans-serif";
    ctx.fillText("You Fell!", cx, cy - 32);

    ctx.fillStyle = "#d9ecfa";
    ctx.font = "400 16px system-ui, -apple-system, sans-serif";
    ctx.fillText(state.failReason || "The crevasse claimed another explorer.", cx, cy + 8);

    ctx.fillStyle = "#8ce4ff";
    ctx.font = "600 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("Press R to Restart", cx, cy + 48);

    ctx.restore();
  }

  function drawMonochord() {
    const m = state.monochord;
    if (!m) return;

    ctx.save();
    // Translucent alpine frame
    ctx.fillStyle = "rgba(8, 22, 40, 0.72)";
    ctx.strokeStyle = m.solved ? "rgba(255, 220, 125, 0.85)" : "rgba(155, 218, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(m.x, m.y, m.w, m.h, 12);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.fillStyle = "#f2f8ff";
    ctx.font = "600 14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(
      m.solved ? "Monochord — Harmonized!" : "Monochord — Drag bridge nodes to match each ratio",
      m.x + 18,
      m.y + 14
    );

    // Draw each vibrating string
    for (let i = 0; i < m.strings.length; i++) {
      const s = m.strings[i];
      const g = getStringGeometry(i);
      const bridgeX = g.lineX + s.bridgePos * g.lineW;
      const targetX = g.lineX + s.targetPos * g.lineW;

      // Label on the left
      ctx.fillStyle = s.locked ? "#ffe099" : "#cde8fa";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(s.label, m.x + 18, g.lineY);

      // Faint target ratio notch on the string
      ctx.strokeStyle = "rgba(255, 225, 145, 0.32)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(targetX, g.lineY - 9);
      ctx.lineTo(targetX, g.lineY + 9);
      ctx.stroke();

      // Anchor pegs
      ctx.fillStyle = "#8cb6d6";
      ctx.beginPath();
      ctx.arc(g.lineX, g.lineY, 4, 0, Math.PI * 2);
      ctx.arc(g.lineX + g.lineW, g.lineY, 4, 0, Math.PI * 2);
      ctx.fill();

      // Left vibrating segment
      const amp = s.vibration * (s.locked ? 6 : 8);
      ctx.strokeStyle = s.locked ? "#ffe08a" : s.color;
      ctx.lineWidth = s.locked ? 2.8 : 2.2;
      ctx.beginPath();
      const segL = 20;
      for (let j = 0; j <= segL; j++) {
        const u = j / segL;
        const px = g.lineX + u * (bridgeX - g.lineX);
        const py = g.lineY + Math.sin(u * Math.PI) * Math.sin(s.phase) * amp;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Right vibrating segment
      ctx.beginPath();
      const segR = 24;
      for (let j = 0; j <= segR; j++) {
        const u = j / segR;
        const px = bridgeX + u * (g.lineX + g.lineW - bridgeX);
        const py = g.lineY - Math.sin(u * Math.PI) * Math.sin(s.phase * 1.35) * amp * 0.85;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Movable bridge node
      ctx.fillStyle = s.locked ? "#ffd166" : "#ffffff";
      ctx.strokeStyle = "#0a1a2e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bridgeX, g.lineY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Target ratio badge on the right
      const ratioText = `${s.targetRatio[0]}:${s.targetRatio[1]}`;
      const liveLeft = Math.round(s.bridgePos * 10);
      const liveRight = Math.max(1, 10 - liveLeft);
      ctx.fillStyle = s.locked ? "#ffd166" : "#9ec6e6";
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText(
        s.locked ? `${ratioText} ✓` : `${ratioText} (${liveLeft}:${liveRight})`,
        m.x + m.w - 18,
        g.lineY
      );
    }

    ctx.restore();
  }

  function drawBridges() {
    if (!state.bridges) return;

    for (const br of state.bridges) {
      const curY = br.startY + (br.targetY - br.startY) * br.progress + (br.shake || 0);
      ctx.save();

      if (br.progress > 0.02) {
        const grad = ctx.createLinearGradient(br.x, curY, br.x + br.w, curY);
        grad.addColorStop(0, br.locked ? br.colorA : "#ff9b70");
        grad.addColorStop(0.5, br.locked ? "#f5f8ff" : "#ffe6c9");
        grad.addColorStop(1, br.locked ? br.colorB : "#ff6b6b");

        ctx.globalAlpha = 0.28 + br.progress * 0.72;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(br.x, curY, br.w, br.h, 6);
        ctx.fill();

        ctx.strokeStyle = br.locked
          ? "rgba(255, 255, 255, 0.95)"
          : "rgba(255, 160, 120, 0.85)";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Subtle dashed blueprint guide when bridge is still retracted
        ctx.strokeStyle = "rgba(180, 225, 255, 0.28)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(br.x + 2, br.targetY + 2, br.w - 4, br.h - 4);
        ctx.setLineDash([]);
      }

      // Stability / lock readout above bridge
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (br.locked) {
        ctx.fillStyle = "rgba(255, 232, 160, 0.92)";
        ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText("LOCKED", br.x + br.w * 0.5, br.targetY - 9);
      } else if (br.active) {
        ctx.fillStyle = "rgba(255, 195, 145, 0.9)";
        ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText(`${Math.round(br.stability * 100)}%`, br.x + br.w * 0.5, br.targetY - 9);
      } else {
        ctx.fillStyle = "rgba(205, 235, 255, 0.55)";
        ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText(br.hint, br.x + br.w * 0.5, br.targetY - 9);
      }

      ctx.restore();
    }
  }

  function drawPolaritySystem() {
    const blocks = state.polarityBlocks;
    if (!blocks || blocks.length < 2) return;

    // Electric arc between paired blocks
    if (state.bridgeActivated) {
      const a = blocks[0];
      const b = blocks[1];
      ctx.save();
      ctx.strokeStyle = "rgba(200, 240, 255, 0.8)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x + a.w * 0.5, a.y + a.h * 0.5);
      const midX = (a.x + b.x + a.w) * 0.5;
      const midY = (a.y + b.y + a.h) * 0.5 + Math.sin(state.elapsedTime * 22) * 8;
      ctx.quadraticCurveTo(midX, midY, b.x + b.w * 0.5, b.y + b.h * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Draw each polarity block
    for (const b of blocks) {
      const isPos = b.polarity === "+";
      ctx.save();
      ctx.fillStyle = isPos ? "#e86f51" : "#2b9fd9";
      ctx.strokeStyle = isPos ? "#ffd2b8" : "#b8f0ff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isPos ? "+" : "−", b.x + b.w * 0.5, b.y + b.h * 0.5 + 1);
      ctx.restore();
    }
  }

  function drawResourcesHud() {
    const r = state.resources;
    if (!r) return;

    const x = config.logicalWidth - 216;
    const y = 16;
    const w = 200;
    const h = 84;

    ctx.save();
    ctx.fillStyle = "rgba(10, 26, 46, 0.55)";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    // Energy label & bar
    ctx.fillStyle = "#f2f8ff";
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Energy: ${Math.round(r.energy)}/${r.maxEnergy}`, x + 12, y + 10);

    const barX = x + 12;
    const barY = y + 26;
    const barW = w - 24;
    const barH = 9;
    const pct = Math.max(0, Math.min(1, r.energy / r.maxEnergy));
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();

    ctx.fillStyle = pct > 0.35 ? "#6ce5ff" : "#ff8a7a";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * pct, barH, 4);
    ctx.fill();

    // Bridge adjustments & interactions counters
    ctx.fillStyle = "#c7e2f7";
    ctx.font = "500 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Bridge Moves: ${r.bridgeMoves}/${r.maxBridgeMoves}`, x + 12, y + 44);
    ctx.fillText(`Interactions: ${r.interactions}/${r.maxInteractions}`, x + 12, y + 62);
    ctx.restore();
  }

  function drawSwitches() {
    if (!state.switches) return;
    const p = state.player;
    const px = p ? p.x + p.w * 0.5 : -999;
    const py = p ? p.y + p.h * 0.5 : -999;

    for (const sw of state.switches) {
      const near = !sw.activated && Math.hypot(px - sw.x, py - (sw.y - 20)) < 68;

      ctx.save();
      // Pedestal base
      ctx.fillStyle = "#1b3a57";
      ctx.strokeStyle = sw.activated ? sw.color : "rgba(180, 225, 255, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sw.x - 16, sw.y - 12, 32, 12, 4);
      ctx.fill();
      ctx.stroke();

      // Crystal orb / lever top
      const glow = sw.activated ? 0.95 : 0.35 + Math.sin(state.elapsedTime * 3) * 0.15;
      ctx.fillStyle = sw.activated ? sw.color : `rgba(190, 230, 255, ${glow})`;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y - 24, sw.activated ? 10 : 8, 0, Math.PI * 2);
      ctx.fill();

      // Vertical beam when activated
      if (sw.activated) {
        const beam = ctx.createLinearGradient(sw.x, sw.y - 24, sw.x, sw.y - 170);
        beam.addColorStop(0, sw.color);
        beam.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = beam;
        ctx.fillRect(sw.x - 8, sw.y - 170, 16, 146);
        ctx.globalAlpha = 1;
      }

      // Proximity prompt
      if (near) {
        ctx.fillStyle = "rgba(10, 26, 46, 0.8)";
        ctx.beginPath();
        ctx.roundRect(sw.x - 32, sw.y - 58, 64, 20, 5);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Press E", sw.x, sw.y - 48);
      }

      ctx.restore();
    }
  }

  function drawHud() {
    const animLabel = state.player ? state.player.animState : "idle";
    ctx.save();
    ctx.fillStyle = "rgba(10, 26, 46, 0.5)";
    ctx.beginPath();
    ctx.roundRect(16, 16, 375, state.statusMessage ? 90 : 72, 8);
    ctx.fill();

    ctx.fillStyle = "#f2f8ff";
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Monolocard — Alpine Icefield", 28, 25);

    ctx.fillStyle = "#c7e2f7";
    ctx.font = "500 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Phase 14  |  Status: ${state.gameStatus}  |  State: ${animLabel}  |  FPS: ${state.fps}`, 28, 48);

    ctx.fillStyle = "#9ec6e6";
    ctx.font = "400 11px system-ui, -apple-system, sans-serif";
    ctx.fillText("A/← Left  •  D/→ Right  •  W/Space Jump  •  E Interact  •  R Restart", 28, 67);

    if (state.statusMessage) {
      ctx.fillStyle = "#8ce4ff";
      ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(state.statusMessage, 28, 84);
    }
    ctx.restore();
  }

  /**
   * Render the current frame onto the canvas.
   */
  function render() {
    // Clear full canvas backing buffer for clean letterbox borders if needed
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#081421";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Apply fixed single-screen camera transform
    applyCameraTransform();

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, config.logicalWidth, config.logicalHeight);
    ctx.clip();

    drawSky();
    drawMountains();
    drawGlacierWall();
    drawCrevasses();

    for (const platform of state.platforms) {
      drawPlatform(platform);
    }

    drawPolaritySystem();
    drawBridges();
    drawSwitches();
    drawPlayer();
    drawSnowfall();
    drawMonochord();
    drawHud();
    drawResourcesHud();
    drawFailureOverlay();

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
