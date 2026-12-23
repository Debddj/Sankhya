import { describe, expect, it } from "vitest";
import {
  backspace,
  binary,
  clearCalculator,
  closeParen,
  equals,
  initialCalculator,
  inputConstant,
  inputDigit,
  memory,
  openParen,
  unary,
  type CalculatorState,
} from "@/lib/calculator";

function typeDigits(state: CalculatorState, digits: string) {
  let next = state;
  for (const digit of digits) next = inputDigit(next, digit);
  return next;
}

describe("GATE algebraic calculator", () => {
  it("handles digit entry, decimal guards, backspace, and clear preserving degrees/memory", () => {
    let state = initialCalculator;
    state = typeDigits(state, "12.5");
    expect(state.display).toBe("12.5");
    expect(inputDigit(state, ".").display).toBe("12.5"); // duplicate decimal ignored
    expect(inputDigit(state, "x").display).toBe("12.5");

    state = backspace(state);
    expect(state.display).toBe("12.");
    state = backspace(backspace(backspace(state)));
    expect(state.display).toBe("0");
    expect(inputDigit(state, ".").display).toBe("0.");

    const preserved = clearCalculator({ ...state, degrees: false, memory: 42 });
    expect(preserved.display).toBe("0");
    expect(preserved.tokens).toEqual([]);
    expect(preserved.degrees).toBe(false);
    expect(preserved.memory).toBe(42);
  });

  it("evaluates infix expressions with operator precedence and equals", () => {
    let state = typeDigits(initialCalculator, "50");
    state = binary(state, "+");
    state = typeDigits(state, "45");
    state = binary(state, "*");
    state = typeDigits(state, "3");
    state = equals(state);
    expect(state.display).toBe("185");

    // Power is right-associative and binds tighter than multiplication.
    let power = typeDigits(initialCalculator, "2");
    power = binary(power, "x^y");
    power = typeDigits(power, "3");
    power = binary(power, "x^y");
    power = typeDigits(power, "2");
    power = equals(power);
    expect(power.display).toBe("512");

    let precedence = typeDigits(initialCalculator, "2");
    precedence = binary(precedence, "+");
    precedence = typeDigits(precedence, "3");
    precedence = binary(precedence, "*");
    precedence = typeDigits(precedence, "4");
    precedence = binary(precedence, "x^y");
    precedence = typeDigits(precedence, "2");
    precedence = equals(precedence);
    expect(precedence.display).toBe("50");
  });

  it("starts fresh digits after a result but continues from it with an operator", () => {
    // Regression: 3 + 4 = then typing 2 must show 2, not append to 7.
    let state = typeDigits(initialCalculator, "3");
    state = binary(state, "+");
    state = typeDigits(state, "4");
    state = equals(state);
    expect(state.display).toBe("7");

    const fresh = inputDigit(state, "2");
    expect(fresh.display).toBe("2");
    expect(fresh.tokens).toEqual(["2"]);

    let continued = binary(state, "+");
    continued = typeDigits(continued, "2");
    continued = equals(continued);
    expect(continued.display).toBe("9");
  });

  it("supports brackets and drops a number typed straight before an opening bracket", () => {
    let state = openParen(initialCalculator);
    state = typeDigits(state, "2");
    state = binary(state, "+");
    state = typeDigits(state, "3");
    state = closeParen(state);
    expect(state.display).toBe("5");
    state = binary(state, "*");
    state = typeDigits(state, "4");
    state = equals(state);
    expect(state.display).toBe("20");

    // Number typed immediately before "(" is discarded.
    let dropped = typeDigits(initialCalculator, "5");
    dropped = openParen(dropped);
    dropped = typeDigits(dropped, "2");
    dropped = binary(dropped, "+");
    dropped = typeDigits(dropped, "3");
    dropped = closeParen(dropped);
    dropped = equals(dropped);
    expect(dropped.display).toBe("5");

    // Nested brackets and constants.
    let nested = openParen(initialCalculator);
    nested = typeDigits(nested, "1");
    nested = binary(nested, "+");
    nested = openParen(nested);
    nested = typeDigits(nested, "2");
    nested = binary(nested, "*");
    nested = typeDigits(nested, "3");
    nested = closeParen(nested);
    nested = closeParen(nested);
    nested = equals(nested);
    expect(nested.display).toBe("7");

    const circle = inputConstant(initialCalculator, "pi");
    expect(Number(circle.display)).toBeCloseTo(Math.PI, 10);
  });

  it("evaluates unary scientific operations in degree and radian modes", () => {
    const sin30 = unary({ ...initialCalculator, display: "30", degrees: true }, "sin");
    expect(Number(sin30.display)).toBeCloseTo(0.5, 10);

    const sinPiHalf = unary({ ...initialCalculator, display: String(Math.PI / 2), degrees: false }, "sin");
    expect(Number(sinPiHalf.display)).toBeCloseTo(1, 10);

    expect(unary({ ...initialCalculator, display: "5" }, "n!").display).toBe("120");
    expect(unary({ ...initialCalculator, display: "-2" }, "n!").error).toBe("Math error");
    expect(unary({ ...initialCalculator, display: "100" }, "log").display).toBe("2");
    expect(Number(unary({ ...initialCalculator, display: String(Math.E) }, "ln").display)).toBeCloseTo(1, 10);
    expect(unary({ ...initialCalculator, display: "-4" }, "sqrt").error).toBe("Math error");
    expect(unary({ ...initialCalculator, display: "0" }, "1/x").error).toBe("Math error");
    expect(unary({ ...initialCalculator, display: "7" }, "neg").display).toBe("-7");

    // Unary postfix inside an expression transforms the operand in place.
    let state = typeDigits(initialCalculator, "3");
    state = binary(state, "+");
    state = typeDigits(state, "30");
    state = unary(state, "sin");
    expect(Number(state.display)).toBeCloseTo(0.5, 10);
    state = equals(state);
    expect(Number(state.display)).toBeCloseTo(3.5, 10);
  });

  it("enters a math error state where only clear recovers", () => {
    let state = typeDigits(initialCalculator, "8");
    state = binary(state, "/");
    state = typeDigits(state, "0");
    state = equals(state);
    expect(state.error).toBe("Math error");

    // Inputs are ignored until C is pressed.
    expect(inputDigit(state, "5").display).toBe("0");
    expect(binary(state, "+").error).toBe("Math error");
    const cleared = clearCalculator(state);
    expect(cleared.error).toBeNull();
    expect(cleared.display).toBe("0");
  });

  it("supports MC, MR, MS, M+, and M- memory registers", () => {
    let state = { ...initialCalculator, display: "15" };
    state = memory(state, "M+");
    state = { ...state, display: "5" };
    state = memory(state, "M-");
    state = { ...state, display: "999" };
    state = memory(state, "MR");
    expect(state.display).toBe("10");

    state = { ...state, display: "25" };
    state = memory(state, "MS");
    expect(state.memory).toBe(25);
    state = { ...state, display: "2" };
    state = memory(state, "M+");
    expect(state.memory).toBe(27);
    state = memory(state, "MC");
    expect(state.memory).toBe(0);
  });
});
