import { describe, expect, it } from "vitest";
import { QUESTION_BANK } from "@/data/questions";
import { SYLLABUS_NODES } from "@/data/syllabus";
import { defaultSettings } from "@/db/schemas";
import { createFsrsCard } from "@/lib/fsrs";
import { createMock } from "@/lib/mocks";
import {
  atRiskList,
  buildMissionQueue,
  dailyRhythmSummary,
  safeExamInstant,
  sectionRoiMatrix,
  todayMinutes,
} from "@/lib/dashboard";

const now = new Date("2026-12-20T00:00:00.000Z");

describe("dashboard selectors", () => {
  it("builds a prioritized mission queue covering repair, review, learn, drill, and mock", () => {
    const dueCard = createFsrsCard({
      id: "c1",
      nodeId: "bayes-theorem",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "FORMULA",
    }, now);

    const missions = buildMissionQueue({
      nodes: SYLLABUS_NODES,
      cards: [dueCard],
      errors: [{
        id: "e1",
        questionId: QUESTION_BANK[0]!.id,
        attemptId: "a1",
        category: "CONCEPT_GAP",
        reflectionNote: "Forgot conditioning",
        resolved: false,
        linkedFsrsCardId: "c1",
      }],
      attempts: [],
      mocks: [],
      questions: QUESTION_BANK,
      settings: { ...defaultSettings, examDate: "2027-02-14" },
      now,
    });

    expect(missions.map((m) => m.kind)).toEqual(["REPAIR", "REVIEW", "LEARN", "DRILL", "MOCK"]);
    expect(todayMinutes(missions)).toBeGreaterThan(0);
  });

  it("computes section ROI matrix with mock accuracy across submitted mocks", () => {
    const laQ = QUESTION_BANK.find((q) => q.sectionId === "linear-algebra" && q.type === "MCQ")!;
    const mock = createMock("LA check", "SECTIONAL", [laQ], 15);
    mock.submittedAt = now.toISOString();
    mock.responses = { [laQ.id]: { kind: "MCQ", optionId: String(laQ.correctAnswer) } };

    const matrix = sectionRoiMatrix({
      nodes: SYLLABUS_NODES,
      cards: [],
      mocks: [mock],
      questions: QUESTION_BANK,
      now,
    });
    expect(matrix).toHaveLength(8);
    const la = matrix.find((row) => row.id === "linear-algebra")!;
    expect(la.mockAccuracy).toBe(100);
    expect(la.nextTopic).not.toBeNull();
  });

  it("builds at-risk list, daily rhythm summary, and safe exam instant fallback", () => {
    const fragileCard = createFsrsCard({
      id: "risk-1",
      nodeId: "bayes-theorem",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "FORMULA",
    }, now);
    const exam = safeExamInstant({ examDate: "2027-02-14", examSlot: "DA1" });
    const risks = atRiskList([fragileCard], SYLLABUS_NODES, now, exam);
    expect(risks).toHaveLength(1);
    expect(risks[0]!.node?.id).toBe("bayes-theorem");

    const rhythm = dailyRhythmSummary([
      { date: "2026-12-20", accumulatedSec: 1800 },
      { startedAt: "2026-12-20T09:00:00Z", accumulatedSec: 600 },
      { date: "2026-12-19", accumulatedSec: 1200 },
    ], "2026-12-20");
    expect(rhythm.sessions).toBe(2);
    expect(rhythm.seconds).toBe(2400);
    expect(rhythm.label).toBe("40m");
  });
});
