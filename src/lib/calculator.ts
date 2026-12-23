export type CalculatorOp =
  | "sin" | "cos" | "tan" | "asin" | "acos" | "atan"
  | "sinh" | "cosh" | "tanh" | "sqrt" | "log" | "ln" | "exp"
  | "10^x" | "e^x" | "x^2" | "x^3" | "1/x" | "n!" | "abs" | "neg";
export type BinaryOp = "+" | "-" | "*" | "/" | "x^y";
export type MemoryOp = "MC" | "MR" | "MS" | "M+" | "M-";

/**
 * Infix calculator state modelled on the GATE virtual calculator.
 *
 * `tokens` holds the complete arithmetic expression including the number
 * currently being edited. `editing` marks that the final token is an entry
 * being mutated by digits/backspace. `justEvaluated` marks the result of `=`
 * so the next digit starts a fresh calculation while an operator can continue
 * from the result.
 */
export interface CalculatorState {
  display: string;
  tokens: string[];
  memory: number;
  degrees: boolean;
  error: string | null;
  editing: boolean;
  justEvaluated: boolean;
}

export const initialCalculator: CalculatorState = {
  display: "0",
  tokens: [],
  memory: 0,
  degrees: true,
  error: null,
  editing: false,
  justEvaluated: false,
};

export const UNARY_KEYS: CalculatorOp[] = [
  "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh",
  "sqrt", "log", "ln", "exp", "10^x", "e^x", "x^2", "x^3", "1/x", "n!", "abs", "neg",
];
export const MEMORY_KEYS: MemoryOp[] = ["MC", "MR", "MS", "M+", "M-"];
export const BINARY_SYMBOL: Record<BinaryOp, string> = {
  "+": "+", "-": "-", "*": "*", "/": "/", "x^y": "^",
};

function isOperator(token: string | undefined) {
  return token === "+" || token === "-" || token === "*" || token === "/" || token === "^";
}

function factorial(n: number) {
  if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let result = 1;
  for (let index = 2; index <= n; index++) result *= index;
  return result;
}

function formatValue(value: number) {
  if (!Number.isFinite(value)) return null;
  const normalized = Number(value.toPrecision(12));
  return String(Object.is(normalized, -0) ? 0 : normalized);
}

function mathError(state: CalculatorState): CalculatorState {
  return {
    ...state,
    display: "0",
    tokens: [],
    editing: false,
    justEvaluated: false,
    error: "Math error",
  };
}

/** Emits display text for the running expression (excluding the number in the display). */
export function expressionText(state: CalculatorState) {
  const symbols: Record<string, string> = { "*": "×", "/": "÷", "^": "^", "+": "+", "-": "−" };
  return state.tokens.map((token) => symbols[token] ?? token).join(" ");
}

export function inputDigit(state: CalculatorState, digit: string): CalculatorState {
  if (state.error) return state;
  if (!/^[0-9.]$/.test(digit)) return state;
  if (state.justEvaluated) {
    const token = digit === "." ? "0." : digit;
    return { ...state, tokens: [token], display: token, editing: true, justEvaluated: false, error: null };
  }
  if (state.editing) {
    const current = state.display;
    if (digit === "." && current.includes(".")) return state;
    if (current.length >= 16) return state;
    const next = current === "0" ? (digit === "." ? "0." : digit) : current + digit;
    return {
      ...state,
      display: next,
      tokens: [...state.tokens.slice(0, -1), next],
      error: null,
    };
  }
  const last = state.tokens.at(-1);
  if (!last || isOperator(last) || last === "(") {
    const token = digit === "." ? "0." : digit;
    return { ...state, tokens: [...state.tokens, token], display: token, editing: true, justEvaluated: false, error: null };
  }
  // A digit after a completed result starts a fresh calculation instead of appending to it.
  const token = digit === "." ? "0." : digit;
  return { ...state, tokens: [token], display: token, editing: true, justEvaluated: false, error: null };
}

export function inputConstant(state: CalculatorState, constant: "pi" | "e"): CalculatorState {
  if (state.error) return state;
  const value = constant === "pi" ? Math.PI : Math.E;
  const formatted = formatValue(value) ?? "0";
  if (state.justEvaluated) {
    return { ...state, tokens: [formatted], display: formatted, editing: false, justEvaluated: false, error: null };
  }
  const last = state.tokens.at(-1);
  if (!last || isOperator(last) || last === "(") {
    return { ...state, tokens: [...state.tokens, formatted], display: formatted, editing: false, justEvaluated: false, error: null };
  }
  return { ...state, tokens: [formatted], display: formatted, editing: false, justEvaluated: false, error: null };
}

export function backspace(state: CalculatorState): CalculatorState {
  if (state.error || !state.editing) return state;
  const current = state.display;
  const trimmed = current.slice(0, -1);
  const next = trimmed === "" || trimmed === "-" ? "0" : trimmed;
  return {
    ...state,
    display: next,
    tokens: [...state.tokens.slice(0, -1), next],
    error: null,
  };
}

export function clearCalculator(state: CalculatorState): CalculatorState {
  return { ...initialCalculator, degrees: state.degrees, memory: state.memory };
}

export function unary(state: CalculatorState, operation: CalculatorOp | string): CalculatorState {
  if (state.error) return state;
  const last = state.tokens.at(-1);
  if (last !== undefined && (isOperator(last) || last === "(") && !state.editing) return state;
  const value = Number(state.display);
  if (state.display === "" || !Number.isFinite(value)) return mathError(state);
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
  const formatted = result === undefined ? null : formatValue(result);
  if (formatted === null) return mathError(state);
  const tokens = state.tokens.length ? [...state.tokens.slice(0, -1), formatted] : [formatted];
  return {
    ...state,
    display: formatted,
    tokens,
    editing: false,
    justEvaluated: false,
    error: null,
  };
}

export function binary(state: CalculatorState, operation: BinaryOp): CalculatorState {
  if (state.error) return state;
  const symbol = BINARY_SYMBOL[operation];
  if (!symbol) return state;
  const last = state.tokens.at(-1);
  if (!last) {
    const formatted = formatValue(Number(state.display));
    if (formatted === null || state.display === "") return mathError(state);
    return { ...state, tokens: [formatted, symbol], editing: false, justEvaluated: false, error: null };
  }
  if (last === "(") return state;
  if (isOperator(last)) {
    return { ...state, tokens: [...state.tokens.slice(0, -1), symbol], editing: false, justEvaluated: false, error: null };
  }
  return { ...state, tokens: [...state.tokens, symbol], editing: false, justEvaluated: false, error: null };
}

export function openParen(state: CalculatorState): CalculatorState {
  if (state.error) return state;
  const last = state.tokens.at(-1);
  if (!last) {
    // A number typed straight before "(" is dropped, matching the GATE calculator.
    return { ...state, tokens: ["("], display: "0", editing: false, justEvaluated: false, error: null };
  }
  if (isOperator(last) || last === "(") {
    return { ...state, tokens: [...state.tokens, "("], display: "0", editing: false, justEvaluated: false, error: null };
  }
  // Drop the preceding number token and open a fresh group in its place.
  return {
    ...state,
    tokens: [...state.tokens.slice(0, -1), "("],
    display: "0",
    editing: false,
    justEvaluated: false,
    error: null,
  };
}

function evaluateTokens(tokens: string[]): number | null {
  let position = 0;
  const peek = () => tokens[position];

  const parseExpression = (): number | null => {
    let value = parseTerm();
    if (value === null) return null;
    while (peek() === "+" || peek() === "-") {
      const operator = tokens[position++];
      const rhs = parseTerm();
      if (rhs === null) return null;
      value = operator === "+" ? value + rhs : value - rhs;
    }
    return value;
  };

  const parseTerm = (): number | null => {
    let value = parseUnary();
    if (value === null) return null;
    while (peek() === "*" || peek() === "/") {
      const operator = tokens[position++];
      const rhs = parseUnary();
      if (rhs === null) return null;
      value = operator === "*" ? value * rhs : value / rhs;
    }
    return value;
  };

  const parseUnary = (): number | null => {
    if (peek() === "-") {
      position++;
      const value = parseUnary();
      return value === null ? null : -value;
    }
    if (peek() === "+") {
      position++;
      return parseUnary();
    }
    return parsePower();
  };

  const parsePower = (): number | null => {
    const base = parsePrimary();
    if (base === null) return null;
    if (peek() === "^") {
      position++;
      const exponent = parseUnary();
      if (exponent === null) return null;
      return Math.pow(base, exponent);
    }
    return base;
  };

  const parsePrimary = (): number | null => {
    const token = peek();
    if (token === undefined) return null;
    if (token === "(") {
      position++;
      const value = parseExpression();
      if (value === null || peek() !== ")") return null;
      position++;
      return value;
    }
    if (isOperator(token) || token === ")") return null;
    position++;
    const value = Number(token);
    return token.trim() !== "" && Number.isFinite(value) ? value : null;
  };

  if (!tokens.length) return null;
  const result = parseExpression();
  if (result === null || position !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

export function closeParen(state: CalculatorState): CalculatorState {
  if (state.error) return state;
  let depth = 0;
  let openIndex = -1;
  for (let index = state.tokens.length - 1; index >= 0; index--) {
    const token = state.tokens[index];
    if (token === ")") depth++;
    else if (token === "(") {
      if (depth === 0) {
        openIndex = index;
        break;
      }
      depth--;
    }
  }
  if (openIndex === -1) return state;
  const inner = state.tokens.slice(openIndex + 1);
  if (!inner.length || isOperator(inner.at(-1))) return state;
  const value = evaluateTokens(inner);
  const formatted = value === null ? null : formatValue(value);
  if (formatted === null) return mathError(state);
  return {
    ...state,
    tokens: [...state.tokens.slice(0, openIndex), formatted],
    display: formatted,
    editing: false,
    justEvaluated: false,
    error: null,
  };
}

export function equals(state: CalculatorState): CalculatorState {
  if (state.error) return state;
  let tokens = [...state.tokens];
  if (!tokens.length) {
    const formatted = formatValue(Number(state.display));
    if (formatted === null || state.display === "") return mathError(state);
    tokens = [formatted];
  }
  while (isOperator(tokens.at(-1))) tokens.pop();
  if (!tokens.length) return state;
  // Close any unclosed brackets implicitly on equals.
  let depth = 0;
  for (const token of tokens) {
    if (token === "(") depth++;
    else if (token === ")") depth--;
    if (depth < 0) return mathError(state);
  }
  if (depth > 0) tokens = [...tokens, ...Array.from({ length: depth }, () => ")")];
  const value = evaluateTokens(tokens);
  const formatted = value === null ? null : formatValue(value);
  if (formatted === null) return mathError(state);
  return {
    ...state,
    tokens: [formatted],
    display: formatted,
    editing: false,
    justEvaluated: true,
    error: null,
  };
}

/** Backwards-compatible alias: pressing ENTER commits the current expression. */
export function enter(state: CalculatorState): CalculatorState {
  return equals(state);
}

export function memory(state: CalculatorState, operation: MemoryOp): CalculatorState {
  if (state.error) return state;
  if (operation === "MC") return { ...state, memory: 0, error: null };
  if (operation === "MS") {
    const value = Number(state.display);
    return Number.isFinite(value) ? { ...state, memory: value, error: null } : state;
  }
  if (operation === "M+" || operation === "M-") {
    const value = Number(state.display);
    if (!Number.isFinite(value)) return state;
    return { ...state, memory: operation === "M+" ? state.memory + value : state.memory - value, error: null };
  }
  const formatted = formatValue(state.memory);
  if (formatted === null) return state;
  const last = state.tokens.at(-1);
  if (state.editing && last !== undefined) {
    return {
      ...state,
      tokens: [...state.tokens.slice(0, -1), formatted],
      display: formatted,
      editing: false,
      justEvaluated: false,
      error: null,
    };
  }
  if (!last || isOperator(last) || last === "(") {
    return {
      ...state,
      tokens: [...state.tokens, formatted],
      display: formatted,
      editing: false,
      justEvaluated: false,
      error: null,
    };
  }
  return {
    ...state,
    tokens: [...state.tokens.slice(0, -1), formatted],
    display: formatted,
    editing: false,
    justEvaluated: false,
    error: null,
  };
}

export const OPERATION_LABEL: Record<CalculatorOp, string> = {
  sin: "sin", cos: "cos", tan: "tan", asin: "sin⁻¹", acos: "cos⁻¹", atan: "tan⁻¹",
  sinh: "sinh", cosh: "cosh", tanh: "tanh", sqrt: "√", log: "log", ln: "ln", exp: "exp",
  "10^x": "10ˣ", "e^x": "eˣ", "x^2": "x²", "x^3": "x³", "1/x": "1/x", "n!": "n!", abs: "|x|", neg: "±",
};
