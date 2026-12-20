"use client";
import { cn } from "@/lib/utils";

export function ProgressBar({ value, className, tone = "accent", label }: { value: number; className?: string; tone?: "accent" | "sage" | "amber" | "danger" | "math" | "muted"; label?: string }) {
  const width = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const color = tone === "accent" ? "var(--accent)" : tone === "sage" ? "var(--sage)" : tone === "amber" ? "var(--amber)" : tone === "danger" ? "var(--danger)" : tone === "math" ? "var(--math)" : "var(--faint)";
  return (
    <div className={cn("progress-track", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)} aria-label={label}>
      <div className="progress-fill" style={{ width: `${width}%`, background: color }} />
    </div>
  );
}

export function Ring({ value, size = 44, stroke = 4, tone = "accent", children, label }: { value: number; size?: number; stroke?: number; tone?: "accent" | "sage" | "amber" | "danger" | "math" | "muted"; children?: React.ReactNode; label?: string }) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  const color = tone === "accent" ? "var(--accent)" : tone === "sage" ? "var(--sage)" : tone === "amber" ? "var(--amber)" : tone === "danger" ? "var(--danger)" : tone === "math" ? "var(--math)" : "var(--faint)";
  return (
    <span className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(clamped)} percent`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset .6s cubic-bezier(.22,1,.36,1)" }} />
      </svg>
      <span className="num absolute inset-0 grid place-items-center text-[10px] font-semibold">{children ?? Math.round(clamped)}</span>
    </span>
  );
}
