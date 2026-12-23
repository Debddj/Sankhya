"use client";
import { useState } from "react";
import { Calculator, X } from "lucide-react";
import { useUIStore } from "@/hooks/use-ui-store";
import {
  OPERATION_LABEL,
  backspace,
  binary,
  clearCalculator,
  closeParen,
  equals,
  expressionText,
  initialCalculator,
  inputConstant,
  inputDigit,
  memory,
  openParen,
  unary,
  type BinaryOp,
  type CalculatorOp,
  type CalculatorState,
  type MemoryOp,
} from "@/lib/calculator";

const FUNCTION_KEYS: CalculatorOp[] = [
  "sin", "cos", "tan", "asin",
  "acos", "atan", "sinh", "cosh",
  "tanh", "sqrt", "ln", "log",
  "exp", "10^x", "x^2", "x^3",
  "1/x", "n!", "abs", "neg",
];

const MAIN_KEYS = [
  ["(", ")", "DEL", "C"],
  ["7", "8", "9", "÷"],
  ["4", "5", "6", "×"],
  ["1", "2", "3", "−"],
  ["0", ".", "+", "="],
] as const;

const OPERATOR_MAP: Record<string, BinaryOp> = {
  "+": "+", "−": "-", "×": "*", "÷": "/",
};

function runningExpression(state: CalculatorState) {
  const tokens = state.editing ? state.tokens.slice(0, -1) : state.tokens;
  if (!tokens.length) return " ";
  if (tokens.length === 1 && tokens[0] === state.display) return " ";
  return expressionText({ ...state, tokens });
}

export function ScientificCalculator() {
  const { calculatorOpen, setCalculatorOpen } = useUIStore();
  const [state, setState] = useState<CalculatorState>(initialCalculator);
  if (!calculatorOpen) return null;

  const apply = (next: (current: CalculatorState) => CalculatorState) => setState(next);

  function pressMain(key: string) {
    if (key === "C") return apply(clearCalculator);
    if (key === "DEL") return apply(backspace);
    if (key === "(") return apply(openParen);
    if (key === ")") return apply(closeParen);
    if (key === "=") return apply(equals);
    const operator = OPERATOR_MAP[key];
    if (operator) return apply((current) => binary(current, operator));
    apply((current) => inputDigit(current, key));
  }

  return (
    <section
      aria-label="Scientific calculator"
      className="no-print fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-24px)] rounded-xl border bg-surface p-3 shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-semibold">
          <Calculator size={15} /> GATE calculator · algebraic
        </span>
        <button className="icon-button" onClick={() => setCalculatorOpen(false)} aria-label="Close calculator">
          <X size={16} />
        </button>
      </div>

      <div className="mt-2 rounded-lg border bg-canvas p-3 text-right">
        <div className="h-4 truncate font-mono text-[10px] text-muted">{runningExpression(state)}</div>
        <output aria-live="polite" className="block truncate font-mono text-2xl">
          {state.error ?? state.display}
        </output>
        <div className="mt-1 flex justify-between text-[9px] text-muted">
          <span>M = {state.memory}</span>
          <button
            onClick={() => setState((current) => ({ ...current, degrees: !current.degrees }))}
            className="font-semibold text-accent"
            aria-label="Toggle degrees or radians"
          >
            {state.degrees ? "DEG" : "RAD"}
          </button>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-5 gap-1">
        {(["MC", "MR", "MS", "M+", "M-"] as MemoryOp[]).map((key) => (
          <button
            key={key}
            className="rounded border py-1.5 font-mono text-[10px] hover:bg-elevated"
            onClick={() => apply((current) => memory(current, key))}
          >
            {key}
          </button>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-4 gap-1">
        {FUNCTION_KEYS.map((key) => (
          <button
            key={key}
            className="rounded border py-1.5 font-mono text-[10px] hover:bg-elevated"
            onClick={() => apply((current) => unary(current, key))}
          >
            {OPERATION_LABEL[key]}
          </button>
        ))}
        <button
          className="rounded border py-1.5 font-mono text-[10px] hover:bg-elevated"
          onClick={() => apply((current) => binary(current, "x^y"))}
        >
          xʸ
        </button>
        <button
          className="rounded border py-1.5 font-mono text-[10px] hover:bg-elevated"
          onClick={() => apply((current) => inputConstant(current, "pi"))}
        >
          π
        </button>
        <button
          className="rounded border py-1.5 font-mono text-[10px] hover:bg-elevated"
          onClick={() => apply((current) => inputConstant(current, "e"))}
        >
          e
        </button>
        <button
          className="rounded border py-1.5 font-mono text-[10px] hover:bg-elevated"
          onClick={() => apply((current) => unary(current, "e^x"))}
        >
          eˣ
        </button>
      </div>

      <div className="mt-1 grid grid-cols-4 gap-1">
        {MAIN_KEYS.flat().map((key) => (
          <button
            key={key}
            className={`rounded border py-2 font-mono text-xs hover:bg-elevated ${
              key === "=" ? "bg-[var(--accent-soft)] font-semibold text-accent" : ""
            }`}
            onClick={() => pressMain(key)}
          >
            {key}
          </button>
        ))}
      </div>

      <p className="mt-2 text-center text-[9px] leading-relaxed text-muted">
        Type expressions left-to-right with operator precedence. Functions apply to the displayed value; use ( ) and =.
      </p>
    </section>
  );
}
