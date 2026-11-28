function startHeroGlow() {
  const hero = document.querySelector('.hero');
  const portrait = hero?.querySelector('.hero-portrait');
  const toggle = hero?.querySelector('.hero-glow-toggle');
  const light = hero?.querySelector('.hero-light');
  if (!portrait || !toggle || !light) return;
  const layers = [...light.querySelectorAll('canvas')].map((canvas, i) => ({
    canvas, context: canvas.getContext('2d'), resolution: [.44, .7, 1.5][i]
  }));
  if (layers.length !== 3 || layers.some(layer => !layer.context)) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointerDelay = 26;
  const pointerHold = 85;
  const pointerFade = 850;
  const idleCycle = 5200;
  const idleTrailFraction = .30;
  const strands = [
    { offset: -26, width: .85, color: '255,68,19', gain: .68, end: 22 },
    { offset: -17, width: 1.3, color: '255,129,39', gain: .83, end: 7 },
    { offset: -9, width: 1.15, color: '255,214,105', gain: 1, end: 15 },
    { offset: -2, width: 1.45, color: '255,85,17', gain: .94, end: 2 },
    { offset: 5, width: 1.65, color: '255,235,149', gain: 1, end: 0 },
    { offset: 12, width: 1.2, color: '255,167,53', gain: .9, end: 10 },
    { offset: 21, width: .95, color: '255,97,26', gain: .75, end: 20 },
    { offset: 30, width: .72, color: '255,64,15', gain: .58, end: 32 }
  ];
  const ease = (from, to, value) => {
    const progress = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return progress * progress * (3 - 2 * progress);
  };
  const mix = (a, b, fraction) => a + (b - a) * fraction;

  let width = 0, height = 0, rect, portraitTop = 0;
  let frame = 0, inView = false, paused = false;
  let previous = null, distance = 0, speed = 0;
  let lastMouse = -Infinity, idleSince = null, idleLoop = null;
  let lastFrame = null, idleOpacity = 0;
  let points = [], departing = [];
  let pointerAnchor = null;
  const pointerQueue = [];

  function clear() {
    for (const { context } of layers) context.clearRect(0, 0, width, height);
  }

  function resize() {
    rect = hero.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    portraitTop = portrait.getBoundingClientRect().top - rect.top;
    if (rect.width === width && rect.height === height) return;
    width = rect.width;
    height = rect.height;
    idleLoop = makeIdleLoop();
    for (const { canvas, context, resolution } of layers) {
      const ratio = Math.min(resolution, devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      context.lineCap = 'round';
      context.lineJoin = 'round';
    }
    points = [];
    departing = [];
    previous = null;
    pointerAnchor = null;
    pointerQueue.length = 0;
  }

  function addPoint(x, y, time) {
    if (!previous || time - previous.time > 125) {
      if (points.length > 2) departing = points;
      points = [];
      distance = 0;
      speed = 0;
      previous = { x, y, time };
      return;
    }
    const segment = Math.hypot(x - previous.x, y - previous.y);
    if (segment < 1.25) return;
    const elapsed = Math.max(4, time - previous.time);
    const nextSpeed = mix(speed, Math.min(4, segment / elapsed), .47);
    const divisions = Math.ceil(segment / 6);
    if (!points.length) points.push({ ...previous, distance, speed: nextSpeed });
    for (let i = 1; i <= divisions; i++) {
      const fraction = i / divisions;
      points.push({
        x: mix(previous.x, x, fraction), y: mix(previous.y, y, fraction),
        time: mix(previous.time, time, fraction),
        distance: distance + segment * fraction,
        speed: mix(speed, nextSpeed, fraction)
      });
    }
    distance += segment;
    speed = nextSpeed;
    previous = { x, y, time };
  }

  function advancePointer(now) {
    // Play back slightly behind the input so each frame can interpolate between actual mouse positions.
    const playhead = now - pointerDelay;
    while (pointerQueue.length && pointerQueue[0].time <= playhead) {
      const sample = pointerQueue.shift();
      if (sample.leave) {
        pointerAnchor = null;
        previous = null;
      } else {
        pointerAnchor = sample;
        addPoint(sample.x, sample.y, sample.time);
      }
    }
    const next = pointerQueue[0];
    if (!pointerAnchor || !next || next.leave) return;
    const span = next.time - pointerAnchor.time;
    if (span <= 0 || span > 125) return;
    const t = (playhead - pointerAnchor.time) / span;
    addPoint(mix(pointerAnchor.x, next.x, t), mix(pointerAnchor.y, next.y, t), playhead);
  }

  function makeIdleLoop() {
    const span = Math.min(width * .33, 540);
    const rise = Math.min(height * .21, span * .39, 176);
    const centerY = Math.min(height * .61, portraitTop - Math.min(22, height * .03));
    const samples = [];
    let length = 0;
    for (let i = 0; i <= 360; i++) {
      const angle = i * Math.PI / 180;
      const x = width * .5 + span * Math.sin(angle);
      const y = centerY + rise * Math.sin(2 * angle);
      const dx = span * Math.cos(angle);
      const dy = 2 * rise * Math.cos(2 * angle);
      const tangent = Math.hypot(dx, dy);
      const prior = samples.at(-1);
      if (prior) length += Math.hypot(x - prior.x, y - prior.y);
      samples.push({ x, y, nx: -dy / tangent, ny: dx / tangent, length });
    }

    // Equal distance between samples keeps the glow moving evenly around both loops.
    const count = Math.round(Math.max(84, Math.min(192, length / 12)));
    let index = 0;
    const path = Array.from({ length: count }, (_, step) => {
      const at = step * length / count;
      while (samples[index + 1].length < at) index++;
      const a = samples[index], b = samples[index + 1];
      const amount = (at - a.length) / (b.length - a.length);
      return { x: mix(a.x, b.x, amount), y: mix(a.y, b.y, amount),
        nx: mix(a.nx, b.nx, amount), ny: mix(a.ny, b.ny, amount) };
    });
    return { path, length, spread: Math.min(1, rise / 125) };
  }

  function idleCurve(now, opacity) {
    const { path, length, spread } = idleLoop;
    const count = path.length;
    const progress = .23 + (now - idleSince) / idleCycle;
    const position = (progress % 1) * count;
    const headIndex = Math.floor(position);
    const fraction = position - headIndex;
    const curve = [];
    const tailSamples = Math.ceil(count * idleTrailFraction);
    for (let offset = tailSamples; offset >= 0; offset--) {
      const index = (headIndex - offset + count) % count;
      const a = path[index], b = path[(index + 1) % count];
      const age = offset / count;
      const afterglow = .23 * (1 - ease(.09, idleTrailFraction, age));
      const streak = .77 * (1 - ease(.035, .17, age));
      curve.push({
        x: mix(a.x, b.x, fraction), y: mix(a.y, b.y, fraction),
        nx: mix(a.nx, b.nx, fraction), ny: mix(a.ny, b.ny, fraction),
        behind: age * length, distance: (progress - age) * length,
        spread: spread * (.44 + .55 * streak), light: opacity * (afterglow + streak)
      });
    }
    return curve;
  }

  function paintStroke(context, path, color, strength, lineWidth, stride) {
    for (let start = 0; start < path.length - 1; start += stride) {
      const end = Math.min(path.length - 1, start + stride);
      const first = path[start], last = path[end];
      const alpha = Math.max(first.light, last.light) * strength;
      if (alpha < .012) continue;
      if (Math.hypot(last.x - first.x, last.y - first.y) < .4) {
        context.strokeStyle = 'rgba(' + color + ',' + Math.min(1, alpha) + ')';
      } else {
        const tint = context.createLinearGradient(first.x, first.y, last.x, last.y);
        tint.addColorStop(0, 'rgba(' + color + ',' + Math.min(1, first.light * strength) + ')');
        tint.addColorStop(1, 'rgba(' + color + ',' + Math.min(1, last.light * strength) + ')');
        context.strokeStyle = tint;
      }
      context.lineWidth = lineWidth;
      context.beginPath();
      context.moveTo(first.x, first.y);
      for (let i = start + 1; i <= end; i++) {
        const previous = path[Math.max(0, i - 2)];
        const from = path[i - 1], to = path[i];
        const next = path[Math.min(path.length - 1, i + 1)];
        context.bezierCurveTo(
          from.x + (to.x - previous.x) / 6, from.y + (to.y - previous.y) / 6,
          to.x - (next.x - from.x) / 6, to.y - (next.y - from.y) / 6, to.x, to.y
        );
      }
      context.stroke();
    }
  }

  function pointerOpacity(trail, now) {
    const last = trail.at(-1);
    if (!last) return 0;
    const elapsed = Math.max(0, now - last.time - pointerHold);
    return Math.max(0, 1 - elapsed / pointerFade);
  }

  function pointerTailLength() {
    return Math.min(440, width * .43);
  }

  function pointerCurve(trail, now, level) {
    if (trail.length < 3) return [];
    const head = trail[trail.length - 1];
    const limit = pointerTailLength();
    const opacity = pointerOpacity(trail, now) * level;
    const startFeather = Math.min(52, Math.max(10, head.distance * .35));
    return trail.map((point, i) => {
      const before = trail[Math.max(0, i - 2)];
      const after = trail[Math.min(trail.length - 1, i + 2)];
      const dx = after.x - before.x, dy = after.y - before.y;
      const length = Math.hypot(dx, dy) || 1;
      const behind = head.distance - point.distance;
      const speedLight = ease(.045, .82, point.speed);
      const fade = (1 - ease(220, 670, head.time - point.time))
        * (1 - ease(limit * .63, limit, behind)) * ease(0, startFeather, point.distance);
      return {
        x: i === trail.length - 1 ? point.x : (before.x + point.x * 6 + after.x) / 8,
        y: i === trail.length - 1 ? point.y : (before.y + point.y * 6 + after.y) / 8,
        nx: -dy / length, ny: dx / length, behind, distance: point.distance,
        spread: Math.min(1, width / 820) * (.24 + .76 * speedLight) * (.45 + .55 * ease(0, 155, behind)),
        light: fade * (.24 + .76 * speedLight) * opacity
      };
    });
  }

  function paintTrail(curve, isPointer = false) {
    if (curve.length < 3) return;
    const tipFeather = isPointer ? Math.max(.12, Math.min(1, curve[0].behind / 140)) : 1;
    const [ambient, bloom, cores] = layers.map(layer => layer.context);
    const plume = curve.map(point => ({ ...point, light: point.light * ease(0, 62 * tipFeather, point.behind) }));
    paintStroke(ambient, plume, '255,49,8', .96, 95, 14);
    paintStroke(ambient, plume, '255,78,12', .8, 43, 14);

    for (const strand of strands) {
      const filament = curve.map(point => {
        // Keep the curve tied to traveled distance when the older points roll off.
        const drift = Math.sin(point.distance * .009 + strand.offset * .15) * 3.1;
        const offset = (strand.offset + drift) * point.spread;
        const taper = ease(strand.end * tipFeather, (strand.end + 45) * tipFeather, point.behind);
        return { x: point.x + point.nx * offset, y: point.y + point.ny * offset, light: point.light * taper };
      });
      paintStroke(bloom, filament, strand.color, strand.gain * .88, strand.width + 4.5, 11);
      paintStroke(cores, filament, strand.color, strand.gain, strand.width, 7);
    }
  }

  function prune(trail, now) {
    if (!pointerOpacity(trail, now)) return [];
    const head = trail.at(-1);
    const minimumDistance = head.distance - pointerTailLength() - 16;
    return trail.filter(point => point.time >= head.time - 680 && point.distance >= minimumDistance).slice(-220);
  }

  function animate(now) {
    frame = 0;
    if (paused || motion.matches || !inView || document.hidden) return;
    if (idleSince === null) idleSince = now;
    const elapsed = Math.min(80, now - (lastFrame ?? now));
    lastFrame = now;
    advancePointer(now);
    points = prune(points, now);
    departing = prune(departing, now);
    clear();
    // Keep the loop's phase running while the mouse takes over, then fade it back in.
    const target = ease(570, 1080, now - lastMouse);
    idleOpacity = mix(idleOpacity, target, 1 - Math.exp(-elapsed / (target > idleOpacity ? 110 : 65)));
    if (idleLoop && idleOpacity > .012) paintTrail(idleCurve(now, idleOpacity * .91));
    paintTrail(pointerCurve(departing, now, .69), true);
    paintTrail(pointerCurve(points, now, 1), true);
    frame = requestAnimationFrame(animate);
  }

  function syncMotion() {
    toggle.hidden = motion.matches;
    if (!paused && !motion.matches && inView && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      points = [];
      departing = [];
      previous = null;
      pointerAnchor = null;
      pointerQueue.length = 0;
      idleSince = null;
      lastMouse = -Infinity;
      lastFrame = null;
      idleOpacity = 0;
      clear();
    }
  }

  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || paused || motion.matches || !inView) return;
    const now = performance.now();
    lastMouse = now;
    const events = event.getCoalescedEvents?.();
    for (const sample of events?.length ? events : [event]) {
      pointerQueue.push({ x: sample.clientX - rect.left, y: sample.clientY - rect.top, time: Math.min(now, sample.timeStamp) });
    }
  }, { passive: true });
  hero.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !paused && !motion.matches && inView) {
      pointerQueue.push({ leave: true, time: performance.now() });
    }
  });
  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.textContent = paused ? 'Play glow' : 'Pause glow';
    syncMotion();
  });
  document.addEventListener('visibilitychange', syncMotion);
  motion.addEventListener('change', syncMotion);
  addEventListener('scroll', () => { rect = hero.getBoundingClientRect(); }, { passive: true });
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncMotion();
  }).observe(hero);
  resize();
  syncMotion();
}

startHeroGlow();
