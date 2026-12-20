"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";

interface TraceStep {
  line: number;
  detail: string;
  stack: string[];
  variables: Array<[string, string]>;
  output?: string;
}

interface TraceSnippet {
  id: string;
  label: string;
  code: string[];
  steps: TraceStep[];
  complexity: string;
}

function buildFactorial(n: number): TraceStep[] {
  const steps: TraceStep[] = [];
  const stack: string[] = [];
  const outputs: string[] = [];
  const go = (value: number): number => {
    stack.push(`fact(${value})`);
    steps.push({
      line: 0, detail: `Call fact(${value}) — push frame onto the call stack.`,
      stack: [...stack], variables: [["n", String(value)]], output: outputs.join(" "),
    });
    if (value <= 1) {
      steps.push({
        line: 1, detail: `Base case: n = ${value} ≤ 1, so return 1 without another recursive call.`,
        stack: [...stack], variables: [["n", String(value)]], output: outputs.join(" "),
      });
    } else {
      steps.push({
        line: 3, detail: `Recursive case: evaluate fact(${value - 1}) first — the current frame stays paused.`,
        stack: [...stack], variables: [["n", String(value)]], output: outputs.join(" "),
      });
    }
    const result = value <= 1 ? 1 : value * go(value - 1);
    steps.push({
      line: 3, detail: `Return ${result} from fact(${value})${value > 1 ? ` = ${value} × ${result / value}` : ""} and pop its frame.`,
      stack: [...stack], variables: [["n", String(value)], ["return", String(result)]], output: outputs.join(" "),
    });
    stack.pop();
    if (stack.length === 0) {
      outputs.push(`fact(${n}) = ${result}`);
      steps.push({ line: 4, detail: `Top-level call finished with ${result}.`, stack: [], variables: [["return", String(result)]], output: outputs.join(" ") });
    }
    return result;
  };
  go(n);
  return steps;
}

function buildBinarySearch(arr: number[], target: number): TraceStep[] {
  const steps: TraceStep[] = [];
  let lo = 0;
  let hi = arr.length - 1;
  let mid = -1;
  const range = () => `[${lo}, ${hi}] → indices ${lo}..${hi}`;
  steps.push({ line: 0, detail: `Start with the whole sorted array; target = ${target}.`, stack: ["binary_search"], variables: [["lo", String(lo)], ["hi", String(hi)], ["range", range()]] });
  while (lo <= hi) {
    mid = Math.floor((lo + hi) / 2);
    steps.push({
      line: 2, detail: `Compute mid = (lo + hi) // 2 = (${lo} + ${hi}) // 2 = ${mid}, value ${arr[mid]}.`,
      stack: ["binary_search"], variables: [["lo", String(lo)], ["hi", String(hi)], ["mid", String(mid)], ["A[mid]", String(arr[mid])]],
    });
    if (arr[mid] === target) {
      steps.push({ line: 3, detail: `A[${mid}] = ${target}: found! Return index ${mid}.`, stack: ["binary_search"], variables: [["lo", String(lo)], ["hi", String(hi)], ["mid", String(mid)], ["return", String(mid)]], output: `index ${mid}` });
      return steps;
    }
    if (arr[mid]! < target) {
      steps.push({ line: 4, detail: `A[${mid}] = ${arr[mid]} < ${target}: discard the left half, set lo = mid + 1 = ${mid + 1}.`, stack: ["binary_search"], variables: [["lo", String(mid + 1)], ["hi", String(hi)], ["mid", String(mid)]] });
      lo = mid + 1;
    } else {
      steps.push({ line: 5, detail: `A[${mid}] = ${arr[mid]} > ${target}: discard the right half, set hi = mid − 1 = ${mid - 1}.`, stack: ["binary_search"], variables: [["lo", String(lo)], ["hi", String(mid - 1)], ["mid", String(mid)]] });
      hi = mid - 1;
    }
    steps.push({ line: 1, detail: `Loop check: lo = ${lo}, hi = ${hi} → ${lo <= hi ? "continue searching" : "interval is empty, stop"}. Remaining range ${lo <= hi ? range() : "∅"}.`, stack: ["binary_search"], variables: [["lo", String(lo)], ["hi", String(hi)], ["range", lo <= hi ? range() : "empty"]] });
  }
  steps.push({ line: 6, detail: `lo > hi: target ${target} is not present. Return −1.`, stack: ["binary_search"], variables: [["return", "-1"]], output: "-1" });
  return steps;
}

function buildBubbleSort(values: number[]): TraceStep[] {
  const arr = [...values];
  const n = arr.length;
  const steps: TraceStep[] = [];
  steps.push({ line: 0, detail: `Start with [${arr.join(", ")}].`, stack: ["bubble_sort"], variables: [["pass", "0"], ["array", `[${arr.join(", ")}]`]] });
  let swaps = 0;
  for (let pass = 0; pass < n - 1; pass++) {
    let changed = false;
    for (let j = 0; j < n - 1 - pass; j++) {
      const left = arr[j]!;
      const right = arr[j + 1]!;
      if (left > right) {
        arr[j] = right;
        arr[j + 1] = left;
        swaps += 1;
        changed = true;
        steps.push({
          line: 4, detail: `Pass ${pass + 1}: compare A[${j}] = ${left} and A[${j + 1}] = ${right} → out of order, swap.`,
          stack: ["bubble_sort"], variables: [["pass", String(pass + 1)], ["j", String(j)], ["swaps", String(swaps)], ["array", `[${arr.join(", ")}]`]],
        });
      } else {
        steps.push({
          line: 3, detail: `Pass ${pass + 1}: compare A[${j}] = ${left} and A[${j + 1}] = ${right} → already ordered, no swap.`,
          stack: ["bubble_sort"], variables: [["pass", String(pass + 1)], ["j", String(j)], ["swaps", String(swaps)], ["array", `[${arr.join(", ")}]`]],
        });
      }
    }
    steps.push({ line: 5, detail: `End of pass ${pass + 1}: largest remaining element settled at index ${n - 1 - pass}.`, stack: ["bubble_sort"], variables: [["pass", String(pass + 1)], ["array", `[${arr.join(", ")}]`]] });
    if (!changed) break;
  }
  steps.push({ line: 6, detail: `Sorted after ${swaps} swaps: [${arr.join(", ")}].`, stack: ["bubble_sort"], variables: [["array", `[${arr.join(", ")}]`]], output: `[${arr.join(", ")}]` });
  return steps;
}

const SNIPPETS: TraceSnippet[] = [
  {
    id: "factorial",
    label: "Recursion · factorial(4)",
    code: [
      "def fact(n):",
      "    if n <= 1:",
      "        return 1",
      "    return n * fact(n - 1)",
      "print(fact(4))",
    ],
    steps: buildFactorial(4),
    complexity: "Time O(n) · Space O(n) call stack. Each frame holds its own n.",
  },
  {
    id: "binary-search",
    label: "Binary search · target 23",
    code: [
      "def binary_search(A, target):",
      "    while lo <= hi:",
      "        mid = (lo + hi) // 2",
      "        if A[mid] == target: return mid",
      "        elif A[mid] < target: lo = mid + 1",
      "        else: hi = mid - 1",
      "    return -1",
    ],
    steps: buildBinarySearch([2, 5, 8, 12, 16, 23, 38, 56, 72, 91], 23),
    complexity: "Time O(log n) · Space O(1). Requires a sorted array — binary search on unsorted data is meaningless.",
  },
  {
    id: "bubble",
    label: "Bubble sort · [5, 1, 4, 2, 8]",
    code: [
      "def bubble_sort(A):",
      "    for i in range(len(A) - 1):",
      "        for j in range(len(A) - 1 - i):",
      "            if A[j] > A[j + 1]:",
      "                A[j], A[j + 1] = A[j + 1], A[j]",
      "        # early-exit if no swaps",
      "    return A",
    ],
    steps: buildBubbleSort([5, 1, 4, 2, 8]),
    complexity: "Time O(n²) worst/average, O(n) best with early exit · Space O(1) in-place, stable.",
  },
];

export function TracerLab() {
  const [snippetId, setSnippetId] = useState("binary-search");
  const [step, setStep] = useState(0);
  const snippet = SNIPPETS.find((entry) => entry.id === snippetId) ?? SNIPPETS[0]!;
  const current = snippet.steps[Math.min(step, snippet.steps.length - 1)] ?? snippet.steps[0]!;
  const progress = snippet.steps.length <= 1 ? 100 : (step / (snippet.steps.length - 1)) * 100;

  function choose(id: string) {
    setSnippetId(id);
    setStep(0);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {SNIPPETS.map((entry) => (
          <button key={entry.id} className="chip" data-active={snippetId === entry.id} onClick={() => choose(entry.id)}>{entry.label}</button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="code-block !p-0">
          <div className="flex items-center justify-between border-b px-3 py-2 text-[10px] uppercase tracking-[0.14em] text-muted">
            <span>Python · execution trace</span>
            <span className="num normal-case tracking-normal">line {current.line + 1}</span>
          </div>
          <div className="py-2 font-mono text-[12px] leading-[1.7]">
            {snippet.code.map((line, index) => (
              <div key={index} className={`flex px-3 ${index === current.line ? "bg-[var(--accent-soft)] text-ink" : "text-muted"}`}>
                <span className="w-6 shrink-0 select-none text-right text-faint">{index + 1}</span>
                <span className="ml-3 whitespace-pre">{line}</span>
                {index === current.line && <span className="ml-auto text-[9px] font-semibold uppercase tracking-wider text-accent">← now</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="sunken p-3">
            <p className="eyebrow">Call stack</p>
            {current.stack.length === 0 ? <p className="mt-2 text-[11px] text-muted">(empty — program finished)</p> : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {current.stack.map((frame, index) => (
                  <span key={`${frame}-${index}`} className={`badge ${index === current.stack.length - 1 ? "badge-accent" : ""}`}>{index === 0 ? "bottom · " : ""}{frame}</span>
                ))}
              </div>
            )}
          </div>
          <div className="sunken p-3">
            <p className="eyebrow">Local variables</p>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {current.variables.map(([name, value]) => (
                <div key={name} className="flex items-center justify-between gap-2 rounded-md border bg-surface px-2.5 py-1.5 font-mono text-[11px]">
                  <span className="text-muted">{name}</span>
                  <span className="truncate text-right font-semibold">{value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="callout callout-intuition text-[11.5px] leading-relaxed">{current.detail}</div>
        </div>
      </div>

      <div className="panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1.5">
          <button className="button button-outline button-sm" disabled={step === 0} onClick={() => setStep((value) => Math.max(0, value - 1))}><ChevronLeft size={13} /> Prev</button>
          <button className="button button-primary button-sm" disabled={step >= snippet.steps.length - 1} onClick={() => setStep((value) => Math.min(snippet.steps.length - 1, value + 1))}>Next step <ChevronRight size={13} /></button>
          <button className="button button-ghost button-sm" onClick={() => setStep(0)} aria-label="Reset trace"><RotateCcw size={12} /></button>
        </div>
        <input
          type="range" min={0} max={snippet.steps.length - 1} step={1} value={step}
          onChange={(event) => setStep(Number(event.target.value))}
          aria-label="Trace step"
          className="min-w-[140px] flex-1"
        />
        <span className="num whitespace-nowrap font-mono text-[10.5px] text-muted">step {step + 1} / {snippet.steps.length} · {Math.round(progress)}%</span>
      </div>

      <div className="sunken px-3 py-2.5 text-[11px] leading-relaxed text-muted">
        <span className="font-semibold text-ink">Complexity readout: </span>{snippet.complexity}
        {current.output && <span className="ml-2 rounded bg-[var(--sage-soft)] px-2 py-0.5 font-mono text-[10.5px] text-[color:var(--sage)]">output: {current.output}</span>}
      </div>
    </div>
  );
}
