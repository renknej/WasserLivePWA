/**
 * Animated mineral water background for WasserpreisLive (PWA):
 * deep blue water gradient, soft surface shimmer, light shafts and rising
 * CO₂ bubbles. Pauses when hidden and honors prefers-reduced-motion.
 */

const BUBBLE_COUNT = 56;
const MICRO_BUBBLE_COUNT = 38;

function createSeeds(count, variant) {
  const seeds = [];
  for (let index = 0; index < count; index += 1) {
    const s = index + 1 + variant * 100;
    const hash = (factor) => {
      const v = Math.sin(s * factor) * 43758.5453;
      return v - Math.floor(v);
    };
    seeds.push({
      xRatio: 0.025 + hash(12.9898 + variant * 0.37) * 0.95,
      radius:
        variant === 0
          ? 1.8 + hash(78.233) * 6.2
          : 0.7 + hash(78.233) * 1.4,
      speed:
        variant === 0
          ? 0.028 + hash(39.346) * 0.062
          : 0.06 + hash(39.346) * 0.09,
      offset: hash(93.989 + variant * 0.13),
      opacity:
        variant === 0
          ? 0.2 + hash(51.123) * 0.34
          : 0.12 + hash(51.123) * 0.22,
      wobbleFreq: 0.7 + hash(21.456) * 1.7,
      wobbleAmp: 2.0 + hash(67.891) * 7.0,
      phase: hash(17.321) * Math.PI * 2
    });
  }
  return seeds;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Starts the animated background on the given canvas element and keeps it
 * sized to the viewport. Honors prefers-reduced-motion.
 * @param {HTMLCanvasElement} canvas
 */
export function initWaterBackground(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const bubbles = createSeeds(BUBBLE_COUNT, 0);
  const microBubbles = createSeeds(MICRO_BUBBLE_COUNT, 1);
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let rafId = null;
  let startTime = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (motionQuery.matches) draw(0);
  }

  function drawLightShafts(elapsed, w, h) {
    ctx.save();
    // Rotate around the top-left area so the shafts fall diagonally into the water.
    ctx.translate(w * 0.08, -h * 0.12);
    ctx.rotate(0.32);
    const shaftWidth = w * 0.92;
    for (let index = 0; index < 4; index += 1) {
      const drift = Math.sin(elapsed * 0.11 + index * 1.7) * w * 0.035;
      const x = index * shaftWidth * 0.34 + drift - shaftWidth * 0.15;
      const band = shaftWidth * (0.055 + index * 0.012);
      const gradient = ctx.createLinearGradient(x, 0, x + band, 0);
      gradient.addColorStop(0, "rgba(170, 230, 255, 0)");
      gradient.addColorStop(0.5, `rgba(185, 236, 255, ${0.075 - index * 0.012})`);
      gradient.addColorStop(1, "rgba(170, 230, 255, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(x, 0, band, h * 1.7);
    }
    ctx.restore();
  }

  function drawSurface(elapsed, w, h) {
    const baseY = clamp(h * 0.078, 42, 78);
    const amplitude = clamp(h * 0.007, 3, 7);
    const phase = elapsed * 0.55;

    // Translucent water "ceiling" shimmer above the first wave line.
    const topGradient = ctx.createLinearGradient(0, 0, 0, baseY + amplitude * 2);
    topGradient.addColorStop(0, "rgba(190, 238, 255, 0.15)");
    topGradient.addColorStop(1, "rgba(190, 238, 255, 0)");
    ctx.fillStyle = topGradient;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let step = 0; step <= 48; step += 1) {
      const t = step / 48;
      const x = w - t * w;
      const wave =
        Math.sin(t * Math.PI * 2.4 + phase) * amplitude +
        Math.sin(t * Math.PI * 5.1 - phase * 0.7) * (amplitude * 0.35);
      ctx.lineTo(x, baseY + wave);
    }
    ctx.closePath();
    ctx.fill();

    // Thin bright meniscus line.
    ctx.beginPath();
    for (let step = 0; step <= 64; step += 1) {
      const t = step / 64;
      const x = t * w;
      const wave =
        Math.sin(t * Math.PI * 2.4 + phase) * amplitude +
        Math.sin(t * Math.PI * 5.1 - phase * 0.7) * (amplitude * 0.35);
      if (step === 0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.strokeStyle = "rgba(215, 246, 255, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // A second, fainter line slightly below gives depth to the surface.
    ctx.beginPath();
    for (let step = 0; step <= 64; step += 1) {
      const t = step / 64;
      const x = t * w;
      const wave =
        Math.sin(t * Math.PI * 2.1 - phase * 0.8 + 1.1) * (amplitude * 0.8) +
        Math.cos(t * Math.PI * 4.3 + phase * 0.5) * (amplitude * 0.25);
      if (step === 0) ctx.moveTo(x, baseY + 13 + wave);
      else ctx.lineTo(x, baseY + 13 + wave);
    }
    ctx.strokeStyle = "rgba(215, 246, 255, 0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawBubble(bubble, x, y, alpha, micro) {
    if (alpha <= 0.005) return;
    const radius = bubble.radius;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(225, 247, 255, ${alpha * 0.2})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(215, 245, 255, ${alpha * (micro ? 0.55 : 0.72)})`;
    ctx.lineWidth = Math.max(0.6, radius * 0.12);
    ctx.stroke();

    if (!micro && radius >= 2.2) {
      // Bright refraction highlight on the upper-left arc.
      ctx.beginPath();
      ctx.arc(x - radius * 0.32, y - radius * 0.34, radius * 0.32, Math.PI * 1.05, Math.PI * 1.7);
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.9, alpha + 0.25)})`;
      ctx.lineWidth = Math.max(0.7, radius * 0.2);
      ctx.stroke();
    }
    if (!micro && radius >= 4.2) {
      ctx.beginPath();
      ctx.arc(x + radius * 0.36, y + radius * 0.4, radius * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, alpha * 0.9)})`;
      ctx.fill();
    }
  }

  function drawBubbles(seeds, elapsed, w, h, micro) {
    const travelHeight = h + 90;
    for (const bubble of seeds) {
      const progress = ((elapsed * bubble.speed + bubble.offset) % 1 + 1) % 1;
      const y = h + 28 - progress * travelHeight;
      const sway =
        Math.sin(elapsed * bubble.wobbleFreq + bubble.phase) * bubble.wobbleAmp +
        Math.sin(elapsed * bubble.wobbleFreq * 0.43 + bubble.phase * 1.7) * (bubble.wobbleAmp * 0.4);
      const x = bubble.xRatio * w + sway;
      const fadeIn = clamp(progress / 0.05, 0, 1);
      const fadeOut = clamp((0.97 - progress) / 0.1, 0, 1);
      const fade = Math.min(fadeIn, fadeOut);
      drawBubble(bubble, x, y, bubble.opacity * fade, micro);
    }
  }

  function draw(elapsed) {
    if (width <= 0 || height <= 0) return;
    const w = width;
    const h = height;

    // 1. Deep blue water gradient.
    const liquid = ctx.createLinearGradient(0, 0, 0, h);
    liquid.addColorStop(0, "rgb(3, 34, 64)");
    liquid.addColorStop(0.34, "rgb(6, 64, 112)");
    liquid.addColorStop(0.7, "rgb(9, 96, 151)");
    liquid.addColorStop(1, "rgb(12, 118, 179)");
    ctx.fillStyle = liquid;
    ctx.fillRect(0, 0, w, h);

    // 2. Soft caustic light pools deep in the water.
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const causticA = ctx.createRadialGradient(
      w * (0.25 + Math.sin(elapsed * 0.07) * 0.06),
      h * 0.62,
      0,
      w * 0.25,
      h * 0.62,
      Math.max(w, h) * 0.48
    );
    causticA.addColorStop(0, "rgba(50, 170, 230, 0.17)");
    causticA.addColorStop(1, "rgba(50, 170, 230, 0)");
    ctx.fillStyle = causticA;
    ctx.fillRect(0, 0, w, h);

    const causticB = ctx.createRadialGradient(
      w * (0.82 + Math.cos(elapsed * 0.055) * 0.05),
      h * 0.86,
      0,
      w * 0.82,
      h * 0.86,
      Math.max(w, h) * 0.42
    );
    causticB.addColorStop(0, "rgba(80, 205, 245, 0.14)");
    causticB.addColorStop(1, "rgba(80, 205, 245, 0)");
    ctx.fillStyle = causticB;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 3. Diagonal shafts of light entering from above.
    drawLightShafts(elapsed, w, h);

    // 4. Water surface shimmer near the top.
    drawSurface(elapsed, w, h);

    // 5. Rising CO₂ bubbles: tiny micro bubbles first, larger ones in front.
    drawBubbles(microBubbles, elapsed, w, h, true);
    drawBubbles(bubbles, elapsed, w, h, false);

    // 6. Gentle navy vignette at top and bottom keeps header and controls readable.
    const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.24);
    topShade.addColorStop(0, "rgba(1, 18, 38, 0.3)");
    topShade.addColorStop(1, "rgba(1, 18, 38, 0)");
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, w, h * 0.24);

    const bottomShade = ctx.createLinearGradient(0, h * 0.62, 0, h);
    bottomShade.addColorStop(0, "rgba(1, 20, 42, 0)");
    bottomShade.addColorStop(1, "rgba(1, 20, 42, 0.34)");
    ctx.fillStyle = bottomShade;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
  }

  function frame(timestamp) {
    if (startTime == null) startTime = timestamp;
    draw((timestamp - startTime) / 1000);
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    resize();
    if (motionQuery.matches) {
      if (rafId != null) window.cancelAnimationFrame(rafId);
      rafId = null;
      draw(0);
    } else if (rafId == null) {
      rafId = window.requestAnimationFrame(frame);
    }
  }

  resize();
  start();
  window.addEventListener("resize", resize);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resize).observe(canvas);
  }
  motionQuery.addEventListener?.("change", start);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (rafId != null) window.cancelAnimationFrame(rafId);
      rafId = null;
    } else {
      start();
    }
  });
}
