import { describe, expect, it } from "vitest";
import { advanceParticles } from "./constellation-motion";

describe("constellation motion", () => {
  it.each([60, 120, 144])("keeps the same drift speed at %i Hz", (hz) => {
    const p = { x: 20, y: 40, vx: 12, vy: -6, born: 0 };
    for (let i = 0; i < hz; i++) {
      advanceParticles([p], null, 100, 80, 1 / hz);
    }
    expect(p.x).toBeCloseTo(32);
    expect(p.y).toBeCloseTo(34);
  });

  it("reflects particles at the canvas edges", () => {
    const p = { x: 99, y: 0, vx: 20, vy: -10, born: 0 };
    advanceParticles([p], null, 100, 80, 0.1);
    expect(p).toMatchObject({ x: 100, y: 0, vx: -20, vy: 10 });
  });

  it("only attracts nearby particles and stays stable at the pointer", () => {
    const points = [0, 150, 200].map((x) => ({
      x,
      y: 10,
      vx: 0,
      vy: 0,
      born: 0,
    }));
    advanceParticles(points, { x: 200, y: 10 }, 320, 80, 0.05);
    expect(points[0].x).toBe(0);
    expect(points[1].x).toBeGreaterThan(150);
    expect(points[2].x).toBe(200);
  });
});
