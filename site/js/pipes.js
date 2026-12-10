// Shared, dependency-free 3D Pipes scene. Each consumer owns its animation clock.
const DIRECTIONS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const COLORS = [0, 45, 115, 185, 225, 285, 325];
const key = (point) => point.join(',');

export function createPipes() {
  let pipes;
  let occupied;
  let age;
  let resting;

  function reset() {
    occupied = new Set();
    age = 0;
    resting = 0;
    pipes = Array.from({ length: 4 }, (_, index) => {
      let start;
      do {
        start = Array.from({ length: 3 }, () => Math.floor(Math.random() * 7) - 3);
      } while (occupied.has(key(start)));
      occupied.add(key(start));
      return { points: [start], hue: COLORS[(index + Math.floor(Math.random() * 4)) % COLORS.length], progress: 0, direction: null, target: null };
    });
  }

  function chooseTarget(pipe) {
    const head = pipe.points[pipe.points.length - 1];
    const available = DIRECTIONS.filter((direction) => {
      const next = head.map((value, axis) => value + direction[axis]);
      return next.every((value) => Math.abs(value) <= 4) && !occupied.has(key(next));
    });
    if (!available.length) return false;
    const straight = available.find((direction) => direction === pipe.direction);
    pipe.direction = straight && Math.random() < 0.55
      ? straight : available[Math.floor(Math.random() * available.length)];
    pipe.target = head.map((value, axis) => value + pipe.direction[axis]);
    // Reserve destinations immediately so growing pipes cannot collide.
    occupied.add(key(pipe.target));
    return true;
  }

  reset();
  // A small starting shape also gives paused or unavailable audio a neutral scene.
  for (const pipe of pipes) {
    for (let i = 0; i < 3 && chooseTarget(pipe); i++) {
      pipe.points.push(pipe.target);
      pipe.target = null;
    }
  }

  return {
    draw(ctx, width, height, dt, speed = 1) {
      const elapsed = Math.min(0.1, Math.max(0, dt)) * Math.max(0, speed);
      age += elapsed;
      let growing = false;
      for (const pipe of pipes) {
        if (!pipe.target && !chooseTarget(pipe)) continue;
        growing = true;
        pipe.progress += elapsed * 2.2;
        if (pipe.progress >= 1) {
          pipe.points.push(pipe.target);
          pipe.target = null;
          pipe.progress = 0;
        }
      }
      resting = growing ? 0 : resting + elapsed;
      if (age > 42 || resting > 2.5) reset();

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      const scale = Math.min(width, height) / 13;
      const radius = scale * 0.16;
      // Orthographic camera: all three lattice axes remain visible.
      const project = ([x, y, z]) => ({
        x: width / 2 + (x * 0.86 + z * 0.5) * scale,
        y: height / 2 + (y * 0.94 + x * 0.17 - z * 0.3) * scale,
        depth: -x * 0.47 + y * 0.34 + z * 0.81,
      });
      const pieces = [];
      for (const pipe of pipes) {
        const points = pipe.points.map(project);
        if (pipe.target) {
          const head = pipe.points[pipe.points.length - 1];
          points.push(project(head.map((value, axis) => value + (pipe.target[axis] - value) * pipe.progress)));
        }
        for (let i = 0; i < points.length; i++) {
          const point = points[i];
          const previous = points[i - 1];
          const next = points[i + 1];
          const straight = previous && next && Math.abs(
            (point.x - previous.x) * (next.y - point.y) -
            (point.y - previous.y) * (next.x - point.x)) < 0.001;
          if (!straight) pieces.push({ a: point, b: null, depth: point.depth, hue: pipe.hue });
          if (i) {
            pieces.push({ a: previous, b: point, depth: (previous.depth + point.depth) / 2, hue: pipe.hue });
          }
        }
      }
      pieces.sort((a, b) => a.depth - b.depth);
      for (const { a, b, hue } of pieces) {
        const color = (lightness) => `hsl(${hue} 85% ${lightness}%)`;
        if (b) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const length = Math.hypot(dx, dy);
          if (length < 0.01) continue;
          const nx = -dy / length * radius;
          const ny = dx / length * radius;
          const shade = ctx.createLinearGradient(a.x - nx, a.y - ny, a.x + nx, a.y + ny);
          shade.addColorStop(0, color(17));
          shade.addColorStop(0.3, color(61));
          shade.addColorStop(0.46, color(82));
          shade.addColorStop(0.65, color(43));
          shade.addColorStop(1, color(15));
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.moveTo(a.x - nx, a.y - ny);
          ctx.lineTo(b.x - nx, b.y - ny);
          ctx.lineTo(b.x + nx, b.y + ny);
          ctx.lineTo(a.x + nx, a.y + ny);
          ctx.closePath();
          ctx.fill();
        } else {
          const shade = ctx.createRadialGradient(a.x - radius * 0.35, a.y - radius * 0.4, radius * 0.05, a.x, a.y, radius);
          shade.addColorStop(0, color(86));
          shade.addColorStop(0.3, color(62));
          shade.addColorStop(0.7, color(38));
          shade.addColorStop(1, color(14));
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.arc(a.x, a.y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  };
}
