"use client";
import { useMemo, useState } from "react";
import { Dices, RefreshCw } from "lucide-react";

type Dist = "binomial" | "poisson" | "exponential" | "normal";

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

function exponentialSample(next: () => number, lambda: number) {
  return -Math.log(Math.max(1e-9, 1 - next())) / lambda;
}

function normalPdf(x: number, mean = 0, sd = 1) {
  return Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
}

function factorial(n: number) {
  let result = 1;
  for (let index = 2; index <= n; index++) result *= index;
  return result;
}

interface BarDatum {
  x: number;
  p: number;
}

function discreteBars(dist: Dist, p1: number, p2: number): BarDatum[] {
  if (dist === "poisson") {
    const lambda = p1;
    const max = Math.max(8, Math.ceil(lambda + 4 * Math.sqrt(lambda)));
    return Array.from({ length: max + 1 }, (_, k) => ({
      x: k,
      p: Math.exp(-lambda) * lambda ** k / factorial(k),
    }));
  }
  const n = Math.round(p1);
  const p = p2;
  return Array.from({ length: n + 1 }, (_, k) => ({
    x: k,
    p: p === 0 || p === 1
      ? (p === 1 && k === n) || (p === 0 && k === 0) ? 1 : 0
      : (factorial(n) / (factorial(k) * factorial(n - k))) * p ** k * (1 - p) ** (n - k),
  }));
}

function DistributionExplorer() {
  const [dist, setDist] = useState<Dist>("poisson");
  const [p1, setP1] = useState(3);
  const [p2, setP2] = useState(0.4);
  const [mu, setMu] = useState(0);
  const [sigma, setSigma] = useState(1);

  const axis = useMemo(
    () => (dist === "normal"
      ? { min: mu - 3.6 * sigma, max: mu + 3.6 * sigma }
      : dist === "exponential"
        ? { min: 0, max: Math.max(2, 6 / p1) }
        : null),
    [dist, mu, sigma, p1],
  );

  const bars = dist === "poisson" || dist === "binomial"
    ? discreteBars(dist, Math.min(20, Math.max(2, Math.round(p1))), p2)
    : [];
  const maxBar = Math.max(0.001, ...bars.map((bar) => bar.p));

  const curve = useMemo(() => {
    if (!axis) return [];
    const points: Array<{ x: number; y: number }> = [];
    const steps = 96;
    for (let index = 0; index <= steps; index++) {
      const x = axis.min + ((axis.max - axis.min) * index) / steps;
      const y = dist === "exponential"
        ? p1 * Math.exp(-p1 * x)
        : normalPdf(x, mu, sigma);
      points.push({ x, y });
    }
    return points;
  }, [axis, dist, mu, p1, sigma]);
  const maxCurve = Math.max(0.001, ...curve.map((point) => point.y));

  const stats = (() => {
    if (dist === "poisson") return { mean: p1, variance: p1, note: "Discrete · rare independent arrivals" };
    if (dist === "binomial") {
      const n = Math.min(20, Math.max(2, Math.round(p1)));
      return { mean: n * p2, variance: n * p2 * (1 - p2), note: "Discrete · n independent Bernoulli trials" };
    }
    if (dist === "exponential") return { mean: 1 / p1, variance: 1 / (p1 * p1), note: "Continuous · memoryless waiting time" };
    return { mean: mu, variance: sigma * sigma, note: "Continuous · symmetric bell curve" };
  })();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(["poisson", "binomial", "exponential", "normal"] as const).map((option) => (
          <button key={option} className="chip" data-active={dist === option} onClick={() => setDist(option)}>
            {option === "poisson" ? "Poisson(λ)" : option === "binomial" ? "Binomial(n, p)" : option === "exponential" ? "Exponential(λ)" : "Normal(μ, σ)"}
          </button>
        ))}
      </div>

      <svg viewBox="0 0 360 170" className="h-[190px] w-full rounded-xl border bg-canvas" role="img" aria-label={`${dist} probability plot`}>
        <line x1="34" y1="140" x2="346" y2="140" stroke="var(--line-strong)" />
        <line x1="34" y1="16" x2="34" y2="140" stroke="var(--line-strong)" />
        {bars.map((bar, index) => {
          const width = Math.max(3, Math.min(26, 300 / bars.length - 3));
          const x = 40 + (index + 0.5) * (300 / Math.max(1, bars.length)) - width / 2;
          const height = (bar.p / maxBar) * 108;
          return (
            <g key={bar.x}>
              <rect x={x} y={140 - height} width={width} height={height} rx="2.5" fill="var(--accent)" opacity="0.82" />
              {(bars.length <= 14 || index % Math.ceil(bars.length / 10) === 0) && (
                <text x={x + width / 2} y="154" textAnchor="middle" fontSize="8.5" fill="var(--muted)">{bar.x}</text>
              )}
            </g>
          );
        })}
        {curve.length > 0 && (
          <path
            d={curve.map((point, index) => {
              const x = 40 + ((point.x - (axis?.min ?? 0)) / Math.max(1e-9, (axis?.max ?? 1) - (axis?.min ?? 0))) * 300;
              const y = 140 - (point.y / maxCurve) * 108;
              return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
            }).join(" ")}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.2"
          />
        )}
        <text x="34" y="12" fontSize="8.5" fill="var(--muted)">{dist === "poisson" || dist === "binomial" ? "P(X = k)" : "density f(x)"}</text>
      </svg>

      <div className="grid gap-3 sm:grid-cols-2">
        {dist === "binomial" && (
          <>
            <label className="block text-[11px]"><span className="field-label">Trials n = {Math.min(20, Math.max(2, Math.round(p1)))}</span><input type="range" min={2} max={20} step={1} value={Math.min(20, Math.max(2, Math.round(p1)))} onChange={(event) => setP1(Number(event.target.value))} /></label>
            <label className="block text-[11px]"><span className="field-label">Success probability p = {p2.toFixed(2)}</span><input type="range" min={0.05} max={0.95} step={0.05} value={p2} onChange={(event) => setP2(Number(event.target.value))} /></label>
          </>
        )}
        {dist === "poisson" && (
          <label className="block text-[11px]"><span className="field-label">Rate λ = {p1.toFixed(1)}</span><input type="range" min={0.5} max={12} step={0.5} value={p1} onChange={(event) => setP1(Number(event.target.value))} /></label>
        )}
        {dist === "exponential" && (
          <label className="block text-[11px]"><span className="field-label">Rate λ = {p1.toFixed(1)}</span><input type="range" min={0.3} max={3} step={0.1} value={p1} onChange={(event) => setP1(Number(event.target.value))} /></label>
        )}
        {dist === "normal" && (
          <>
            <label className="block text-[11px]"><span className="field-label">Mean μ = {mu.toFixed(1)}</span><input type="range" min={-4} max={4} step={0.2} value={mu} onChange={(event) => setMu(Number(event.target.value))} /></label>
            <label className="block text-[11px]"><span className="field-label">Std deviation σ = {sigma.toFixed(1)}</span><input type="range" min={0.3} max={3} step={0.1} value={sigma} onChange={(event) => setSigma(Number(event.target.value))} /></label>
          </>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="sunken px-3 py-2.5"><span className="eyebrow">Mean E[X]</span><p className="num mt-1 font-mono text-sm">{stats.mean.toFixed(2)}</p></div>
        <div className="sunken px-3 py-2.5"><span className="eyebrow">Variance</span><p className="num mt-1 font-mono text-sm">{stats.variance.toFixed(2)}</p></div>
        <div className="sunken px-3 py-2.5"><span className="eyebrow">GATE note</span><p className="mt-1 text-[10.5px] leading-snug text-muted">{stats.note}. {dist === "poisson" ? "Poisson is discrete — never classify it with the continuous PDFs." : ""}</p></div>
      </div>
    </div>
  );
}

function CltSimulator() {
  const [population, setPopulation] = useState<"exponential" | "uniform" | "bernoulli">("exponential");
  const [sampleSize, setSampleSize] = useState(5);
  const [trials, setTrials] = useState(600);
  const [seed, setSeed] = useState(7);

  const simulation = useMemo(() => {
    const next = mulberry32(seed * 9973 + sampleSize * 31 + trials);
    const means: number[] = [];
    for (let trial = 0; trial < trials; trial++) {
      let sum = 0;
      for (let index = 0; index < sampleSize; index++) {
        if (population === "exponential") sum += exponentialSample(next, 1);
        else if (population === "uniform") sum += next();
        else sum += next() < 0.15 ? 1 : 0;
      }
      means.push(sum / sampleSize);
    }
    const popMean = population === "exponential" ? 1 : population === "uniform" ? 0.5 : 0.15;
    const popSd = population === "exponential" ? 1 : population === "uniform" ? Math.sqrt(1 / 12) : Math.sqrt(0.15 * 0.85);
    const se = popSd / Math.sqrt(sampleSize);
    const mean = means.reduce((sum, value) => sum + value, 0) / Math.max(1, means.length);
    const empiricalSd = Math.sqrt(means.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, means.length));
    const min = Math.min(...means, popMean - 4 * se);
    const max = Math.max(...means, popMean + 4 * se);
    const span = Math.max(1e-6, max - min);
    const bins = 26;
    const counts = Array.from({ length: bins }, () => 0);
    for (const value of means) {
      const bin = Math.min(bins - 1, Math.max(0, Math.floor(((value - min) / span) * bins)));
      counts[bin] = (counts[bin] ?? 0) + 1;
    }
    const maxCount = Math.max(1, ...counts);
    const curve = Array.from({ length: 80 }, (_, index) => {
      const x = min + (span * index) / 79;
      return { x, y: normalPdf(x, popMean, se) };
    });
    const maxCurve = Math.max(...curve.map((point) => point.y));
    return { means, popMean, popSd, se, empiricalSd, min, max, bins, counts, maxCount, curve, maxCurve };
  }, [population, sampleSize, trials, seed]);

  const W = 360;
  const H = 180;
  const left = 34;
  const bottom = 150;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(["exponential", "uniform", "bernoulli"] as const).map((option) => (
            <button key={option} className="chip" data-active={population === option} onClick={() => setPopulation(option)}>
              {option === "exponential" ? "Skewed: Exp(1)" : option === "uniform" ? "Flat: U(0,1)" : "Binary: Bernoulli(0.15)"}
            </button>
          ))}
        </div>
        <button className="button button-outline button-sm" onClick={() => setSeed((value) => value + 1)}><RefreshCw size={12} /> Resample</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[11px]"><span className="field-label">Sample size n = {sampleSize}</span><input type="range" min={1} max={60} step={1} value={sampleSize} onChange={(event) => setSampleSize(Number(event.target.value))} /></label>
        <label className="block text-[11px]"><span className="field-label">Simulated samples = {trials}</span><input type="range" min={100} max={2000} step={100} value={trials} onChange={(event) => setTrials(Number(event.target.value))} /></label>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-[210px] w-full rounded-xl border bg-canvas" role="img" aria-label="Sampling distribution of the sample mean with normal overlay">
        <line x1={left} y1={bottom} x2={W - 12} y2={bottom} stroke="var(--line-strong)" />
        {simulation.counts.map((count, index) => {
          const barWidth = (W - left - 20) / simulation.bins;
          const height = (count / simulation.maxCount) * 112;
          return (
            <rect key={index} x={left + index * barWidth + 1} y={bottom - height} width={Math.max(1, barWidth - 2)} height={height} fill="var(--math)" opacity="0.55" rx="1.5" />
          );
        })}
        <path
          d={simulation.curve.map((point, index) => {
            const x = left + ((point.x - simulation.min) / (simulation.max - simulation.min)) * (W - left - 20);
            const y = bottom - (point.y / simulation.maxCurve) * 116;
            return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(" ")}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.2"
        />
        <line x1={left + ((simulation.popMean - simulation.min) / (simulation.max - simulation.min)) * (W - left - 20)} y1="20" x2={left + ((simulation.popMean - simulation.min) / (simulation.max - simulation.min)) * (W - left - 20)} y2={bottom} stroke="var(--amber)" strokeDasharray="3 3" />
        <text x={W - 16} y="14" textAnchor="end" fontSize="8.5" fill="var(--muted)">Histogram = simulated X̄ · teal curve = Normal(μ, σ/√n)</text>
      </svg>

      <div className="grid gap-2 sm:grid-cols-4">
        <div className="sunken px-3 py-2"><span className="eyebrow">Population μ</span><p className="num mt-1 font-mono text-[13px]">{simulation.popMean.toFixed(3)}</p></div>
        <div className="sunken px-3 py-2"><span className="eyebrow">Observed mean</span><p className="num mt-1 font-mono text-[13px]">{(simulation.means.reduce((sum, value) => sum + value, 0) / Math.max(1, simulation.means.length)).toFixed(3)}</p></div>
        <div className="sunken px-3 py-2"><span className="eyebrow">Std error σ/√n</span><p className="num mt-1 font-mono text-[13px] text-accent">{simulation.se.toFixed(3)}</p></div>
        <div className="sunken px-3 py-2"><span className="eyebrow">Observed SD of X̄</span><p className="num mt-1 font-mono text-[13px]">{simulation.empiricalSd.toFixed(3)}</p></div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted">
        Increase sample size <span className="font-medium text-ink">n</span>: the skewed or flat population of individual draws collapses into a bell-shaped sampling distribution of X̄ with standard deviation σ/√n. That is the CLT working — and the reason confidence intervals shrink with √n, not n.
      </p>
    </div>
  );
}

export function StatsLab() {
  const [view, setView] = useState<"distributions" | "clt">("distributions");
  return (
    <div className="space-y-4">
      <div className="seg" role="tablist" aria-label="Statistics lab mode">
        <button role="tab" aria-selected={view === "distributions"} data-active={view === "distributions"} className="seg-item" onClick={() => setView("distributions")}><Dices size={12} /> Distributions</button>
        <button role="tab" aria-selected={view === "clt"} data-active={view === "clt"} className="seg-item" onClick={() => setView("clt")}>CLT simulator</button>
      </div>
      {view === "distributions" ? <DistributionExplorer /> : <CltSimulator />}
    </div>
  );
}
