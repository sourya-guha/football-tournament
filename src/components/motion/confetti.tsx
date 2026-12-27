"use client";

import { useEffect, useRef } from "react";

const LIFE = 4;

/** One burst of paper from the top middle of its parent, then nothing. Drawn on a canvas, so it costs the page no layout. */
export function Confetti({ colours, count = 130 }: { colours: string[]; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = colours.join(" ");

  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext("2d");
    if (!canvas || !pen) return;
    const { width, height } = canvas.getBoundingClientRect();
    const density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * density;
    canvas.height = height * density;
    const inks = palette.split(" ");
    const reach = Math.min(1, width / 700);
    const pieces = Array.from({ length: count }, (_, i) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.5;
      const speed = 380 + Math.random() * 620;
      return {
        x: width / 2, y: Math.min(height * 0.3, 170),
        vx: Math.cos(angle) * speed * (0.55 + reach), vy: Math.sin(angle) * speed * 0.85,
        w: 6 + Math.random() * 5, h: 9 + Math.random() * 7,
        turn: Math.random() * 6, spin: (Math.random() - 0.5) * 9,
        flip: Math.random() * 6, flipSpeed: 5 + Math.random() * 8,
        ink: inks[i % inks.length]!,
      };
    });
    let frame = 0;
    let last = performance.now();
    const start = last;
    const step = (now: number) => {
      const dt = Math.min(0.04, Math.max(0, (now - last) / 1000));
      const age = (now - start) / 1000;
      last = now;
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, width, height);
      if (age >= LIFE) return;
      pen.globalAlpha = Math.min(1, (LIFE - age) / 0.8);
      for (const p of pieces) {
        // Paper slows quickly, then drifts down rocking from side to side.
        const drag = Math.exp(-2.6 * dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 460 * dt;
        p.flip += p.flipSpeed * dt;
        p.turn += p.spin * dt;
        p.x += (p.vx + Math.sin(p.flip * 0.6) * 34) * dt;
        p.y += p.vy * dt;
        pen.save();
        pen.translate(p.x, p.y);
        pen.rotate(p.turn);
        pen.scale(1, Math.cos(p.flip));
        pen.fillStyle = p.ink;
        pen.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        pen.restore();
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [palette, count]);

  return <canvas ref={ref} aria-hidden data-testid="confetti" className="pointer-events-none absolute inset-0 z-10 size-full" />;
}
