import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Celebration } from './lib/gamify';

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Zahl, die beim Ändern sanft hoch- bzw. runterzählt */
export function useCountUp(value: number, ms = 650): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reducedMotion() || from.current === value) { from.current = value; setShown(value); return; }
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(a + (b - a) * e);
      if (p < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value, ms]);
  return shown;
}

export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

/** Fortschrittsring; `soll` markiert den Soll-Stand */
export function Ring({ value, max, size = 96, stroke = 10, tone, children, soll }: {
  value: number; max: number; size?: number; stroke?: number; tone?: 'good' | 'warn' | 'plain'; children?: ReactNode; soll?: number;
}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const shown = useCountUp(p, 800);
  const sollP = soll !== undefined && max > 0 ? Math.min(1, soll / max) : null;
  const done = p >= 1;
  const cls = tone ?? (done ? 'good' : 'plain');
  return (
    <div className={`ring ${cls}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-fg" strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - shown)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        {sollP !== null && sollP > 0 && sollP < 1 && (() => {
          const ang = sollP * 2 * Math.PI - Math.PI / 2;
          const x1 = size / 2 + (r - stroke / 1.2) * Math.cos(ang), y1 = size / 2 + (r - stroke / 1.2) * Math.sin(ang);
          const x2 = size / 2 + (r + stroke / 1.2) * Math.cos(ang), y2 = size / 2 + (r + stroke / 1.2) * Math.sin(ang);
          return <line x1={x1} y1={y1} x2={x2} y2={y2} className="ring-soll" strokeWidth={3} strokeLinecap="round" />;
        })()}
      </svg>
      <div className="ring-c">{children}</div>
    </div>
  );
}

const COLORS = ['#3ee07f', '#ffd23f', '#ff8a00', '#4dabff', '#ff5a8a', '#b38cff'];

function confetti(canvas: HTMLCanvasElement, amount: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const dpr = window.devicePixelRatio || 1;
  const W = window.innerWidth, H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: amount }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.38,
    vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 13 - 5,
    s: 5 + Math.random() * 6, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
    c: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const start = performance.now();
  let raf = 0;
  const step = (t: number) => {
    const age = t - start;
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age / 2200);
      ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.6);
      ctx.restore();
    }
    if (age < 2200) raf = requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** Meilenstein-Feier: Konfetti + Badge in der Bildschirmmitte */
export function Celebrate({ ev, onDone }: { ev: Celebration & { id: number }; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const stop = ref.current && !reducedMotion() ? confetti(ref.current, ev.big ? 150 : 70) : () => {};
    const t = setTimeout(onDone, ev.big ? 2800 : 2000);
    return () => { stop(); clearTimeout(t); };
  }, [ev.id, ev.big, onDone]);
  return (
    <div className="celebrate" onClick={onDone} role="status" aria-live="polite">
      <canvas ref={ref} />
      <div className={`celebrate-card${ev.big ? ' big' : ''}`}>
        <b>{ev.title}</b>
        <span>{ev.text}</span>
      </div>
    </div>
  );
}

/** Schlichte Linien-Icons für die Tab-Leiste */
const ICONS: Record<string, ReactNode> = {
  heute: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  tag: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  monat: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  verlauf: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v4h4M12 7v5l3 2" /></>,
  einst: <><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>,
};
export const TabIcon = ({ id }: { id: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[id]}
  </svg>
);
