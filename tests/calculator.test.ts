import { describe, expect, it } from "vitest";
import {
  backspace,
  binary,
  clearCalculator,
  enter,
  initialCalculator,
  inputDigit,
  memory,
  unary,
} from "@/lib/calculator";

describe("GATE postfix scientific calculator", () => {
  it("handles digit entry, decimal guards, backspace, and clear preserving degrees/memory", () => {
    let state = initialCalculator;
    state = inputDigit(state, "1");
    state = inputDigit(state, "2");
    state = inputDigit(state, ".");
    state = inputDigit(state, "."); // ignored duplicate decimal
    state = inputDigit(state, "5");
    expect(state.display).toBe("12.5");
    expect(inputDigit(state, "x").display).toBe("12.5");

    state = backspace(state);
    expect(state.display).toBe("12.");
    state = backspace(backspace(backspace(state)));
    expect(state.display).toBe("0");
    expect(inputDigit(state, ".").display).toBe("0.");

    const preserved = clearCalculator({ ...state, degrees: false, memory: 42 });
    expect(preserved.display).toBe("0");
    expect(preserved.stack).toEqual([]);
    expect(preserved.degrees).toBe(false);
    expect(preserved.memory).toBe(42);
  });

  it("performs postfix binary operations and guards division by zero", () => {
    let state = inputDigit(initialCalculator, "3");
    state = enter(state);
    state = inputDigit(state, "4");
    state = binary(state, "+");
    expect(state.display).toBe("7");

    state = enter(state);
    state = inputDigit(state, "2");
    state = binary(state, "x^y");
    expect(state.display).toBe("49");

    // Binary without stack pushes current display
    const pushed = binary(inputDigit(initialCalculator, "8"), "/");
    expect(pushed.stack).toEqual([8]);
    expect(pushed.display).toBe("0");
    const divZero = binary(pushed, "/");
    expect(divZero.error).toBe("Math error");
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
  });

  it("supports M+, M-, MR, and MC memory registers", () => {
    let state = { ...initialCalculator, display: "15" };
    state = memory(state, "M+");
    state = { ...state, display: "5" };
    state = memory(state, "M-");
    state = { ...state, display: "999" };
    state = memory(state, "MR");
    expect(state.display).toBe("10");
    state = memory(state, "MC");
    expect(state.memory).toBe(0);
  });
});
