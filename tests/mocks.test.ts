import { describe, expect, it } from "vitest";
import { QUESTION_BANK } from "@/data/questions";
import {
  analyzeMock,
  buildFullMock,
  buildSectionalMock,
  buildSprintMock,
  createMock,
  fullMockBlueprint,
  hasAnswer,
  mockStatusLabel,
  quadrantSummary,
  remediationTargets,
  sectionalMockBlueprint,
  sprintMockBlueprint,
} from "@/lib/mocks";

describe("mock builders", () => {
  it("builds an authentic 65-question, 100-mark full mock (GA 10Q/15M + Core 55Q/85M)", () => {
    const full = buildFullMock(QUESTION_BANK);
    expect(full).toHaveLength(65);
    expect(full.reduce((sum, q) => sum + q.marks, 0)).toBe(100);

    const ga = full.filter((q) => q.sectionId === "general-aptitude");
    const core = full.filter((q) => q.sectionId !== "general-aptitude");
    expect(ga).toHaveLength(10);
    expect(ga.reduce((sum, q) => sum + q.marks, 0)).toBe(15);
    expect(core).toHaveLength(55);
    expect(core.reduce((sum, q) => sum + q.marks, 0)).toBe(85);

    const bp = fullMockBlueprint(QUESTION_BANK);
    expect(bp.durationMinutes).toBe(180);
    expect(bp.mode).toBe("FULL");
  });

  it("throws clear errors when bank cannot form a full or sectional mock", () => {
    expect(() => buildFullMock(QUESTION_BANK.slice(0, 10))).toThrow(/65-question/);
    expect(() => buildSectionalMock([], "linear-algebra")).toThrow(/No curated questions/);
  });

  it("builds sectional and deterministic cross-section sprint mocks", () => {
    const sec = sectionalMockBlueprint(QUESTION_BANK, "linear-algebra", "Linear Algebra", 35);
    expect(sec.durationMinutes).toBe(35);
    expect(sec.questions.every((q) => q.sectionId === "linear-algebra")).toBe(true);

    const sprintA = buildSprintMock(QUESTION_BANK, 10, 11);
    const sprintB = buildSprintMock(QUESTION_BANK, 10, 11);
    expect(sprintA.map((q) => q.id)).toEqual(sprintB.map((q) => q.id));
    expect(sprintA).toHaveLength(10);
    expect(new Set(sprintA.map((q) => q.sectionId)).size).toBe(8);
    expect(sprintMockBlueprint(QUESTION_BANK).durationMinutes).toBe(15);
    expect(buildSprintMock([], 10)).toEqual([]);
  });
});

describe("mock analysis and remediation", () => {
  it("creates mocks with NOT_VISITED palette and detects answered states", () => {
    const questions = buildSprintMock(QUESTION_BANK, 4, 7);
    const mock = createMock("Sprint Test", "SPRINT", questions, 10, "DA2");
    expect(mock.slotType).toBe("DA2");
    expect(mock.durationSec).toBe(600);
    expect(Object.values(mock.paletteStates).every((s) => s === "NOT_VISITED")).toBe(true);

    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    const msq = QUESTION_BANK.find((q) => q.type === "MSQ")!;
    const nat = QUESTION_BANK.find((q) => q.type === "NAT")!;
    expect(hasAnswer(mcq, { kind: "MCQ", optionId: "a" })).toBe(true);
    expect(hasAnswer(mcq, { kind: "MCQ", optionId: null })).toBe(false);
    expect(hasAnswer(msq, { kind: "MSQ", optionIds: ["a"] })).toBe(true);
    expect(hasAnswer(msq, { kind: "MSQ", optionIds: [] })).toBe(false);
    expect(hasAnswer(nat, { kind: "NAT", value: " 3.1 " })).toBe(true);
    expect(hasAnswer(nat, { kind: "NAT", value: "  " })).toBe(false);
    expect(hasAnswer(mcq)).toBe(false);
  });

  it("analyzes scores, negative drag, quadrants, remediation targets, and status label", () => {
    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ" && q.marks === 1)!;
    const msq = QUESTION_BANK.find((q) => q.type === "MSQ")!;
    const nat = QUESTION_BANK.find((q) => q.type === "NAT")!;
    const mock = createMock("Mini", "SPRINT", [mcq, msq, nat], 3); // 180s -> 60s per Q
    const wrongOption = mcq.options.find((o) => o.id !== mcq.correctAnswer)!.id;

    mock.responses = {
      [mcq.id]: { kind: "MCQ", optionId: wrongOption }, // fast wrong
      [msq.id]: { kind: "MSQ", optionIds: Array.isArray(msq.correctAnswer) ? msq.correctAnswer : [] }, // slow correct
      // nat unattempted
    };
    mock.questionTimesSec = { [mcq.id]: 30, [msq.id]: 90 };

    const analysis = analyzeMock(mock, QUESTION_BANK);
    expect(analysis.attempted).toBe(2);
    expect(analysis.correct).toBe(1);
    expect(analysis.accuracy).toBe(50);
    expect(analysis.negativeDrag).toBeCloseTo(0.33, 2);
    expect(analysis.rawScore).toBeCloseTo(msq.marks - 1 / 3, 2);
    expect(analysis.byType.MCQ).toEqual({ attempted: 1, correct: 0, total: 1 });
    expect(analysis.byType.MSQ).toEqual({ attempted: 1, correct: 1, total: 1 });
    expect(analysis.byType.NAT).toEqual({ attempted: 0, correct: 0, total: 1 });

    const quad = quadrantSummary(mock, analysis);
    expect(quad.thresholdSec).toBe(60);
    expect(quad.fastWrong).toBe(1);
    expect(quad.slowCorrect).toBe(1);
    expect(quad.unattempted).toBe(1);

    const targets = remediationTargets(mock, QUESTION_BANK);
    expect(targets.map((t) => t.question.id)).toEqual([mcq.id, nat.id]);

    expect(mockStatusLabel(mock)).toBe("In progress");
    expect(mockStatusLabel({ ...mock, submittedAt: new Date().toISOString() })).toBe("Submitted");
    expect(mockStatusLabel({ ...mock, startedAt: new Date(Date.now() - 400_000).toISOString() })).toBe("Expired");
  });
});
