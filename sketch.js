// ─── PUFFERFISH — AUTONOMOUS PUFF, CURSOR REVEALS ──────────────
// Circles puff and unpuff on their own via a noise field — the
// expansion/contraction IS the motion. Cursor only makes them
// visible. Press to send a shockwave ripple.

const SAMPLE_STEP    = 18;
const REVEAL_RADIUS  = 220;
const MAX_PUFF       = 3.8;
const CURSOR_LAG     = 0.18;
const TRAIL_LENGTH   = 10;
const SHOCK_SPEED    = 12;
const SHOCK_THICKNESS = 60;
const BREATH_SCALE   = 0.0035;  // spatial size of puff zones
const BREATH_SPEED   = 0.006;   // how fast zones migrate

let pts = [];
let hasMoved = false;
let cursorX = 0;
let cursorY = 0;
let prevCursorX = 0;
let prevCursorY = 0;
let trail = [];
let shocks = [];
let pressing = false;

function setup() {
  createCanvas(windowWidth, windowHeight);
  colorMode(HSB, 360, 100, 100, 100);
  angleMode(RADIANS);
  noCursor();
  cursorX = width / 2;
  cursorY = height / 2;
  generatePoints();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  generatePoints();
}

function mouseMoved() { hasMoved = true; }
function touchMoved() { hasMoved = true; return false; }

function mousePressed() {
  pressing = true;
  hasMoved = true;
  shocks.push({
    x: mouseX - width / 2,
    y: mouseY - height / 2,
    radius: 0,
    life: 1
  });
}
function mouseReleased() { pressing = false; }
function touchStarted() { mousePressed(); return false; }
function touchEnded()   { pressing = false; return false; }

function generatePoints() {
  const W = windowWidth;
  const H = windowHeight;
  const baseR = min(W, H) * 0.33;

  noiseSeed(floor(random(10000)));
  pts = [];

  for (let x = -W / 2; x < W / 2; x += SAMPLE_STEP) {
    for (let y = -H / 2; y < H / 2; y += SAMPLE_STEP) {
      const d = sqrt(x * x + y * y);
      const edgeNoise = noise(x * 0.004, y * 0.004);
      const radiusHere = baseR * (0.75 + edgeNoise * 0.55);
      const density = 1 - d / radiusHere;
      if (density <= 0) continue;

      if (random() < density * 0.85 + 0.1) {
        pts.push({
          x:          x + random(-3, 3),
          y:          y + random(-3, 3),
          baseR:      random(3, 5.5),
          isSpot:     random() < 0.14,
          hueShift:   random(-6, 6),
          visibility: 0,
          shockBoost: 0,
          breathOffset: random(100)
        });
      }
    }
  }
}

// sharpens noise into a more binary puff / not-puff signal
function smoothstep(a, b, x) {
  const t = constrain((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function draw() {
  background(0);

  // smooth cursor
  prevCursorX = cursorX;
  prevCursorY = cursorY;
  if (hasMoved) {
    cursorX = lerp(cursorX, mouseX, CURSOR_LAG);
    cursorY = lerp(cursorY, mouseY, CURSOR_LAG);
    trail.push({ x: cursorX, y: cursorY });
    if (trail.length > TRAIL_LENGTH) trail.shift();
  }

  translate(width / 2, height / 2);

  const mx = hasMoved ? cursorX - width / 2  : -99999;
  const my = hasMoved ? cursorY - height / 2 : -99999;
  const t  = frameCount * BREATH_SPEED;

  // advance shockwaves
  for (const s of shocks) {
    s.radius += SHOCK_SPEED;
    s.life   -= 0.012;
  }
  shocks = shocks.filter(s => s.life > 0);

  noStroke();

  // ── body cluster
  for (const p of pts) {
    // visibility (cursor reveals)
    const dx = p.x - mx;
    const dy = p.y - my;
    const d  = sqrt(dx * dx + dy * dy);
    const near   = constrain(1 - d / REVEAL_RADIUS, 0, 1);
    const target = near * near;
    const rate   = target > p.visibility ? 0.25 : 0.06;
    p.visibility = lerp(p.visibility, target, rate);

    // shockwave adds temporary visibility
    for (const s of shocks) {
      const sdx = p.x - s.x;
      const sdy = p.y - s.y;
      const sd  = sqrt(sdx * sdx + sdy * sdy);
      const gap = abs(sd - s.radius);
      if (gap < SHOCK_THICKNESS) {
        const hit = (1 - gap / SHOCK_THICKNESS) * s.life;
        p.shockBoost = max(p.shockBoost, hit);
      }
    }
    p.shockBoost *= 0.94;

    const vis = min(p.visibility + p.shockBoost, 1);
    if (vis < 0.01) continue;   // skip fully hidden — big perf win

    // autonomous puff driven by 3D noise: zones of puff migrate across field
    const raw  = noise(
      p.x * BREATH_SCALE,
      p.y * BREATH_SCALE,
      t + p.breathOffset
    );
    // binarize into mostly-puffed or mostly-flat, with soft transition
    const puff = smoothstep(0.42, 0.62, raw);

    const r = p.baseR * (1 + puff * MAX_PUFF);

    if (p.isSpot) {
      fill(28, 55, 40 + puff * 15, 95 * vis);
      ellipse(p.x, p.y, r * 2, r * 2);
    } else {
      fill(42 + p.hueShift, 38 + puff * 22, 84 + puff * 12, 94 * vis);
      ellipse(p.x, p.y, r * 2, r * 2);
      fill(48, 8, 100, 40 * vis);
      ellipse(p.x - r * 0.3, p.y - r * 0.3, r * 0.9, r * 0.9);
    }
  }

  // ── shockwave rings (flat)
  for (const s of shocks) {
    noFill();
    stroke(45, 20, 100, s.life * 70);
    strokeWeight(1.5);
    ellipse(s.x, s.y, s.radius * 2, s.radius * 2);
  }
  noStroke();

  // ── cursor trail (flat)
  for (let i = 0; i < trail.length; i++) {
    const pt = trail[i];
    const a  = i / trail.length;
    fill(45, 15, 100, a * 40);
    ellipse(pt.x - width / 2, pt.y - height / 2, 6 * a, 6 * a);
  }

  // ── cursor (flat)
  if (hasMoved) {
    const cx = cursorX - width / 2;
    const cy = cursorY - height / 2;
    const sz = pressing ? 12 : 8;
    fill(0, 0, 100, 20);
    ellipse(cx, cy, sz * 2.6, sz * 2.6);
    fill(0, 0, 100, 100);
    ellipse(cx, cy, sz, sz);
  }
}