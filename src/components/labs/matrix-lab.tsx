"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";

interface MatrixPreset {
  name: string;
  a: number;
  b: number;
  c: number;
  d: number;
  note: string;
}

const PRESETS: MatrixPreset[] = [
  { name: "Rotate 30°", a: Math.cos(Math.PI / 6), b: -Math.sin(Math.PI / 6), c: Math.sin(Math.PI / 6), d: Math.cos(Math.PI / 6), note: "Orthogonal: preserves lengths and area (|det| = 1)." },
  { name: "Projection on x-axis", a: 1, b: 0, c: 0, d: 0, note: "Idempotent P² = P. Eigenvalues 1 and 0; rank 1; det 0." },
  { name: "Horizontal shear", a: 1, b: 1.2, c: 0, d: 1, note: "det = 1. Shear preserves area and has repeated eigenvalue 1, but is not diagonalizable." },
  { name: "Reflection over y = x", a: 0, b: 1, c: 1, d: 0, note: "Orthogonal involution: A² = I, det = −1, eigenvalues ±1." },
  { name: "Anisotropic scale", a: 1.8, b: 0, c: 0, d: 0.5, note: "Symmetric. Eigenvalues are the diagonal scales; det = 0.9." },
  { name: "Singular (rank 1)", a: 1, b: 2, c: 2, d: 4, note: "Rows are dependent: rank 1, det 0, null space is a line. Not invertible." },
];

const W = 320;
const CENTER = 160;
const SCALE = 46;

function apply(a: number, b: number, c: number, d: number, x: number, y: number) {
  return { x: a * x + b * y, y: c * x + d * y };
}

function toSvg(point: { x: number; y: number }) {
  return { x: CENTER + point.x * SCALE, y: CENTER - point.y * SCALE };
}

export function MatrixLab() {
  const [matrix, setMatrix] = useState({ a: 1.4, b: 0.6, c: 0.3, d: 1.1 });
  const [presetNote, setPresetNote] = useState("Drag the four entries and watch the unit square, basis vectors and unit circle transform.");

  const { a, b, c, d } = matrix;
  const det = a * d - b * c;
  const trace = a + d;
  const discriminant = trace * trace - 4 * det;
  const eigenvalues = discriminant >= 0
    ? [((trace + Math.sqrt(discriminant)) / 2).toFixed(2), ((trace - Math.sqrt(discriminant)) / 2).toFixed(2)]
    : null;
  const complexPart = (Math.sqrt(Math.max(0, -discriminant)) / 2).toFixed(2);
  const rank = Math.abs(det) < 1e-6 ? (Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d) < 1e-6 ? 0 : 1) : 2;
  const symmetric = Math.abs(b - c) < 1e-6;
  const idempotent = Math.abs(a * a + b * c - a) < 0.02 && Math.abs(a * b + b * d - b) < 0.02 && Math.abs(c * a + d * c - c) < 0.02 && Math.abs(c * b + d * d - d) < 0.02;
  const orthogonal = Math.abs(a * a + c * c - 1) < 0.03 && Math.abs(b * b + d * d - 1) < 0.03 && Math.abs(a * b + c * d) < 0.03;

  const corners = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 },
  ].map((point) => apply(a, b, c, d, point.x, point.y));
  const squarePath = corners.map((point, index) => {
    const svg = toSvg(point);
    return `${index === 0 ? "M" : "L"}${svg.x.toFixed(1)},${svg.y.toFixed(1)}`;
  }).join(" ") + " Z";

  const circlePath = Array.from({ length: 49 }, (_, index) => {
    const angle = (index / 48) * Math.PI * 2;
    const point = apply(a, b, c, d, Math.cos(angle), Math.sin(angle));
    const svg = toSvg(point);
    return `${index === 0 ? "M" : "L"}${svg.x.toFixed(1)},${svg.y.toFixed(1)}`;
  }).join(" ");

  const e1 = toSvg(apply(a, b, c, d, 1, 0));
  const e2 = toSvg(apply(a, b, c, d, 0, 1));

  const eigenDirections = (() => {
    if (!eigenvalues) return [];
    const vectors: Array<{ x: number; y: number; label: string }> = [];
    for (const value of [Number(eigenvalues[0]), Number(eigenvalues[1])]) {
      let vx = b;
      let vy = value - a;
      if (Math.abs(vx) + Math.abs(vy) < 1e-6) {
        vx = value - d;
        vy = c;
      }
      const length = Math.hypot(vx, vy);
      if (length > 1e-6) vectors.push({ x: vx / length, y: vy / length, label: value.toFixed(2) });
    }
    return vectors;
  })();

  function update(key: "a" | "b" | "c" | "d", value: number) {
    setMatrix((previous) => ({ ...previous, [key]: value }));
    setPresetNote("Custom matrix. Check det, trace, eigenvalues and rank live.");
  }

  function applyPreset(preset: MatrixPreset) {
    setMatrix({ a: Number(preset.a.toFixed(3)), b: Number(preset.b.toFixed(3)), c: Number(preset.c.toFixed(3)), d: Number(preset.d.toFixed(3)) });
    setPresetNote(preset.note);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((preset) => (
          <button key={preset.name} className="chip" onClick={() => applyPreset(preset)}>{preset.name}</button>
        ))}
        <button className="button button-ghost button-sm" onClick={() => { setMatrix({ a: 1, b: 0, c: 0, d: 1 }); setPresetNote("Identity: leaves every vector fixed."); }}><RotateCcw size={12} /> Identity</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <svg viewBox={`0 0 ${W} ${W}`} className="h-auto w-full max-w-[340px] rounded-xl border bg-canvas" role="img" aria-label="2D linear transformation of the unit square and circle">
          <defs>
            <pattern id="la-grid" width={SCALE} height={SCALE} patternUnits="userSpaceOnUse">
              <path d={`M ${SCALE} 0 L 0 0 0 ${SCALE}`} fill="none" stroke="var(--line)" strokeWidth="0.7" />
            </pattern>
          </defs>
          <rect width={W} height={W} fill="url(#la-grid)" />
          <line x1="0" y1={CENTER} x2={W} y2={CENTER} stroke="var(--line-strong)" />
          <line x1={CENTER} y1="0" x2={CENTER} y2={W} stroke="var(--line-strong)" />
          <rect x={CENTER} y={CENTER - SCALE} width={SCALE} height={SCALE} fill="none" stroke="var(--faint)" strokeDasharray="3 3" />
          <path d={squarePath} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.8" />
          <path d={circlePath} fill="none" stroke="var(--math)" strokeWidth="1.6" strokeDasharray="4 3" />
          <line x1={CENTER} y1={CENTER} x2={e1.x} y2={e1.y} stroke="var(--danger)" strokeWidth="2.4" markerEnd="url(#la-arrow-r)" />
          <line x1={CENTER} y1={CENTER} x2={e2.x} y2={e2.y} stroke="var(--sage)" strokeWidth="2.4" markerEnd="url(#la-arrow-g)" />
          <defs>
            <marker id="la-arrow-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--danger)" /></marker>
            <marker id="la-arrow-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--sage)" /></marker>
          </defs>
          {eigenDirections.map((vector, index) => {
            const reach = toSvg({ x: vector.x * 2.6, y: vector.y * 2.6 });
            const back = toSvg({ x: -vector.x * 2.6, y: -vector.y * 2.6 });
            return <line key={index} x1={back.x} y1={back.y} x2={reach.x} y2={reach.y} stroke="var(--amber)" strokeWidth="1.2" strokeDasharray="6 4" opacity="0.85" />;
          })}
          <text x="10" y="18" fontSize="9" fill="var(--muted)">teal = A(unit square) · dashed = A(unit circle)</text>
          <text x="10" y={W - 10} fontSize="9" fill="var(--muted)">red = A·e₁ · green = A·e₂ · amber = eigen-directions</text>
        </svg>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {([
              ["a", a, "A₁₁"], ["b", b, "A₁₂"], ["c", c, "A₂₁"], ["d", d, "A₂₂"],
            ] as const).map(([key, value, label]) => (
              <label key={key} className="block text-[11px]">
                <span className="field-label">{label} = {value.toFixed(2)}</span>
                <input type="range" min={-2} max={2} step={0.05} value={value} onChange={(event) => update(key, Number(event.target.value))} aria-label={`Matrix entry ${label}`} />
              </label>
            ))}
          </div>

          <div className="sunken overflow-hidden">
            <div className="grid grid-cols-2 gap-px bg-line text-center">
              <div className="bg-surface-2 px-3 py-2"><span className="num block font-mono text-sm">{a.toFixed(2)}</span><span className="text-[9px] text-muted">a</span></div>
              <div className="bg-surface-2 px-3 py-2"><span className="num block font-mono text-sm">{b.toFixed(2)}</span><span className="text-[9px] text-muted">b</span></div>
              <div className="bg-surface-2 px-3 py-2"><span className="num block font-mono text-sm">{c.toFixed(2)}</span><span className="text-[9px] text-muted">c</span></div>
              <div className="bg-surface-2 px-3 py-2"><span className="num block font-mono text-sm">{d.toFixed(2)}</span><span className="text-[9px] text-muted">d</span></div>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="sunken px-3 py-2.5"><span className="eyebrow">Determinant</span><p className="num mt-1 font-mono text-sm">{det.toFixed(3)}</p><p className="mt-0.5 text-[10px] text-muted">Area scale = |det| = {Math.abs(det).toFixed(3)}</p></div>
            <div className="sunken px-3 py-2.5"><span className="eyebrow">Trace</span><p className="num mt-1 font-mono text-sm">{trace.toFixed(3)}</p><p className="mt-0.5 text-[10px] text-muted">Sum of eigenvalues</p></div>
            <div className="sunken px-3 py-2.5">
              <span className="eyebrow">Eigenvalues</span>
              <p className="num mt-1 font-mono text-sm">{eigenvalues ? `λ = ${eigenvalues[0]}, ${eigenvalues[1]}` : `λ = ${(trace / 2).toFixed(2)} ± ${complexPart}i`}</p>
              <p className="mt-0.5 text-[10px] text-muted">For 2×2: λ² − tr·λ + det = 0</p>
            </div>
            <div className="sunken px-3 py-2.5">
              <span className="eyebrow">Structure</span>
              <p className="mt-1 text-[12px] font-medium">Rank {rank}{symmetric ? " · symmetric" : ""}{orthogonal ? " · orthogonal" : ""}{idempotent ? " · idempotent" : ""}</p>
              <p className="mt-0.5 text-[10px] text-muted">{rank < 2 ? "Kernel is non-trivial; columns are dependent." : "Invertible: A⁻¹ = 1/det · adj(A)."}</p>
            </div>
          </div>

          <p className="callout text-[11.5px] leading-relaxed text-muted">{presetNote}</p>
        </div>
      </div>
    </div>
  );
}
