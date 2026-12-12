// Lucian UX/UI Prompt #341 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#341
import { useEffect, useRef } from "react";
import { usePageVisible } from "@animate-ui/react/utils/use-page-visible";
import { useInView } from "motion/react";
import { useTheme } from "@/lib/theme";
import {
  advanceParticles,
  type Particle,
  type Point,
} from "./constellation-motion";
import "./constellation.css";

export function Constellation({ className }: { className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref);
  const { resolvedTheme } = useTheme();
  const bright = className === "sky" || resolvedTheme === "dark";
  const workspace = className === "workspace-stars";
  const hero = className === "hero-stars";
  const visible = usePageVisible();

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !host || !inView || !visible) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const particles: Particle[] = [];
    let pointer: Point | null = null;
    let width = 0,
      height = 0,
      link = 72;
    let last = 0,
      frame = 0;

    // Fade toward the reading area without compositing a full-screen CSS mask.
    function opacityAt(x: number) {
      if (hero) return Math.max(0, Math.min(1, (x / width - 0.12) * 1.45));
      return workspace ? 0.06 + 0.52 * Math.abs(x / width - 0.5) : 1;
    }

    function line(
      a: Point,
      b: Point,
      color: string,
      alpha: number,
      weight: number,
    ) {
      ctx.globalAlpha = alpha * opacityAt(a.x);
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    function dot(p: Point, radius: number) {
      ctx.moveTo(p.x + radius, p.y);
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    }

    function draw(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);
      advanceParticles(particles, pointer, width, height, dt);
      particles.forEach((p, i) => {
        const color = `hsl(${210 + (p.x / width) * 75} 90% ${bright ? 75 : 51}%)`;
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < link * link)
            line(
              p,
              q,
              color,
              (1 - Math.sqrt(distanceSquared) / link) * 0.45,
              1,
            );
        }
        if (pointer) {
          const d = Math.hypot(p.x - pointer.x, p.y - pointer.y);
          if (d < 120)
            line(
              pointer,
              p,
              bright ? "#ffe082" : "#5146db",
              (1 - d / 120) * 0.8,
              1.3,
            );
        }
      });
      ctx.globalAlpha = 1;
      if (pointer) {
        ctx.globalAlpha = opacityAt(pointer.x);
        ctx.fillStyle = bright ? "#ffe082" : "#5146db";
        ctx.beginPath();
        dot(pointer, 3.5);
        ctx.fill();
      }
      ctx.fillStyle = bright ? "#e7ecff" : "#534dd5";
      ctx.beginPath();
      for (const p of particles) {
        const age = (now - p.born) / 600;
        if (workspace || hero) {
          ctx.beginPath();
          ctx.globalAlpha = opacityAt(p.x);
        }
        dot(p, p.born && age < 1 ? 1.6 + (1 - age) * 2.4 : 1.6);
        if (workspace || hero) ctx.fill();
      }
      if (!workspace && !hero) ctx.fill();
      if (!motion.matches) frame = requestAnimationFrame(draw);
    }

    const restart = () => {
      cancelAnimationFrame(frame);
      pointer = null;
      last = performance.now();
      draw(last);
    };
    const resize = new ResizeObserver(() => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      // Bound the backing store on high-DPI and ultrawide displays.
      const scale = Math.min(
        2,
        devicePixelRatio,
        Math.sqrt(1500000 / (width * height)),
      );
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.scale(scale, scale);
      link = Math.min(235, Math.max(72, Math.sqrt((width * height) / 24)));
      particles.length = 0;
      for (let i = 0; i < 72; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 22,
          vy: (Math.random() - 0.5) * 22,
          born: 0,
        });
      }
      restart();
    });
    resize.observe(canvas);

    const leave = () => {
      pointer = null;
    };
    const interact = (event: PointerEvent) => {
      if (
        motion.matches ||
        (event.target instanceof Element &&
          event.target.closest(
            "a,button,input,textarea,select,[contenteditable]",
          ))
      )
        return leave();
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left,
        y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > width || y > height) return leave();
      pointer = { x, y };
      if (event.type !== "pointerdown") return;
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 60 + Math.random() * 70;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          born: performance.now(),
        });
        if (particles.length > 120) particles.shift();
      }
    };
    motion.addEventListener("change", restart);
    host.addEventListener("pointermove", interact);
    host.addEventListener("pointerdown", interact);
    host.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      motion.removeEventListener("change", restart);
      host.removeEventListener("pointermove", interact);
      host.removeEventListener("pointerdown", interact);
      host.removeEventListener("pointerleave", leave);
    };
  }, [inView, visible, bright, workspace, hero]);

  return (
    <canvas aria-hidden="true" ref={ref} className={`u341-cv ${className}`} />
  );
}
