// ===== GAURAV.EXE — pixel fighter arena =====
(function () {
  "use strict";

  const canvas = document.getElementById("fighter-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const COLORS = {
    floor: "#3d2a5c",
    floorLine: "#5c4d8a",
    p1: "#38e8e0",
    p1dark: "#1c8f89",
    p2: "#ff3355",
    p2dark: "#a8172d",
    hpFull: "#4ade5a",
    hpMid: "#ffd400",
    hpLow: "#ff3355",
    spark: "#ffd400",
    bg1: "#0f0a1e",
    bg2: "#1a1030"
  };

  let W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(rect.width, 300);
    H = Math.max(rect.height, 220);
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener("resize", resize);

  // ---- fighter model ----
  function makeFighter(side, color, dark) {
    return {
      side,               // 'left' | 'right'
      color, dark,
      x: 0, baseY: 0,
      hp: 100,
      state: "idle",      // idle | punch | hit | ko
      stateT: 0,
      bob: Math.random() * Math.PI * 2,
      facing: side === "left" ? 1 : -1
    };
  }

  const p1 = makeFighter("left", COLORS.p1, COLORS.p1dark);
  const p2 = makeFighter("right", COLORS.p2, COLORS.p2dark);
  let particles = [];
  let round = 1;
  let announce = "";
  let announceT = 0;
  let coins = 0;
  let hiScore = 9900;
  let comboCount = 0;
  let comboSide = null;
  let comboFlashT = 0;
  let comboText = "";

  const coinEl = document.getElementById("coin-count");
  const hiEl = document.getElementById("hi-score");

  function setAnnounce(text, dur) {
    announce = text;
    announceT = dur || 70;
  }

  function addCoins(n) {
    coins += n;
    if (coinEl) coinEl.textContent = String(coins).padStart(2, "0").slice(-2);
    hiScore += n * 10;
    if (hiEl) hiEl.textContent = String(hiScore).padStart(6, "0");
  }

  function spawnSpark(x, y, color) {
    for (let i = 0; i < 8; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 1) * 3,
        life: 20 + Math.random() * 10,
        color: color || COLORS.spark
      });
    }
  }

  // ---- shared audio context for both music + one-shot sfx ----
  let sharedCtx = null;
  function getAudioCtx() {
    if (!sharedCtx) {
      sharedCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (sharedCtx.state === "suspended") sharedCtx.resume();
    return sharedCtx;
  }

  function playBlip(freq, dur, type, gainVal) {
    try {
      const ac = getAudioCtx();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      gain.gain.setValueAtTime(gainVal || 0.08, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur + 0.02);
    } catch (e) { /* audio blocked before first gesture — ignore */ }
  }

  function playHitSfx() {
    playBlip(180 + Math.random() * 60, 0.09, "square", 0.09);
  }

  function playHoverSfx() {
    playBlip(880, 0.04, "square", 0.03);
  }

  function playSecretSfx() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playBlip(f, 0.12, "square", 0.07), i * 80);
    });
  }

  function attack(attacker, defender) {
    if (attacker.state !== "idle" || defender.state === "ko") return;
    attacker.state = "punch";
    attacker.stateT = 0;
  }

  function resolveHit(attacker, defender) {
    const dmg = 8 + Math.floor(Math.random() * 10);
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.state = "hit";
    defender.stateT = 0;
    const hitX = defender.x + (defender.facing * -18);
    spawnSpark(hitX, defender.baseY - 34, COLORS.spark);
    addCoins(1);
    playHitSfx();

    // combo tracking: consecutive hits from the SAME attacker side
    if (comboSide === attacker.side) {
      comboCount++;
    } else {
      comboSide = attacker.side;
      comboCount = 1;
    }
    if (comboCount >= 3) {
      comboText = comboCount + " HIT COMBO!";
      comboFlashT = 45;
    }

    if (defender.hp <= 0) {
      defender.state = "ko";
      setAnnounce(defender.side === "left" ? "PLAYER 2 WINS!" : "PLAYER 1 WINS!", 90);
      comboCount = 0;
      comboSide = null;
    }
  }

  function resetRound() {
    p1.hp = 100; p2.hp = 100;
    p1.state = "idle"; p2.state = "idle";
    round += 1;
    setAnnounce("ROUND " + round, 60);
  }

  // ---- input: click/tap to make nearest fighter punch ----
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const mid = W / 2;
    if (cx < mid) attack(p1, p2);
    else attack(p2, p1);
  });

  // ---- auto-battle AI: throws punches on a randomized timer ----
  let aiTimerP1 = randRange(60, 140);
  let aiTimerP2 = randRange(80, 160);
  function randRange(a, b) { return a + Math.random() * (b - a); }

  function update() {
    if (announceT > 0) announceT--;
    if (comboFlashT > 0) comboFlashT--;

    // idle bob
    p1.bob += 0.06; p2.bob += 0.06;

    // AI triggers
    if (p1.state === "idle" && p2.state !== "ko" && p1.hp > 0) {
      aiTimerP1--;
      if (aiTimerP1 <= 0) { attack(p1, p2); aiTimerP1 = randRange(70, 160); }
    }
    if (p2.state === "idle" && p1.state !== "ko" && p2.hp > 0) {
      aiTimerP2--;
      if (aiTimerP2 <= 0) { attack(p2, p1); aiTimerP2 = randRange(70, 160); }
    }

    // state machines
    [ [p1, p2], [p2, p1] ].forEach(([a, d]) => {
      if (a.state === "punch") {
        a.stateT++;
        if (a.stateT === 10) resolveHit(a, d);
        if (a.stateT > 20) { a.state = "idle"; a.stateT = 0; }
      } else if (a.state === "hit") {
        a.stateT++;
        if (a.stateT > 14) { a.state = "idle"; a.stateT = 0; }
      }
    });

    if ((p1.hp <= 0 || p2.hp <= 0) && announceT === 0) {
      resetRound();
    }

    // particles
    particles.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life--; });
    particles = particles.filter(p => p.life > 0);
  }

  function drawFloor(t) {
    ctx.fillStyle = COLORS.bg1;
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(26,16,48,0)");
    grad.addColorStop(1, "rgba(26,16,48,0.9)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const floorY = H * 0.82;
    ctx.strokeStyle = COLORS.floorLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(W, floorY);
    ctx.stroke();

    // perspective floor grid, scrolling
    const spacing = 42;
    const offset = (t * 0.4) % spacing;
    ctx.strokeStyle = "rgba(92,77,138,0.35)";
    for (let x = -spacing; x < W + spacing; x += spacing) {
      const sx = x + offset;
      ctx.beginPath();
      ctx.moveTo(sx, floorY);
      ctx.lineTo(W / 2 + (sx - W / 2) * 0.35, H);
      ctx.stroke();
    }
    for (let y = floorY; y < H; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    return floorY;
  }

  function drawFighter(f) {
    const bobY = reduceMotion ? 0 : Math.sin(f.bob) * 3;
    let lean = 0, armExtend = 0;

    if (f.state === "punch") {
      const p = Math.min(f.stateT / 10, 1);
      armExtend = Math.sin(p * Math.PI) * 22;
      lean = Math.sin(p * Math.PI) * 6 * f.facing;
    } else if (f.state === "hit") {
      lean = -6 * f.facing * (1 - f.stateT / 14);
    } else if (f.state === "ko") {
      lean = 0;
    }

    const giant = document.body.classList.contains("konami-active");
    const scale = giant ? 1.7 : 1;
    const x = f.x + lean;
    const y = f.baseY + bobY + (f.state === "ko" ? 18 : 0);
    const w = 26, h = f.state === "ko" ? 34 : 56;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.ellipse(0, 6, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // body (blocky pixel style)
    ctx.fillStyle = f.state === "hit" ? "#ffffff" : f.color;
    ctx.fillRect(-w / 2, -h, w, h);
    ctx.fillStyle = f.dark;
    ctx.fillRect(-w / 2, -h, w, 8); // head band
    ctx.fillRect(-w / 2, -14, w, 6); // belt

    // arm
    ctx.fillStyle = f.color;
    const armX = f.facing * (w / 2 + armExtend);
    ctx.fillRect(Math.min(0, armX), -h + 22, Math.abs(armX) + 6, 8);

    // legs
    ctx.fillStyle = f.dark;
    ctx.fillRect(-w / 2 + 2, 0, 8, 10);
    ctx.fillRect(w / 2 - 10, 0, 8, 10);

    ctx.restore();
  }

  function drawHPBar(f, floorY) {
    const barW = 130, barH = 12;
    const x = f.side === "left" ? 16 : W - 16 - barW;
    const y = 16;
    ctx.fillStyle = "#000000";
    ctx.fillRect(x - 2, y - 2, barW + 4, barH + 4);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, barW, barH);
    const pct = Math.max(0, f.hp) / 100;
    ctx.fillStyle = pct > 0.5 ? COLORS.hpFull : pct > 0.2 ? COLORS.hpMid : COLORS.hpLow;
    const fillW = Math.max(0, barW * pct);
    if (f.side === "left") {
      ctx.fillRect(x, y, fillW, barH);
    } else {
      ctx.fillRect(x + barW - fillW, y, fillW, barH);
    }
    ctx.font = "8px 'Press Start 2P', monospace";
    ctx.fillStyle = f.color;
    ctx.textAlign = f.side === "left" ? "left" : "right";
    ctx.fillText(f.side === "left" ? "P1" : "P2", f.side === "left" ? x : x + barW, y + barH + 14);
  }

  function drawParticles() {
    particles.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / 30);
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    });
  }

  function drawAnnounce() {
    if (announceT <= 0) return;
    ctx.save();
    ctx.font = "16px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#000000";
    ctx.fillText(announce, W / 2 + 2, H * 0.32 + 2);
    ctx.fillStyle = "#ffd400";
    ctx.fillText(announce, W / 2, H * 0.32);
    ctx.restore();
  }

  function drawCombo() {
    if (comboFlashT <= 0) return;
    const scale = comboFlashT > 38 ? (45 - comboFlashT) / 7 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, comboFlashT / 15);
    ctx.font = (11 * scale) + "px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    const cx = comboSide === "left" ? W * 0.28 : W * 0.72;
    const cy = H * 0.55;
    ctx.fillStyle = "#000000";
    ctx.fillText(comboText, cx + 2, cy + 2);
    ctx.fillStyle = comboSide === "left" ? COLORS.p1 : COLORS.p2;
    ctx.fillText(comboText, cx, cy);
    ctx.restore();
  }

  let t = 0;
  function render() {
    t += 1;
    const floorY = drawFloor(t);
    p1.baseY = floorY;
    p2.baseY = floorY;
    p1.x = W * 0.28;
    p2.x = W * 0.72;

    drawFighter(p1);
    drawFighter(p2);
    drawParticles();
    drawHPBar(p1, floorY);
    drawHPBar(p2, floorY);
    drawAnnounce();
    drawCombo();
  }

  let last = 0;
  const FRAME_MS = 1000 / 30; // chunky 30fps for retro feel
  function loop(ts) {
    if (ts - last >= FRAME_MS) {
      last = ts;
      update();
      render();
    }
    requestAnimationFrame(loop);
  }

  function init() {
    resize();
    setAnnounce("ROUND 1", 60);
    requestAnimationFrame(loop);
    initMusic();
    initHoverSfx();
    initKonami();
  }

  // ---- hover blips on buttons/links ----
  function initHoverSfx() {
    const targets = document.querySelectorAll(".btn, .contact-links a, .project, .math-tags span, nav a");
    targets.forEach(el => {
      el.addEventListener("mouseenter", playHoverSfx);
    });
  }

  // ---- konami code easter egg ----
  function initKonami() {
    const seq = ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"];
    let pos = 0;
    let triggered = false;

    document.addEventListener("keydown", (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === seq[pos]) {
        pos++;
        if (pos === seq.length) {
          pos = 0;
          fireKonami();
        }
      } else {
        pos = (key === seq[0]) ? 1 : 0;
      }
    });

    function fireKonami() {
      if (triggered) return;
      triggered = true;
      playSecretSfx();
      setAnnounce("★ CHEAT CODE! ★", 100);
      document.body.classList.add("konami-active");
      canvas.classList.add("screen-shake");
      setTimeout(() => canvas.classList.remove("screen-shake"), 500);
      setTimeout(() => { document.body.classList.remove("konami-active"); triggered = false; }, 6000);
    }
  }

  // ===== original chiptune background loop (Web Audio API, synthesized) =====
  function initMusic() {
    const btn = document.getElementById("music-toggle");
    if (!btn) return;

    let ctxAudio = null;
    let playing = false;
    let wantsToPlay = true;   // <-- default state: true = on
    let nextNoteTime = 0;
    let step = 0;
    let schedulerId = null;

    // simple minor-key arpeggio riff, retro-game style, all original notes
    const bass = [110.00, 110.00, 130.81, 110.00, 98.00, 98.00, 87.31, 98.00]; // A2-ish loop
    const lead = [
      440.00, 523.25, 659.25, 523.25,
      392.00, 466.16, 587.33, 466.16,
      349.23, 415.30, 523.25, 415.30,
      329.63, 392.00, 493.88, 392.00
    ];
    const tempo = 128; // bpm
    const stepDur = 60 / tempo / 2; // eighth notes

    function playNote(freq, time, dur, type, gainVal) {
      const osc = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(gainVal, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    let masterGain = null;

    function scheduler() {
      while (nextNoteTime < ctxAudio.currentTime + 0.15) {
        const bassNote = bass[step % bass.length];
        const leadNote = lead[step % lead.length];
        playNote(bassNote, nextNoteTime, stepDur * 1.9, "triangle", 0.16);
        if (step % 2 === 0) {
          playNote(leadNote, nextNoteTime, stepDur * 0.9, "square", 0.07);
        }
        // light hat-like tick using noise-ish short square blip
        if (step % 4 === 2) {
          playNote(leadNote * 2, nextNoteTime, stepDur * 0.3, "square", 0.03);
        }
        nextNoteTime += stepDur;
        step++;
      }
      schedulerId = setTimeout(scheduler, 60);
    }

    function startMusic() {
      if (!ctxAudio) {
        ctxAudio = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = ctxAudio.createGain();
        masterGain.gain.value = 0.5;
        masterGain.connect(ctxAudio.destination);
      }
      if (ctxAudio.state === "suspended") ctxAudio.resume();
      nextNoteTime = ctxAudio.currentTime + 0.05;
      step = 0;
      scheduler();
      playing = true;
      btn.textContent = "♪ MUSIC: ON";
      btn.classList.add("is-on");
      btn.setAttribute("aria-pressed", "true");
    }

    function stopMusic() {
      if (schedulerId) clearTimeout(schedulerId);
      if (ctxAudio) ctxAudio.suspend();
      playing = false;
      btn.textContent = "♪ MUSIC: OFF";
      btn.classList.remove("is-on");
      btn.setAttribute("aria-pressed", "false");
    }

    btn.addEventListener("click", () => {
      wantsToPlay = !playing;
      if (playing) stopMusic();
      else startMusic();
    });

    // browsers block autoplay until a user gesture — this catches the
    // very first click/keypress/tap anywhere on the page and starts
    // music automatically if wantsToPlay is still true (default: on)
    function tryAutoStart() {
      if (wantsToPlay && !playing) startMusic();
      document.removeEventListener("click", tryAutoStart);
      document.removeEventListener("keydown", tryAutoStart);
      document.removeEventListener("touchstart", tryAutoStart);
    }
    document.addEventListener("click", tryAutoStart);
    document.addEventListener("keydown", tryAutoStart);
    document.addEventListener("touchstart", tryAutoStart);

    // reflect default "on" state in the button immediately (music itself
    // will actually start on first interaction, per browser policy above)
    btn.textContent = "♪ MUSIC: ON";
    btn.classList.add("is-on");
    btn.setAttribute("aria-pressed", "true");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
