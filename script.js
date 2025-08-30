/* Flappy Bird Clone - Pure JS
 * Author: (you)
 * Features:
 *  - Canvas rendering
 *  - Variable difficulty
 *  - Score + Best stored in localStorage
 *  - Pause & resume
 *  - Mobile & desktop input (click / touch / space / up)
 *  - Simple particle effects
 */

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const menu = document.getElementById('menu');
  const btnPlay = document.getElementById('btn-play');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestart = document.getElementById('btn-restart');
  const menuTitle = document.getElementById('menu-title');
  const menuSub = document.getElementById('menu-sub');

  const W = canvas.width;
  const H = canvas.height;

  // Game state
  let state = 'menu'; // menu | playing | paused | gameover
  let frame = 0;
  let lastTime = 0;
  let accumulator = 0;
  const fixedDt = 1000 / 120; // 120Hz physics
  let pipes = [];
  let particles = [];
  let score = 0;
  let best = Number(localStorage.getItem('flappyBest') || 0);
  bestEl.textContent = best;

  // Difficulty parameters (adjust over time)
  const difficulty = {
    baseGap: 150,
    minGap: 105,
    pipeInterval: 1400, // ms
    speed: 2.2,
    speedIncrease: 0.00005,
    lastPipe: 0
  };

  // Bird entity
  const bird = {
    x: W * 0.3,
    y: H * 0.5,
    vx: 0,
    vy: 0,
    r: 16,
    gravity: 0.00095, // px/ms^2
    flapStrength: -0.43,
    maxVy: 0.72,
    alive: true,
    rotation: 0
  };

  // Input handling
  let flapQueued = false;
  function queueFlap() {
    if (['menu', 'gameover'].includes(state)) {
      startGame();
      return;
    }
    if (state === 'paused') {
      resumeGame();
      return;
    }
    flapQueued = true;
  }

  function onKey(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      queueFlap();
    } else if (e.code === 'KeyP') {
      togglePause();
    } else if (e.code === 'KeyR') {
      if (state === 'playing' || state === 'paused' || state === 'gameover') {
        restartGame();
      }
    }
  }

  canvas.addEventListener('pointerdown', queueFlap);
  window.addEventListener('keydown', onKey, { passive: false });

  btnPlay.addEventListener('click', () => startGame());
  btnPause.addEventListener('click', () => togglePause());
  btnResume.addEventListener('click', () => resumeGame());
  btnRestart.addEventListener('click', () => restartGame());

  function startGame() {
    resetGame();
    hideMenu();
    state = 'playing';
  }

  function restartGame() {
    resetGame();
    state = 'playing';
    hideMenu();
  }

  function togglePause() {
    if (state === 'playing') {
      pauseGame();
    } else if (state === 'paused') {
      resumeGame();
    }
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showMenu('Paused', 'Press Resume or P to continue.', {
      play: false, pause: false, resume: true, restart: true
    });
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideMenu();
  }

  function gameOver() {
    state = 'gameover';
    bird.alive = false;
    if (score > best) {
      best = score;
      localStorage.setItem('flappyBest', best);
      bestEl.textContent = best;
    }
    showMenu('Game Over', `Score: ${score} | Best: ${best}`, {
      play: false, pause: false, resume: false, restart: true
    });
  }

  function resetGame() {
    pipes = [];
    particles = [];
    score = 0;
    scoreEl.textContent = score;
    Object.assign(bird, {
      y: H * 0.5,
      vy: 0,
      alive: true,
      rotation: 0
    });
    frame = 0;
    lastTime = performance.now();
    difficulty.lastPipe = 0;
    difficulty.speed = 2.2;
  }

  // UI helpers
  function showMenu(title, subtitle, btns) {
    menuTitle.textContent = title;
    menuSub.textContent = subtitle;
    btnPlay.classList.toggle('hidden', btns?.play === false);
    btnPause.classList.toggle('hidden', btns?.pause === false);
    btnResume.classList.toggle('hidden', btns?.resume === false);
    btnRestart.classList.toggle('hidden', btns?.restart === false);
    menu.classList.remove('hidden');
    btnPause.classList.toggle('hidden', state !== 'playing');
  }

  function hideMenu() {
    menu.classList.add('hidden');
  }

  // Pipe creation
  function spawnPipe() {
    // dynamic gap shrink based on score
    const gap = Math.max(difficulty.baseGap - score * 2, difficulty.minGap);
    const margin = 48;
    const maxTop = H - margin - gap;
    const top = margin + Math.random() * (maxTop - margin);
    const pipeWidth = 70;

    pipes.push({
      x: W + pipeWidth,
      w: pipeWidth,
      top: top - gap,
      gap,
      passed: false
    });
  }

  // Particle system for flaps & collisions
  function spawnParticles(x, y, color, count = 10, spread = Math.PI * 2, speed = 1.4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * spread;
      const v = speed * (0.3 + Math.random() * 0.7);
      particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 450 + Math.random() * 300,
        age: 0,
        r: 2 + Math.random() * 2.5,
        color
      });
    }
  }

  // Physics update
  function update(dt) {
    if (state !== 'playing') return;

    // Difficulty scaling
    difficulty.speed += difficulty.speedIncrease * dt;

    // Bird physics
    bird.vy += bird.gravity * dt;
    if (bird.vy > bird.maxVy) bird.vy = bird.maxVy;
    if (flapQueued) {
      bird.vy = bird.flapStrength;
      flapQueued = false;
      spawnParticles(bird.x - bird.r * 0.8, bird.y, 'rgba(255,255,255,0.5)', 6, Math.PI * 0.9, 1.2);
    }
    bird.y += bird.vy * dt;

    // Bird rotation (for visual flair)
    bird.rotation = lerp(bird.rotation, (bird.vy / bird.maxVy) * 0.9, 0.12);

    // Boundaries
    if (bird.y - bird.r < 0) {
      bird.y = bird.r;
      bird.vy = 0;
    }
    if (bird.y + bird.r > H) {
      bird.y = H - bird.r;
      gameOver();
    }

    // Pipes
    difficulty.lastPipe += dt;
    if (difficulty.lastPipe >= difficulty.pipeInterval) {
      difficulty.lastPipe = 0;
      spawnPipe();
    }

    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= difficulty.speed;
      if (p.x + p.w < 0) {
        pipes.splice(i, 1);
      } else {
        // Score when passed
        if (!p.passed && bird.x > p.x + p.w) {
            p.passed = true;
            score++;
            scoreEl.textContent = score;
        }
      }
    }

    // Collision detection
    for (const p of pipes) {
      // pipe openings: from p.top - gap to p.top (because top is bottom of upper pipe)
      const gapTop = p.top;
      const gapBottom = p.top + p.gap;
      if (circleRectCollide(bird.x, bird.y, bird.r, p.x, 0, p.w, gapTop) ||
          circleRectCollide(bird.x, bird.y, bird.r, p.x, gapBottom, p.w, H - gapBottom)) {
        if (state === 'playing') {
          spawnParticles(bird.x, bird.y, 'rgba(255,77,97,0.8)', 24, Math.PI * 2, 2);
          gameOver();
          break;
        }
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pr = particles[i];
      pr.age += dt;
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.vy += 0.00025 * dt;
      if (pr.age >= pr.life) particles.splice(i, 1);
    }
  }

  // Drawing
  function draw() {
    // Background gradient sky already set by CSS but we redraw canvas fully
    ctx.clearRect(0, 0, W, H);

    drawBackdrop();

    // Pipes
    for (const p of pipes) {
      drawPipe(p);
    }

    // Bird
    drawBird();

    // Particles
    for (const pr of particles) {
      const alpha = 1 - pr.age / pr.life;
      ctx.beginPath();
      ctx.fillStyle = pr.color.replace(/rgba?\(([^)]+)\)/, (m) => {
        // Keep original color if includes alpha, otherwise add alpha
        if (pr.color.includes('rgba')) {
          // crude extraction
          return pr.color.replace(/[\d.]+\)$/,(x)=> `${alpha})`);
        }
        return `rgba(${pr.color},${alpha})`;
      });
      ctx.globalAlpha = alpha;
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (state === 'menu') {
      drawCenterMessage('Flappy Clone', 'Tap / Space to start');
    } else if (state === 'paused') {
      drawCenterMessage('Paused', 'Press Resume or P');
    } else if (state === 'gameover') {
      drawCenterMessage('Game Over', 'Tap / Space to restart');
    }

    // Score (overlay, also in DOM but this is in-canvas)
    if (state === 'playing') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(score, W / 2, 80);
      ctx.fillStyle = '#fff';
      ctx.fillText(score, W / 2, 78);
    }
  }

  function drawBackdrop() {
    // ground & parallax layers
    const groundHeight = 90;
    // Clouds
    ctx.save();
    const t = frame * difficulty.speed * 0.02;
    for (let i = 0; i < 6; i++) {
      const cx = (W + 200) - ((t * (0.5 + i * 0.07)) % (W + 400));
      const cy = 80 + Math.sin((frame + i * 20) * 0.01) * 10 + i * 18;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 40 + i * 3, 18 + i * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Ground pattern
    ctx.fillStyle = '#4c8737';
    ctx.fillRect(0, H - groundHeight, W, groundHeight);
    ctx.fillStyle = '#3f6e2d';
    for (let i = 0; i < W / 40 + 2; i++) {
      const x = -((frame * (difficulty.speed * 0.5)) % 40) + i * 40;
      ctx.fillRect(x, H - groundHeight, 26, 14);
    }
    ctx.fillStyle = '#2e4a21';
    ctx.fillRect(0, H - groundHeight + 14, W, groundHeight - 14);
  }

  function drawPipe(p) {
    const radius = 16;
    const colorBody = '#2cde4a';
    const colorDark = '#1cb037';

    // upper pipe (from 0 to p.top)
    drawRoundedRect(p.x, 0, p.w, p.top, radius, colorBody, colorDark);
    // lower pipe (from gapBottom to bottom)
    const gapBottom = p.top + p.gap;
    drawRoundedRect(p.x, gapBottom, p.w, H - gapBottom, radius, colorBody, colorDark);
  }

  function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rotation);
    const r = bird.r;

    // Body
    const gradient = ctx.createLinearGradient(-r, -r, r, r);
    gradient.addColorStop(0, '#ffe066');
    gradient.addColorStop(1, '#ff9f1c');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wing (animated flap)
    const wingPhase = Math.sin(frame * 0.35) * 0.4;
    ctx.save();
    ctx.translate(-r * 0.2, r * 0.1);
    ctx.rotate(-0.7 + wingPhase);
    ctx.fillStyle = '#ffe8a3';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.55, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(r * 0.35, -r * 0.25, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(r * 0.42, -r * 0.25, r * 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = '#ffce3e';
    ctx.beginPath();
    ctx.moveTo(r * 0.95, -r * 0.05);
    ctx.lineTo(r * 0.55, r * 0.15);
    ctx.lineTo(r * 0.95, r * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCenterMessage(title, subtitle) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px system-ui';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(title, W / 2, H * 0.38 + 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(title, W / 2, H * 0.38);

    ctx.font = '500 20px system-ui';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(subtitle, W / 2, H * 0.38 + 42);
    ctx.restore();
  }

  // Utility functions
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
    // clamp
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function drawRoundedRect(x, y, w, h, r, color, darkColor) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.fill();
    // shading
    ctx.fillStyle = darkColor;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.restore();

    // lip
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(x, y, w, 10);
  }

  // Main loop
  function loop(timestamp) {
    const delta = timestamp - lastTime;
    lastTime = timestamp;
    frame++;

    accumulator += delta;
    while (accumulator >= fixedDt) {
      update(fixedDt);
      accumulator -= fixedDt;
    }
    draw();
    requestAnimationFrame(loop);
  }

  // Initial menu
  showMenu('Flappy Clone', 'Tap / Click / Space to start', {
    play: true, pause: false, resume: false, restart: false
  });

  requestAnimationFrame(ts => {
    lastTime = ts;
    loop(ts);
  });
})();