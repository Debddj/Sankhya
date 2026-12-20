"use client";
import { useMemo, useState } from "react";

interface FunctionSpec {
  id: string;
  label: string;
  f: (x: number) => number;
  domain: [number, number];
  note: string;
}

const FUNCTIONS: FunctionSpec[] = [
  { id: "sin", label: "sin(x)", f: Math.sin, domain: [-3.2, 3.2], note: "Infinitely differentiable; Taylor polynomial alternates terms." },
  { id: "cubic", label: "x³ − 3x", f: (x) => x ** 3 - 3 * x, domain: [-2.4, 2.4], note: "Stationary points at x = ±1: local max at −1, local min at +1." },
  { id: "gaussian", label: "e^(−x²)", f: (x) => Math.exp(-x * x), domain: [-2.6, 2.6], note: "Global maximum at x = 0; second derivative −2 there." },
  { id: "log", label: "ln(1 + x)", f: (x) => Math.log(1 + x), domain: [-0.92, 2.6], note: "Domain x > −1. Taylor series converges only for −1 < x ≤ 1." },
  { id: "geometric", label: "1 / (1 − x)", f: (x) => 1 / (1 - x), domain: [-2.4, 0.9], note: "Geometric series; radius of convergence 1 around x = 0." },
];

function dividedDiffCoefficients(f: (x: number) => number, order: number, center = 0) {
  const step = 0.08;
  const xs = Array.from({ length: order + 1 }, (_, index) => center + index * step);
  const table = xs.map((x) => f(x));
  const coefs: number[] = [];
  for (let j = 0; j <= order; j++) {
    for (let i = order; i >= j; i--) {
      const denominator = xs[i]! - xs[i - j]!;
      table[i] = denominator === 0 ? 0 : (table[i]! - table[i - 1]!) / denominator;
    }
    coefs.push(table[j]!);
  }
  return { coefs, xs };
}

function evalNewton(coefficients: number[], xs: number[], x: number) {
  let result = 0;
  for (let index = coefficients.length - 1; index >= 0; index--) {
    result = result * (x - (xs[index] ?? 0)) + (coefficients[index] ?? 0);
  }
  return result;
}

const W = 400;
const H = 230;
const PAD = { left: 34, right: 14, top: 14, bottom: 26 };

export function CalculusLab() {
  const [fnId, setFnId] = useState("cubic");
  const [order, setOrder] = useState(3);
  const [x0, setX0] = useState(0.8);
  const spec = FUNCTIONS.find((entry) => entry.id === fnId) ?? FUNCTIONS[0]!;

  const model = useMemo(() => {
    const { coefs, xs } = dividedDiffCoefficients(spec.f, order);
    const taylor = (x: number) => evalNewton(coefs, xs, x);
    const [domainMin, domainMax] = spec.domain;
    const yMinBound = -4;
    const yMaxBound = 4;
    const clampY = (value: number) => Math.max(yMinBound, Math.min(yMaxBound, value));
    const sample = (fn: (x: number) => number, steps = 140) => Array.from({ length: steps + 1 }, (_, index) => {
      const x = domainMin + ((domainMax - domainMin) * index) / steps;
      const y = fn(x);
      return { x, y: Number.isFinite(y) ? clampY(y) : Number.NaN };
    });
    const trueCurve = sample(spec.f);
    const taylorCurve = sample(taylor);

    const h = 1e-3;
    const d1 = (spec.f(x0 + h) - spec.f(x0 - h)) / (2 * h);
    const d2 = (spec.f(x0 + h) - 2 * spec.f(x0) + spec.f(x0 - h)) / (h * h);
    const y0 = spec.f(x0);
    const t0 = taylor(x0);

    const stationary: Array<{ x: number; kind: string; y: number }> = [];
    for (let x = domainMin; x <= domainMax; x += 0.01) {
      const before = (spec.f(x - 0.02) - spec.f(x - 0.04)) / 0.02;
      const after = (spec.f(x + 0.04) - spec.f(x + 0.02)) / 0.02;
      if (before * after < 0) {
        const centerSecond = (spec.f(x + 0.02) - 2 * spec.f(x) + spec.f(x - 0.02)) / 0.0004;
        const kind = centerSecond > 0 ? "local min" : centerSecond < 0 ? "local max" : "inflection?";
        const last = stationary.at(-1);
        if (!last || Math.abs(last.x - x) > 0.06) stationary.push({ x, kind, y: spec.f(x) });
      }
    }
    return { coefs, xs, taylor, trueCurve, taylorCurve, d1, d2, y0, t0, stationary };
  }, [spec, order, x0]);

  const [domainMin, domainMax] = spec.domain;
  const yMin = -4;
  const yMax = 4;
  const mapX = (x: number) => PAD.left + ((x - domainMin) / (domainMax - domainMin)) * (W - PAD.left - PAD.right);
  const mapY = (y: number) => PAD.top + ((yMax - y) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const pathFor = (points: Array<{ x: number; y: number }>) => {
    let started = false;
    const commands: string[] = [];
    for (const point of points) {
      if (!Number.isFinite(point.y)) { started = false; continue; }
      commands.push(`${started ? "L" : "M"}${mapX(point.x).toFixed(1)},${mapY(point.y).toFixed(1)}`);
      started = true;
    }
    return commands.join(" ");
  };

  const tangentSlope = model.d1;
  const tangentLine = [
    { x: domainMin, y: model.y0 + tangentSlope * (domainMin - x0) },
    { x: domainMax, y: model.y0 + tangentSlope * (domainMax - x0) },
  ];
  const errorValue = Number.isFinite(model.y0) ? Math.abs(model.y0 - model.t0) : Number.NaN;
  const nearStationary = Math.abs(model.d1) < 0.12;
  const classification = nearStationary
    ? model.d2 > 0.1 ? "Local minimum (f′ = 0, f″ > 0)" : model.d2 < -0.1 ? "Local maximum (f′ = 0, f″ < 0)" : "Degenerate stationary point (f″ ≈ 0) — check higher derivatives"
    : model.d1 > 0 ? "Increasing here (f′ > 0)" : "Decreasing here (f′ < 0)";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {FUNCTIONS.map((entry) => (
          <button key={entry.id} className="chip" data-active={fnId === entry.id} onClick={() => { setFnId(entry.id); setX0(entry.id === "log" ? 0.4 : entry.id === "geometric" ? 0.4 : 0.8); }}>{entry.label}</button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl border bg-canvas" role="img" aria-label="Function plot with Taylor polynomial and tangent line">
          <line x1={PAD.left} y1={mapY(0)} x2={W - PAD.right} y2={mapY(0)} stroke="var(--line-strong)" />
          <line x1={mapX(0)} y1={PAD.top} x2={mapX(0)} y2={H - PAD.bottom} stroke="var(--line-strong)" />
          <path d={pathFor(model.trueCurve)} fill="none" stroke="var(--ink)" strokeWidth="2" />
          <path d={pathFor(model.taylorCurve)} fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeDasharray="5 3" />
          <line x1={mapX(tangentLine[0]!.x)} y1={mapY(tangentLine[0]!.y)} x2={mapX(tangentLine[1]!.x)} y2={mapY(tangentLine[1]!.y)} stroke="var(--amber)" strokeWidth="1.4" />
          <line x1={mapX(x0)} y1={PAD.top} x2={mapX(x0)} y2={H - PAD.bottom} stroke="var(--line)" strokeDasharray="2 3" />
          <circle cx={mapX(x0)} cy={mapY(Math.max(yMin, Math.min(yMax, model.y0)))} r="4.5" fill="var(--ink)" />
          <circle cx={mapX(x0)} cy={mapY(Math.max(yMin, Math.min(yMax, model.t0)))} r="4" fill="var(--accent)" />
          {model.stationary.map((point) => (
            <circle key={point.x.toFixed(2)} cx={mapX(point.x)} cy={mapY(Math.max(yMin, Math.min(yMax, point.y)))} r="3.4" fill="none" stroke="var(--amber)" strokeWidth="1.6" />
          ))}
          <text x={PAD.left} y={H - 7} fontSize="8.5" fill="var(--muted)">black = f(x) · teal dashed = Taylor T{order}(x) · amber = tangent / stationary points</text>
        </svg>

        <div className="space-y-3">
          <label className="block text-[11px]"><span className="field-label">Taylor degree n = {order}</span><input type="range" min={1} max={6} step={1} value={order} onChange={(event) => setOrder(Number(event.target.value))} /></label>
          <label className="block text-[11px]"><span className="field-label">Evaluation point x₀ = {x0.toFixed(2)}</span><input type="range" min={domainMin + 0.05} max={domainMax - 0.05} step={0.01} value={x0} onChange={(event) => setX0(Number(event.target.value))} /></label>
          <div className="sunken space-y-1.5 px-3 py-2.5 font-mono text-[11px]">
            <p><span className="text-muted">f(x₀)</span> = {model.y0.toFixed(4)}</p>
            <p><span className="text-muted">T{order}(x₀)</span> = {model.t0.toFixed(4)}</p>
            <p className="text-accent">|error| = {Number.isFinite(errorValue) ? errorValue.toFixed(4) : "—"}</p>
            <p><span className="text-muted">f′(x₀)</span> = {model.d1.toFixed(4)}</p>
            <p><span className="text-muted">f″(x₀)</span> = {model.d2.toFixed(4)}</p>
            <p className="text-[10px] text-muted">curvature κ ≈ {Math.abs(model.d2) / (1 + model.d1 ** 2) ** 1.5}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="sunken px-3 py-2.5"><span className="eyebrow">Stationary point readout</span><p className="mt-1 text-[11.5px] font-medium">{classification}</p><p className="mt-0.5 text-[10.5px] text-muted">{spec.note}</p></div>
        <div className="sunken px-3 py-2.5">
          <span className="eyebrow">Stationary points detected</span>
          {model.stationary.length === 0 ? <p className="mt-1 text-[11px] text-muted">No stationary point on this domain.</p> : (
            <p className="num mt-1 font-mono text-[11px]">{model.stationary.map((point) => `x ≈ ${point.x.toFixed(2)} (${point.kind}, f ≈ ${point.y.toFixed(2)})`).join(" · ")}</p>
          )}
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted">
        Lower degree → smaller region where Tₙ hugs f(x); raise the degree and watch the match widen until the radius of convergence bites. Taylor coefficients are computed live from divided differences around 0: cₖ ≈ f⁽ᵏ⁾(0)/k!.
      </p>
    </div>
  );
}
