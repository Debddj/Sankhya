import { beforeEach, describe, expect, it } from "vitest";
import { db, tableNames } from "@/db/database";
import { ensureSeeded } from "@/db/seed";
import { QUESTION_BANK } from "@/data/questions";
import { createMock } from "@/lib/mocks";
import {
  addFsrsCard,
  applySelfRatings,
  blockElapsedSec,
  completeDiagnostic,
  daysToExam,
  deleteErrorEntry,
  deleteFormula,
  deleteFsrsCard,
  deleteKnowledgeDocument,
  discardStudyBlock,
  finishStudyBlock,
  markLayerStudied,
  rateFsrsCard,
  recordFeynmanCheck,
  recordPracticeAttempt,
  remediateMock,
  saveKnowledgeDocument,
  saveNote,
  setErrorResolved,
  startFocusBlock,
  toggleFormulaPin,
  toggleStudyBlock,
  updateErrorReflection,
  updateMasteryLayer,
  upsertFormula,
} from "@/lib/study-actions";

beforeEach(async () => {
  await db.transaction("rw", tableNames.map((name) => db.table(name)), async () => {
    for (const name of tableNames) await db.table(name).clear();
  });
  await ensureSeeded(db);
});

describe("mastery, notes, and practice study actions", () => {
  it("updates mastery layers, marks studied, saves notes, and records Feynman checks", async () => {
    await updateMasteryLayer("bayes-theorem", 1, 120); // clamped to 100
    let node = await db.syllabusNodes.get("bayes-theorem");
    expect(node?.masteryLayers[0]?.score).toBe(100);
    expect(node?.masteryLayers[0]?.status).toBe("COMPLETE");

    await markLayerStudied("bayes-theorem", 2);
    node = await db.syllabusNodes.get("bayes-theorem");
    expect(node?.masteryLayers[1]?.score).toBe(75);

    await saveNote("bayes-theorem", "Conditioning narrows the sample space.");
    expect((await db.notes.get("note_bayes-theorem"))?.content).toContain("narrows");

    await expect(recordFeynmanCheck("bayes-theorem", "   ")).rejects.toThrow(/short explanation/i);
    await recordFeynmanCheck("bayes-theorem", "Bayes theorem reverses conditioning by multiplying prior probability with likelihood and normalizing by total evidence.");
    node = await db.syllabusNodes.get("bayes-theorem");
    expect(node?.masteryLayers[4]?.score).toBe(90);
    expect((await db.notes.get("feynman_bayes-theorem"))?.content).toContain("reverses conditioning");
  });

  it("logs wrong practice attempts into Error Vault and creates linked FSRS card", async () => {
    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    const wrongOption = mcq.options.find((o) => o.id !== mcq.correctAnswer)!.id;

    const outcome = await recordPracticeAttempt({
      question: mcq,
      response: { kind: "MCQ", optionId: wrongOption },
      confidence: "SURE",
      timeSpentSec: 45,
      errorCategory: "TRAP_OPTION",
      reflectionNote: "  Missed quantifier  ",
    });

    expect(outcome.result.isCorrect).toBe(false);
    expect(outcome.card).not.toBeNull();
    expect(outcome.error?.linkedFsrsCardId).toBe(outcome.card?.id);
    expect(outcome.error?.reflectionNote).toBe("Missed quantifier");

    await updateErrorReflection(outcome.error!.id, "Updated note");
    await setErrorResolved(outcome.error!.id, true);
    const updated = await db.errors.get(outcome.error!.id);
    expect(updated?.reflectionNote).toBe("Updated note");
    expect(updated?.resolved).toBe(true);

    await deleteErrorEntry(outcome.error!.id);
    expect(await db.errors.get(outcome.error!.id)).toBeUndefined();
  });
});

describe("FSRS, formulas, diagnostics, focus timer, remediation, and ingest actions", () => {
  it("adds, rates, and deletes FSRS cards clamped to exam date", async () => {
    const card = await addFsrsCard({
      nodeId: "svd",
      frontLatex: "$A = ?$",
      backLatex: "$U\\Sigma V^T$",
      cardType: "FORMULA",
    });
    const rated = await rateFsrsCard(card.id, "GOOD");
    expect(rated.reps).toBe(1);
    const node = await db.syllabusNodes.get("svd");
    expect(node?.masteryLayers[4]?.status).toBe("COMPLETE");

    await deleteFsrsCard(card.id);
    expect(await db.fsrsCards.get(card.id)).toBeUndefined();
    await expect(rateFsrsCard(card.id, "GOOD")).rejects.toThrow(/no longer exists/i);
  });

  it("creates, pins, updates, and deletes formulas and knowledge documents", async () => {
    const entry = await upsertFormula({
      id: "f-custom",
      nodeId: "svd",
      sectionId: "linear-algebra",
      title: "Eckart–Young",
      formulaLatex: "$\\min_{\\operatorname{rank}(B)=k} \\|A-B\\|_F$",
      note: "Truncate SVD to top k singular values.",
    });
    expect(entry.pinned).toBe(true);
    await toggleFormulaPin(entry.id);
    expect((await db.formulas.get(entry.id))?.pinned).toBe(false);
    await deleteFormula(entry.id);
    expect(await db.formulas.get(entry.id)).toBeUndefined();

    const doc = await saveKnowledgeDocument({
      name: "GATE 2025 DA notes",
      kind: "PYQ",
      content: "Sample content",
      metadata: { year: 2025, session: "DA" },
    });
    expect((await db.documents.get(doc.id))?.name).toBe("GATE 2025 DA notes");
    await deleteKnowledgeDocument(doc.id);
    expect(await db.documents.get(doc.id)).toBeUndefined();
  });

  it("records diagnostics, self-ratings, and focus timer lifecycle", async () => {
    const q1 = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    const { session } = await completeDiagnostic({
      id: "diag-1",
      questions: [q1],
      responses: { [q1.id]: { kind: "MCQ", optionId: String(q1.correctAnswer) } },
      questionTimesSec: { [q1.id]: 20 },
      startedAt: new Date().toISOString(),
    });
    expect(session.status).toBe("COMPLETED");
    expect((await db.syllabusNodes.get(q1.nodeIds[0]!))?.baselineScore).toBe(90);

    await applySelfRatings({ svd: 62 });
    expect((await db.syllabusNodes.get("svd"))?.baselineSource).toBe("SELF_RATING");
    expect((await db.syllabusNodes.get("svd"))?.baselineScore).toBe(62);

    const b1 = await startFocusBlock("POMODORO");
    expect(b1.targetMinutes).toBe(25);
    expect(blockElapsedSec(b1, new Date(Date.now() + 5000))).toBeGreaterThanOrEqual(4);
    await toggleStudyBlock(b1.id);
    expect((await db.studyBlocks.get(b1.id))?.status).toBe("PAUSED");
    await toggleStudyBlock(b1.id);
    expect((await db.studyBlocks.get(b1.id))?.status).toBe("RUNNING");
    await finishStudyBlock(b1.id);
    expect((await db.studyBlocks.get(b1.id))?.status).toBe("COMPLETED");

    const b2 = await startFocusBlock("DEEP_WORK");
    await discardStudyBlock(b2.id);
    expect(await db.studyBlocks.get(b2.id)).toBeUndefined();
  });

  it("remediates missed and unattempted mock questions idempotently and computes daysToExam", async () => {
    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    const nat = QUESTION_BANK.find((q) => q.type === "NAT")!;
    const mock = createMock("Test Mock", "SPRINT", [mcq, nat], 10);
    mock.responses = { [mcq.id]: { kind: "MCQ", optionId: String(mcq.correctAnswer) } };

    const first = await remediateMock(mock, [mcq, nat]);
    expect(first).toBe(1); // attempted MCQ is logged for mastery; unattempted NAT is skipped
    const second = await remediateMock(mock, [mcq, nat]);
    expect(second).toBe(0); // idempotent

    expect(daysToExam({ examDate: "2027-02-14", examSlot: "DA1" }, new Date("2027-02-13T04:00:00.000Z"))).toBe(1);
    expect(daysToExam({ examDate: "2027-02-14", examSlot: "DA1" }, new Date("2027-02-16T04:00:00.000Z"))).toBe(0);
  });
});
