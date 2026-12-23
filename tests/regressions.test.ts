import { beforeEach, describe, expect, it } from "vitest";
import { POST as generatePost } from "@/app/api/generate/route";
import { POST as tutorPost } from "@/app/api/tutor/route";
import { QUESTION_BANK } from "@/data/questions";
import { SYLLABUS_NODES } from "@/data/syllabus";
import { db, tableNames } from "@/db/database";
import { defaultSettings, providerConfigSchema } from "@/db/schemas";
import { ensureSeeded } from "@/db/seed";
import type { UserSettings } from "@/db/types";
import { rejectUntrustedRequest } from "@/lib/api-guard";
import { dailyRhythmSummary } from "@/lib/dashboard";
import { createFsrsCard, reviewCard } from "@/lib/fsrs";
import { createMock } from "@/lib/mocks";
import { buildAdaptivePlan } from "@/lib/planner";
import { isAllowedProviderEndpoint } from "@/lib/provider-endpoints";
import { calculateReadiness, masteryState, nodeMastery } from "@/lib/readiness";
import {
  completeDiagnostic,
  deleteFormula,
  hintFactor,
  recordPracticeAttempt,
  remediateMock,
} from "@/lib/study-actions";
import { toDateKey, toIstDateKey } from "@/lib/utils";

beforeEach(async () => {
  await db.transaction("rw", tableNames.map((name) => db.table(name)), async () => {
    for (const name of tableNames) await db.table(name).clear();
  });
  await ensureSeeded(db);
});

describe("regression: mastery inflation", () => {
  it("a blank mock must not raise mastery", async () => {
    const before = calculateReadiness(await db.syllabusNodes.toArray());
    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    const nat = QUESTION_BANK.find((q) => q.type === "NAT")!;
    const mock = createMock("Blank mock", "SPRINT", [mcq, nat], 10);

    const created = await remediateMock(mock, [mcq, nat]);
    expect(created).toBe(0);

    expect(await db.attempts.count()).toBe(0);
    expect(await db.fsrsCards.count()).toBe(0);
    expect(await db.errors.count()).toBe(0);
    const nodes = await db.syllabusNodes.toArray();
    expect(nodes.some((node) => node.masteryLayers.some((layer) => layer.score !== null))).toBe(false);
    const after = calculateReadiness(nodes);
    expect(after.score).toBe(before.score);
    expect(after.assessed).toBe(before.assessed);
  });

  it("one correct MCQ cannot mark a topic mastered and averages all five layers", async () => {
    const mcq = QUESTION_BANK.find((q) => q.sectionId === "linear-algebra" && q.type === "MCQ")!;
    await recordPracticeAttempt({
      question: mcq,
      response: { kind: "MCQ", optionId: String(mcq.correctAnswer) },
      confidence: "GUESSING",
      timeSpentSec: 20,
      hintsUsed: 0,
    });

    const node = (await db.syllabusNodes.get(mcq.nodeIds[0]!))!;
    expect(node.masteryLayers.filter((layer) => layer.score !== null).map((layer) => layer.layer)).toEqual([3, 4]);
    expect(node.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(100);
    expect(node.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(90);
    // (100 + 90) / 5 layers = 38, not 90 or 100.
    expect(nodeMastery(node)).toBe(38);
    expect(masteryState(node)).not.toBe("MASTERED");
  });

  it("hints reduce correct-answer mastery credit", async () => {
    expect(hintFactor(0)).toBe(1);
    expect(hintFactor(1)).toBe(0.85);
    expect(hintFactor(3)).toBe(0.55);
    expect(hintFactor(9)).toBe(0.55);

    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    await recordPracticeAttempt({
      question: mcq,
      response: { kind: "MCQ", optionId: String(mcq.correctAnswer) },
      confidence: "SURE",
      timeSpentSec: 20,
      hintsUsed: 3,
    });
    const node = (await db.syllabusNodes.get(mcq.nodeIds[0]!))!;
    expect(node.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(55);
    expect(node.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(50);
  });

  it("wrong practice answers feed mastery without adding positive credit", async () => {
    const mcq = QUESTION_BANK.find((q) => q.type === "MCQ")!;
    const wrongOption = mcq.options.find((option) => option.id !== mcq.correctAnswer)!.id;
    await recordPracticeAttempt({
      question: mcq,
      response: { kind: "MCQ", optionId: wrongOption },
      confidence: "SURE",
      timeSpentSec: 30,
      errorCategory: "CONCEPT_GAP",
    });
    const node = (await db.syllabusNodes.get(mcq.nodeIds[0]!))!;
    expect(node.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(0);
    expect(node.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(0);
    expect(node.masteryLayers.every((layer) => layer.score === null || layer.score === 0)).toBe(true);
    expect(nodeMastery(node)).toBe(0);
    expect(await db.errors.count()).toBe(1);
  });
});

describe("regression: unified mastery across mocks and diagnostics", () => {
  it("logs every attempted mock answer, right or wrong, through the same mastery path", async () => {
    const mcqs = QUESTION_BANK.filter((q) => q.type === "MCQ" && q.sectionId !== "general-aptitude").slice(0, 2);
    const [correctQ, wrongQ] = mcqs as [typeof mcqs[number], typeof mcqs[number]];
    const wrongOption = wrongQ.options.find((option) => option.id !== wrongQ.correctAnswer)!.id;
    const mock = createMock("Unified mock", "SPRINT", [correctQ, wrongQ, QUESTION_BANK.find((q) => q.type === "NAT")!], 10);
    mock.responses = {
      [correctQ.id]: { kind: "MCQ", optionId: String(correctQ.correctAnswer) },
      [wrongQ.id]: { kind: "MCQ", optionId: wrongOption },
    };

    const created = await remediateMock(mock, QUESTION_BANK);
    expect(created).toBe(2);
    expect(await db.attempts.count()).toBe(2);
    expect((await db.attempts.toArray()).some((attempt) => attempt.questionId === wrongQ.id && !attempt.isCorrect)).toBe(true);
    const correctNode = (await db.syllabusNodes.get(correctQ.nodeIds[0]!))!;
    const wrongNode = (await db.syllabusNodes.get(wrongQ.nodeIds[0]!))!;
    expect(correctNode.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(100);
    expect(correctNode.masteryLayers.find((layer) => layer.layer === 4)?.score).toBe(90);
    expect(wrongNode.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(0);
    expect(await remediateMock(mock, QUESTION_BANK)).toBe(0);
  });

  it("diagnostic answers also update baseline and the unified mastery layers", async () => {
    const correctQ = QUESTION_BANK.find((q) => q.sectionId === "linear-algebra" && q.type === "MCQ")!;
    const wrongQ = QUESTION_BANK.find((q) => q.sectionId === "calculus-optimization" && q.type === "MCQ")!;
    const wrongOption = wrongQ.options.find((option) => option.id !== wrongQ.correctAnswer)!.id;
    await completeDiagnostic({
      id: "diag-regression",
      questions: [correctQ, wrongQ],
      responses: {
        [correctQ.id]: { kind: "MCQ", optionId: String(correctQ.correctAnswer) },
        [wrongQ.id]: { kind: "MCQ", optionId: wrongOption },
      },
      questionTimesSec: { [correctQ.id]: 25, [wrongQ.id]: 35 },
      startedAt: new Date().toISOString(),
    });

    expect(await db.attempts.count()).toBe(2);
    const correctNode = (await db.syllabusNodes.get(correctQ.nodeIds[0]!))!;
    const wrongNode = (await db.syllabusNodes.get(wrongQ.nodeIds[0]!))!;
    expect(correctNode.baselineScore).toBe(90);
    expect(correctNode.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(100);
    expect(wrongNode.baselineScore).toBe(25);
    expect(wrongNode.masteryLayers.find((layer) => layer.layer === 3)?.score).toBe(0);
  });
});

describe("regression: planner phases and capacity", () => {
  it("plan reaches Phase 4 from a fixed plan start date", () => {
    const settings = {
      ...defaultSettings,
      examDate: "2027-02-14",
      dailyMinutes: 240,
      planStartDate: "2026-10-01",
    } as UserSettings;
    const plan = buildAdaptivePlan(SYLLABUS_NODES, [], settings, new Date("2027-01-20T00:00:00.000Z"));
    expect(plan.length).toBeGreaterThan(0);
    // 111 days into a 136-day runway => already in phase 3, never reset to phase 1.
    expect(plan[0]!.phase).toBe(3);
    expect(plan.some((block) => block.phase === 4)).toBe(true);
    expect(plan.at(-1)!.phase).toBe(4);
  });

  it("keeps phases progressing when the plan is rebuilt on a later day", () => {
    const settings = {
      ...defaultSettings,
      examDate: "2027-02-14",
      dailyMinutes: 240,
      planStartDate: "2026-10-01",
    } as UserSettings;
    const earlier = buildAdaptivePlan(SYLLABUS_NODES, [], settings, new Date("2026-11-15T00:00:00.000Z"));
    const later = buildAdaptivePlan(SYLLABUS_NODES, [], settings, new Date("2027-01-05T00:00:00.000Z"));
    expect(earlier[0]!.phase).toBe(2);
    expect(later[0]!.phase).toBe(3);
    expect(later.at(-1)!.phase).toBe(4);
  });

  it("fills each study day's capacity with multiple blocks instead of idling", () => {
    const settings = {
      ...defaultSettings,
      examDate: "2027-02-14",
      dailyMinutes: 240,
      planStartDate: "2026-11-01",
    } as UserSettings;
    const plan = buildAdaptivePlan(SYLLABUS_NODES, [], settings, new Date("2026-11-01T00:00:00.000Z"));
    const byDate = new Map<string, number[]>();
    for (const block of plan) byDate.set(block.date, [...(byDate.get(block.date) ?? []), block.minutes]);
    const studyDays = [...byDate.entries()].filter(([date]) => new Date(`${date}T12:00:00Z`).getUTCDay() !== 0);
    expect(studyDays.length).toBeGreaterThan(50);
    for (const [date, minutes] of studyDays) {
      expect(minutes.reduce((sum, value) => sum + value, 0), date).toBe(240);
    }
    const firstStudyDay = studyDays[0]!;
    expect(firstStudyDay[1].length).toBeGreaterThan(1);
  });
});

describe("regression: FSRS first review", () => {
  it("uses the correct first-Good difficulty and interval", () => {
    const now = new Date("2026-12-01T00:00:00.000Z");
    const fresh = createFsrsCard({
      id: "fresh",
      nodeId: "bayes-theorem",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "FORMULA",
    }, now);
    const good = reviewCard(fresh, "GOOD", now);
    expect(good.stability).toBeCloseTo(2.4, 5);
    expect(good.difficulty).toBeCloseTo(4.93, 5);
    expect(good.scheduledDays).toBe(2);
  });
});

describe("regression: deleted built-ins, corrections, and settings recovery", () => {
  it("keeps deleted built-in formulas deleted and propagates question corrections", async () => {
    const builtin = (await db.formulas.toArray())[0]!;
    await deleteFormula(builtin.id);
    const target = QUESTION_BANK[0]!;
    const stale = (await db.questions.get(target.id))!;
    await db.questions.put({ ...stale, stemLatex: "STALE PROMPT" });

    await ensureSeeded(db);
    expect(await db.formulas.get(builtin.id)).toBeUndefined();
    expect((await db.questions.get(target.id))?.stemLatex).toBe(target.stemLatex);
  });

  it("recovers startup from a corrupt settings row", async () => {
    await db.settings.put({ ...defaultSettings, dailyMinutes: 5, examDate: "not-a-date" } as unknown as UserSettings);
    await ensureSeeded(db);
    const settings = await db.settings.get("singleton");
    expect(settings?.dailyMinutes).toBe(240);
    expect(settings?.planStartDate).toBe(toDateKey(new Date()));
  });
});

describe("regression: IST day bucketing", () => {
  it("buckets 00:00-05:29 IST into the new IST day", () => {
    expect(toIstDateKey("2026-12-21T17:59:59.000Z")).toBe("2026-12-21");
    expect(toIstDateKey("2026-12-21T18:30:00.000Z")).toBe("2026-12-22");
    expect(toIstDateKey("2026-12-21T23:59:59.000Z")).toBe("2026-12-22");
    expect(toIstDateKey("2026-12-22T00:00:00.000Z")).toBe("2026-12-22");

    const rhythm = dailyRhythmSummary([
      { startedAt: "2026-12-21T19:00:00.000Z", accumulatedSec: 1800 }, // 00:30 IST on Dec 22
      { startedAt: "2026-12-21T10:00:00.000Z", accumulatedSec: 600 }, // 15:30 IST on Dec 21
    ], "2026-12-22");
    expect(rhythm.sessions).toBe(1);
    expect(rhythm.seconds).toBe(1800);
  });
});

describe("regression: API request and endpoint lockdown", () => {
  it("blocks cross-site requests and unsafe provider endpoints", async () => {
    const crossSiteOrigin = rejectUntrustedRequest(new Request("http://localhost:3000/api/tutor", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    }));
    expect(crossSiteOrigin?.status).toBe(403);
    const crossSiteFetch = rejectUntrustedRequest(new Request("http://localhost:3000/api/tutor", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    }));
    expect(crossSiteFetch?.status).toBe(403);
    const sameOrigin = rejectUntrustedRequest(new Request("http://localhost:3000/api/tutor", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
    }));
    expect(sameOrigin).toBeNull();

    expect(isAllowedProviderEndpoint("OPENAI", "https://api.openai.com/v1")).toBe(true);
    expect(isAllowedProviderEndpoint("OPENAI", "https://evil.example/v1")).toBe(false);
    expect(isAllowedProviderEndpoint("OPENAI", "http://api.openai.com/v1")).toBe(false);
    expect(isAllowedProviderEndpoint("OLLAMA", "http://localhost:11434")).toBe(true);
    expect(isAllowedProviderEndpoint("OLLAMA", "http://192.168.1.10:11434")).toBe(false);
    expect(providerConfigSchema.safeParse({ provider: "OPENAI", apiKey: "k", endpoint: "https://evil.example" }).success).toBe(false);

    const blockedTutor = await tutorPost(new Request("http://localhost:3000/api/tutor", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ config: { provider: "NONE" }, mode: "SOCRATIC", message: "hi" }),
    }));
    expect(blockedTutor.status).toBe(403);

    const badGenerate = await generatePost(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        config: { provider: "OPENAI", apiKey: "k", endpoint: "https://evil.example" },
        node: { id: "svd", title: "SVD", description: "Desc", examTrapNotes: [] },
        difficulty: "GATE_STANDARD",
        count: 2,
      }),
    }));
    expect(badGenerate.status).toBe(400);
  });
});
