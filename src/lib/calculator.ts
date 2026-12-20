export type CalculatorOp = "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "sinh" | "cosh" | "tanh" | "sqrt" | "log" | "ln" | "exp" | "10^x" | "e^x" | "x^2" | "x^3" | "1/x" | "n!" | "abs" | "neg";
export type BinaryOp = "+" | "-" | "*" | "/" | "x^y";

export interface CalculatorState { display: string; stack: number[]; memory: number; degrees: boolean; error: string | null }
export const initialCalculator: CalculatorState = { display: "0", stack: [], memory: 0, degrees: true, error: null };

export const UNARY_KEYS: CalculatorOp[] = [
  "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh",
  "sqrt", "log", "ln", "exp", "10^x", "e^x", "x^2", "x^3", "1/x", "n!", "abs", "neg",
];
export const MEMORY_KEYS = ["MC", "MR", "M+", "M-"] as const;

function factorial(n: number) {
  if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let result = 1;
  for (let index = 2; index <= n; index++) result *= index;
  return result;
}

export function inputDigit(state: CalculatorState, digit: string): CalculatorState {
  if (!/^[0-9.]$/.test(digit) || (digit === "." && state.display.includes("."))) return state;
  if (state.display === "0" && digit !== ".") return { ...state, display: digit, error: null };
  if (state.display === "0" && digit === ".") return { ...state, display: "0.", error: null };
  if (state.display.length >= 16) return state;
  return { ...state, display: state.display + digit, error: null };
}

export function backspace(state: CalculatorState): CalculatorState {
  const next = state.display.slice(0, -1);
  return { ...state, display: next === "" || next === "-" ? "0" : next, error: null };
}

export function clearCalculator(state: CalculatorState): CalculatorState {
  return { ...initialCalculator, degrees: state.degrees, memory: state.memory };
}

export function enter(state: CalculatorState): CalculatorState {
  const value = Number(state.display);
  if (!Number.isFinite(value)) return { ...state, error: "Invalid number" };
  return { ...state, stack: [...state.stack, value], display: "0", error: null };
}

export function unary(state: CalculatorState, operation: CalculatorOp | string): CalculatorState {
  const value = Number(state.display);
  const angle = state.degrees ? value * Math.PI / 180 : value;
  const operations: Record<string, number> = {
    sin: Math.sin(angle), cos: Math.cos(angle), tan: Math.tan(angle),
    asin: (state.degrees ? Math.asin(value) * 180 / Math.PI : Math.asin(value)),
    acos: (state.degrees ? Math.acos(value) * 180 / Math.PI : Math.acos(value)),
    atan: (state.degrees ? Math.atan(value) * 180 / Math.PI : Math.atan(value)),
    sinh: Math.sinh(value), cosh: Math.cosh(value), tanh: Math.tanh(value),
    sqrt: Math.sqrt(value), log: Math.log10(value), ln: Math.log(value),
    exp: Math.exp(value), "10^x": Math.pow(10, value), "e^x": Math.exp(value),
    "x^2": value * value, "x^3": value * value * value, "1/x": 1 / value,
    "n!": factorial(value), abs: Math.abs(value), neg: -value,
  };
  const result = operations[operation];
  if (result === undefined || !Number.isFinite(result)) return { ...state, error: "Math error", display: "0" };
  return { ...state, display: String(Number(result.toPrecision(12))), error: null };
}

export function binary(state: CalculatorState, operation: BinaryOp): CalculatorState {
  const right = Number(state.display);
  const left = state.stack.at(-1);
  if (left === undefined) {
    if (!Number.isFinite(right)) return { ...state, error: "Invalid number" };
    return { ...state, stack: [right], display: "0", error: null };
  }
  const result = operation === "+" ? left + right : operation === "-" ? left - right
    : operation === "*" ? left * right : operation === "/" ? left / right : Math.pow(left, right);
  if (!Number.isFinite(result)) return { ...state, error: "Math error", display: "0" };
  return { ...state, stack: state.stack.slice(0, -1), display: String(Number(result.toPrecision(12))), error: null };
}

export function memory(state: CalculatorState, operation: "M+" | "M-" | "MR" | "MC"): CalculatorState {
  const value = Number(state.display);
  if (operation === "MR") return { ...state, display: String(Number(state.memory.toPrecision(12))), error: null };
  if (operation === "MC") return { ...state, memory: 0, error: null };
  return { ...state, memory: operation === "M+" ? state.memory + value : state.memory - value, error: null };
}

export const OPERATION_LABEL: Record<CalculatorOp, string> = {
  sin: "sin", cos: "cos", tan: "tan", asin: "sin⁻¹", acos: "cos⁻¹", atan: "tan⁻¹",
  sinh: "sinh", cosh: "cosh", tanh: "tanh", sqrt: "√", log: "log", ln: "ln", exp: "eˣ", "10^x": "10ˣ", "e^x": "eˣ",
  "x^2": "x²", "x^3": "x³", "1/x": "1/x", "n!": "n!", abs: "|x|", neg: "±",
};
