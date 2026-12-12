// Lucian UX/UI Prompt #341 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#341
export type Point = { x: number; y: number };
export type Particle = Point & { vx: number; vy: number; born: number };

export function advanceParticles(
  particles: Particle[],
  pointer: Point | null,
  width: number,
  height: number,
  dt: number,
) {
  for (const p of particles) {
    if (pointer) {
      const dx = pointer.x - p.x,
        dy = pointer.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 120 && d > 12) {
        p.vx += (dx / d) * 28 * dt;
        p.vy += (dy / d) * 28 * dt;
      }
    }
    if (Math.hypot(p.vx, p.vy) > 30) {
      p.vx *= 1 - 1.5 * dt;
      p.vy *= 1 - 1.5 * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < 0 || p.x > width) p.vx *= -1;
    if (p.y < 0 || p.y > height) p.vy *= -1;
    p.x = Math.max(0, Math.min(width, p.x));
    p.y = Math.max(0, Math.min(height, p.y));
  }
}
