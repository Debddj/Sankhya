import { describe, expect, it } from "vitest";
import { QUESTION_BANK } from "@/data/questions";
import type { AttemptLog } from "@/db/types";
import {
  answerText,
  confidenceStats,
  filterPracticeQuestions,
  provenanceLabel,
  summarizeOutcomes,
} from "@/lib/practice";
import { seed } from "@/data/questions/helpers";

describe("practice helpers", () => {
  it("filters by section, node, type, difficulty, and mode", () => {
    const la = filterPracticeQuestions(QUESTION_BANK, { sectionId: "linear-algebra" });
    expect(la.length).toBeGreaterThan(0);
    expect(la.every((q) => q.sectionId === "linear-algebra")).toBe(true);

    const nats = filterPracticeQuestions(QUESTION_BANK, { type: "NAT", limit: 5 });
    expect(nats).toHaveLength(5);
    expect(nats.every((q) => q.type === "NAT")).toBe(true);

    const sprintA = filterPracticeQuestions(QUESTION_BANK, { mode: "SPRINT", seed: 42 });
    const sprintB = filterPracticeQuestions(QUESTION_BANK, { mode: "SPRINT", seed: 42 });
    expect(sprintA.map((q) => q.id)).toEqual(sprintB.map((q) => q.id));
    expect(sprintA).toHaveLength(12);

    const traps = filterPracticeQuestions(QUESTION_BANK, { mode: "TRAP_HUNTER", limit: 6 });
    expect(traps).toHaveLength(6);
    expect(traps.filter((q) => q.type === "MSQ").length).toBeGreaterThan(0);
  });

  it("formats answer text and honest provenance labels", () => {
    const nat = QUESTION_BANK.find((q) => q.type === "NAT")!;
    expect(answerText(nat)).toBe(String(nat.correctAnswer));

    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    expect(answerText(mcq)).toContain(`${String(mcq.correctAnswer).toUpperCase()}.`);
    expect(provenanceLabel(mcq)).toBe("Curated seed · GATE-calibrated");

    const aiQ = { ...mcq, source: "AI_SYNTHESIZED" as const };
    expect(provenanceLabel(aiQ)).toMatch(/AI-synthesized.*unverified/i);

    const pyq = {
      ...seed({ id: "p", node: "svd", section: "linear-algebra", stem: "S", choices: ["A", "B"], answer: "a", hints: ["1", "2", "3"], explanation: "E" }),
      source: "VERIFIED_PYQ" as const,
      yearMeta: { year: 2025, session: "DA" },
    };
    expect(provenanceLabel(pyq)).toBe("Verified PYQ · 2025 DA");
  });

  it("computes confidence calibration and session outcome summaries", () => {
    const attempts: AttemptLog[] = [
      { id: "1", questionId: "q1", userResponse: { kind: "MCQ", optionId: "a" }, confidence: "SURE", isCorrect: true, marksAwarded: 1, timeSpentSec: 10, timestamp: "" },
      { id: "2", questionId: "q2", userResponse: { kind: "MCQ", optionId: "b" }, confidence: "SURE", isCorrect: false, marksAwarded: -0.33, timeSpentSec: 12, timestamp: "" },
      { id: "3", questionId: "q3", userResponse: { kind: "MCQ", optionId: "c" }, confidence: "GUESSING", isCorrect: false, marksAwarded: -0.33, timeSpentSec: 5, timestamp: "" },
      { id: "4", questionId: "q4", userResponse: { kind: "MCQ", optionId: "d" }, isCorrect: true, marksAwarded: 2, timeSpentSec: 40, timestamp: "" },
    ];
    const stats = confidenceStats(attempts);
    expect(stats.tagged).toBe(3);
    expect(stats.sureAccuracy).toBe(50);
    expect(stats.overconfidentPct).toBe(50);
    expect(stats.educatedAccuracy).toBeNull();
    expect(stats.guessingAccuracy).toBe(0);

    const summary = summarizeOutcomes([
      { isCorrect: true, marksAwarded: 2, negativeDrag: 0, status: "CORRECT" },
      { isCorrect: false, marksAwarded: -2 / 3, negativeDrag: 2 / 3, status: "INCORRECT" },
      { isCorrect: false, marksAwarded: 0, negativeDrag: 0, status: "UNATTEMPTED" },
    ]);
    expect(summary.answered).toBe(2);
    expect(summary.correct).toBe(1);
    expect(summary.accuracy).toBe(50);
    expect(summary.marksEarned).toBeCloseTo(1.33, 2);
    expect(summary.negativeDrag).toBeCloseTo(0.67, 2);
  });
});
