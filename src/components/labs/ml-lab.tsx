"use client";
import { useMemo, useState } from "react";
import { Brain } from "lucide-react";

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(next: () => number) {
  const u = Math.max(1e-9, next());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
}

const truth = (x: number) => Math.sin(2 * Math.PI * x);

function fitPolynomial(xs: number[], ys: number[], degree: number, ridge = 1e-4): number[] | null {
  const m = degree + 1;
  const matrix: number[][] = Array.from({ length: m }, () => Array.from({ length: m + 1 }, () => 0));
  for (let row = 0; row < m; row++) {
    for (let col = 0; col < m; col++) {
      let sum = 0;
      for (const x of xs) sum += x ** (row + col);
      matrix[row]![col] = sum + (row === col && row > 0 ? ridge : 0);
    }
    let rhs = 0;
    for (let index = 0; index < xs.length; index++) rhs += ys[index]! * (xs[index]! ** row);
    matrix[row]![m] = rhs;
  }
  for (let pivot = 0; pivot < m; pivot++) {
    let best = pivot;
    for (let row = pivot + 1; row < m; row++) {
      if (Math.abs(matrix[row]![pivot] ?? 0) > Math.abs(matrix[best]![pivot] ?? 0)) best = row;
    }
    if (Math.abs(matrix[best]![pivot] ?? 0) < 1e-11) return null;
    [matrix[pivot], matrix[best]] = [matrix[best]!, matrix[pivot]!];
    const pivotValue = matrix[pivot]![pivot]!;
    for (let col = pivot; col <= m; col++) matrix[pivot]![col] = (matrix[pivot]![col] ?? 0) / pivotValue;
    for (let row = 0; row < m; row++) {
      if (row === pivot) continue;
      const factor = matrix[row]![pivot] ?? 0;
      for (let col = pivot; col <= m; col++) {
        matrix[row]![col] = (matrix[row]![col] ?? 0) - factor * (matrix[pivot]![col] ?? 0);
      }
    }
  }
  return matrix.map((row) => row[m] ?? 0);
}

function evalPolynomial(coefficients: number[], x: number) {
  let total = 0;
  for (let index = coefficients.length - 1; index >= 0; index--) total = total * x + (coefficients[index] ?? 0);
  return total;
}

const W = 400;
const H = 240;
const PAD = { left: 34, right: 14, top: 14, bottom: 26 };
const mapX = (x: number) => PAD.left + x * (W - PAD.left - PAD.right);
const mapY = (y: number) => PAD.top + ((1.8 - y) / 3.6) * (H - PAD.top - PAD.bottom);

function makeDataset(count: number, noise: number, seed: number) {
  const next = mulberry32(seed);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let index = 0; index < count; index++) {
    const x = count === 1 ? 0.5 : index / (count - 1);
    xs.push(x);
    ys.push(truth(x) + gaussian(next) * noise);
  }
  return { xs, ys };
}

export function MlLab() {
  const [degree, setDegree] = useState(3);
  const [trainCount, setTrainCount] = useState(18);
  const [noise, setNoise] = useState(0.22);

  const model = useMemo(() => {
    const dataset = makeDataset(trainCount, noise, 101);
    const coefficients = fitPolynomial(dataset.xs, dataset.ys, degree);
    const fit = (x: number) => (coefficients ? Math.max(-2.4, Math.min(2.4, evalPolynomial(coefficients, x))) : 0);

    const testSet = makeDataset(120, noise, 202);
    const trainMse = coefficients
      ? dataset.xs.reduce((sum, x, index) => sum + (evalPolynomial(coefficients, x) - dataset.ys[index]!) ** 2, 0) / dataset.xs.length
      : 1;
    const testMse = coefficients
      ? testSet.xs.reduce((sum, x, index) => sum + (evalPolynomial(coefficients, x) - testSet.ys[index]!) ** 2, 0) / testSet.xs.length
      : 1;

    // Bias-variance decomposition across resampled training sets.
    const grid = Array.from({ length: 40 }, (_, index) => 0.02 + (index / 39) * 0.96);
    const resamples = 28;
    const predictions: number[][] = [];
    for (let round = 0; round < resamples; round++) {
      const sample = makeDataset(trainCount, noise, 500 + round * 37);
      const coefs = fitPolynomial(sample.xs, sample.ys, degree);
      predictions.push(grid.map((x) => (coefs ? evalPolynomial(coefs, x) : 0)));
    }
    let biasSquared = 0;
    let variance = 0;
    for (let g = 0; g < grid.length; g++) {
      const values = predictions.map((row) => row[g] ?? 0);
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      const varianceAt = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
      biasSquared += (mean - truth(grid[g]!)) ** 2;
      variance += varianceAt;
    }
    biasSquared /= grid.length;
    variance /= grid.length;

    const fittedCurve = Array.from({ length: 121 }, (_, index) => {
      const x = index / 120;
      return { x, y: fit(x) };
    });
    const truthCurve = Array.from({ length: 121 }, (_, index) => {
      const x = index / 120;
      return { x, y: truth(x) };
    });
    const total = Math.max(1e-6, biasSquared + variance + noise * noise);
    return {
      dataset, coefficients, fit, fitError: coefficients === null, trainMse, testMse,
      biasSquared, variance, total, fittedCurve, truthCurve,
      edges: { min: Math.min(dataset.ys[0] ?? 0), max: Math.max(dataset.ys[0] ?? 0) },
    };
  }, [degree, trainCount, noise]);

  const gap = model.testMse - model.trainMse;
  const verdict = gap > 0.22
    ? { label: "Overfitting", tone: "text-[color:var(--danger)]", text: "Training error looks great but validation error is much worse: the polynomial memorised noise. Reduce degree or add data." }
    : model.trainMse > 0.35
      ? { label: "Underfitting", tone: "text-[color:var(--amber)]", text: "Both errors are high: the model is too rigid to capture the sine wave. Increase degree or add features." }
      : { label: "Balanced fit", tone: "text-[color:var(--sage)]", text: "Train and validation errors are close and low — the bias-variance trade-off is near its sweet spot." };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl border bg-canvas" role="img" aria-label="Polynomial regression fit compared to the true sine curve">
          <line x1={PAD.left} y1={mapY(0)} x2={W - PAD.right} y2={mapY(0)} stroke="var(--line-strong)" />
          <path d={model.truthCurve.map((point, index) => `${index === 0 ? "M" : "L"}${mapX(point.x).toFixed(1)},${mapY(point.y).toFixed(1)}`).join(" ")} fill="none" stroke="var(--muted)" strokeWidth="1.6" strokeDasharray="4 3" />
          {model.fittedCurve.every((point) => Number.isFinite(point.y)) && (
            <path d={model.fittedCurve.map((point, index) => `${index === 0 ? "M" : "L"}${mapX(point.x).toFixed(1)},${mapY(point.y).toFixed(1)}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2.2" />
          )}
          {model.dataset.xs.map((x, index) => (
            <circle key={index} cx={mapX(x)} cy={mapY(Math.max(-2.2, Math.min(2.2, model.dataset.ys[index] ?? 0)))} r="3.1" fill="var(--math)" opacity="0.85" />
          ))}
          <text x={PAD.left} y={H - 7} fontSize="8.5" fill="var(--muted)">dashed = true sin(2πx) · teal = fitted degree {degree} polynomial · dots = training sample</text>
        </svg>

        <div className="space-y-3">
          <label className="block text-[11px]"><span className="field-label">Polynomial degree d = {degree}</span><input type="range" min={1} max={8} step={1} value={degree} onChange={(event) => setDegree(Number(event.target.value))} /></label>
          <label className="block text-[11px]"><span className="field-label">Training points n = {trainCount}</span><input type="range" min={6} max={44} step={1} value={trainCount} onChange={(event) => setTrainCount(Number(event.target.value))} /></label>
          <label className="block text-[11px]"><span className="field-label">Noise σ = {noise.toFixed(2)}</span><input type="range" min={0} max={0.5} step={0.02} value={noise} onChange={(event) => setNoise(Number(event.target.value))} /></label>

          <div className="sunken space-y-1.5 px-3 py-2.5 font-mono text-[11px]">
            <p className="flex justify-between"><span className="text-muted">Training MSE</span><span>{model.trainMse.toFixed(4)}</span></p>
            <p className="flex justify-between"><span className="text-muted">Validation MSE</span><span>{model.testMse.toFixed(4)}</span></p>
            <p className="flex justify-between"><span className="text-muted">Generalisation gap</span><span className={gap > 0.22 ? "text-[color:var(--danger)]" : ""}>{gap.toFixed(4)}</span></p>
            <p className="flex justify-between border-t pt-1.5"><span className="text-muted">Bias²</span><span>{model.biasSquared.toFixed(4)}</span></p>
            <p className="flex justify-between"><span className="text-muted">Variance</span><span>{model.variance.toFixed(4)}</span></p>
          </div>
          <div className="callout callout-intuition text-[11px] leading-relaxed">
            <p className={`font-semibold ${verdict.tone}`}><Brain size={12} className="mr-1 inline" /> {verdict.label}</p>
            <p className="mt-1 text-muted">{verdict.text}</p>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-[10.5px] text-muted">
          <span className="font-semibold uppercase tracking-[0.1em]">Bias–variance decomposition (28 resampled training sets)</span>
          <span className="num font-mono">total ≈ {model.total.toFixed(4)}</span>
        </div>
        <div className="flex h-5 overflow-hidden rounded-full border bg-canvas" role="img" aria-label="Stacked bar of bias squared, variance and irreducible noise">
          {([
            ["Bias²", model.biasSquared, "var(--math)"],
            ["Variance", model.variance, "var(--accent)"],
            ["Irreducible noise σ²", noise * noise, "var(--faint)"],
          ] as const).map(([label, value, color]) => (
            <div key={label} title={`${label}: ${value.toFixed(4)}`} style={{ width: `${(value / model.total) * 100}%`, background: color }} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-muted">
          <span><span className="dot" style={{ background: "var(--math)" }} /> Bias² {model.biasSquared.toFixed(4)}</span>
          <span><span className="dot" style={{ background: "var(--accent)" }} /> Variance {model.variance.toFixed(4)}</span>
          <span><span className="dot" style={{ background: "var(--faint)" }} /> Noise σ² {(noise * noise).toFixed(4)}</span>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted">
        Push degree up with few noisy points: bias falls but variance explodes (the curve starts chasing individual dots). Add training points or lower the degree to pull validation error back down. Expected test error = Bias² + Variance + σ².
      </p>
    </div>
  );
}
