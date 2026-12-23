import { beforeEach, describe, expect, it } from "vitest";
import { QUESTION_BANK } from "@/data/questions";
import { db, tableNames } from "@/db/database";
import { ensureSeeded } from "@/db/seed";
import { analyzeMock, createMock } from "@/lib/mocks";
import { calculateReadiness, nodeMastery } from "@/lib/readiness";
import {
  rateFsrsCard,
  recordPracticeAttempt,
  remediateMock,
  setErrorResolved,
} from "@/lib/study-actions";

beforeEach(async () => {
  await db.transaction("rw", tableNames.map((name) => db.table(name)), async () => {
    for (const name of tableNames) await db.table(name).clear();
  });
  await ensureSeeded(db);
});

describe("full learner flow", () => {
  it("runs practice miss → Error Vault + FSRS card → review → hinted retry with unified mastery", async () => {
    const question = QUESTION_BANK.find((q) => q.sectionId === "linear-algebra" && q.type === "MCQ")!;
    const wrongOption = question.options.find((option) => option.id !== question.correctAnswer)!.id;
    const topicId = question.nodeIds[0]!;

    const before = calculateReadiness(await db.syllabusNodes.toArray());
    expect(before.assessed).toBe(0);

    const miss = await recordPracticeAttempt({
      question,
      response: { kind: "MCQ", optionId: wrongOption },
      confidence: "SURE",
      timeSpentSec: 45,
      errorCategory: "TRAP_OPTION",
      reflectionNote: "Picked the tempting distractor.",
    });
    expect(miss.result.isCorrect).toBe(false);
    expect(miss.error).not.toBeNull();
    expect(miss.card).not.toBeNull();
    expect(await db.attempts.count()).toBe(1);
    expect(await db.errors.count()).toBe(1);
    expect(await db.fsrsCards.count()).toBe(1);

    let node = (await db.syllabusNodes.get(topicId))!;
    expect(node.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(0);
    expect(node.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(0);
    expect(node.masteryLayers.find((layer) => layer.layer === 5)?.score).toBeNull();
    expect(nodeMastery(node)).toBe(0);

    const reviewed = await rateFsrsCard(miss.card!.id, "GOOD");
    expect(reviewed.reps).toBe(1);
    expect(reviewed.scheduledDays).toBeGreaterThan(0);
    await setErrorResolved(miss.error!.id, true);
    expect((await db.errors.get(miss.error!.id))?.resolved).toBe(true);

    const retry = await recordPracticeAttempt({
      question,
      response: { kind: "MCQ", optionId: String(question.correctAnswer) },
      confidence: "EDUCATED",
      timeSpentSec: 30,
      hintsUsed: 1,
    });
    expect(retry.result.isCorrect).toBe(true);
    expect(await db.attempts.count()).toBe(2);

    node = (await db.syllabusNodes.get(topicId))!;
    // One wrong + one hinted-correct: (0 + 0.85) / 2 attempts = 42.5% → 43.
    expect(node.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(43);
    // Calibration: (0 + 90 × 0.85) / 2 = 38.25 → 38; review set layer 5 to 80.
    expect(node.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(38);
    expect(node.masteryLayers.find((layer) => layer.layer === 5)?.score).toBe(80);
    expect(nodeMastery(node)).toBe(32);

    const after = calculateReadiness(await db.syllabusNodes.toArray());
    expect(after.assessed).toBe(1);
    expect(after.score).toBeGreaterThan(0);
  });

  it("runs mock analysis → remediation into mastery, Error Vault, and FSRS deck", async () => {
    const mcqs = QUESTION_BANK.filter((q) => q.type === "MCQ" && q.sectionId !== "general-aptitude").slice(0, 2);
    const [correctQ, wrongQ] = mcqs as [typeof mcqs[number], typeof mcqs[number]];
    const nat = QUESTION_BANK.find((q) => q.type === "NAT")!;
    const wrongOption = wrongQ.options.find((option) => option.id !== wrongQ.correctAnswer)!.id;
    const questions = [correctQ, wrongQ, nat];
    const mock = createMock("Full-flow sprint", "SPRINT", questions, 10);
    mock.responses = {
      [correctQ.id]: { kind: "MCQ", optionId: String(correctQ.correctAnswer) },
      [wrongQ.id]: { kind: "MCQ", optionId: wrongOption },
    };
    mock.questionTimesSec = { [correctQ.id]: 20, [wrongQ.id]: 35 };

    const analysis = analyzeMock(mock, questions);
    expect(analysis.attempted).toBe(2);
    expect(analysis.correct).toBe(1);
    expect(analysis.rawScore).toBe(0.67); // 1 − 1/3 rounded to two decimals, matching exam scoring.

    expect(await remediateMock(mock, questions)).toBe(2);
    expect(await db.attempts.count()).toBe(2);
    expect(await db.errors.count()).toBe(1);
    expect(await db.fsrsCards.count()).toBe(1);
    expect((await db.errors.toArray())[0]?.category).toBe("TRAP_OPTION");

    const rightNode = (await db.syllabusNodes.get(correctQ.nodeIds[0]!))!;
    const wrongNode = (await db.syllabusNodes.get(wrongQ.nodeIds[0]!))!;
    expect(rightNode.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(100);
    expect(rightNode.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(90);
    expect(wrongNode.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(0);

    // Re-running remediation is idempotent.
    expect(await remediateMock(mock, questions)).toBe(0);
    expect(await db.attempts.count()).toBe(2);
    expect((await calculateReadiness(await db.syllabusNodes.toArray())).assessed).toBe(2);
  });
});
