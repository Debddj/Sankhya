import type { MockSession, Question, QuestionType, SectionId, UserResponse } from "@/db/types";
import { scoreQuestion } from "./exam";
import { createId, shuffleDeterministic } from "./utils";

export interface MockBlueprint {
  mode: MockSession["mode"];
  title: string;
  durationMinutes: number;
  questions: Question[];
}

export const FULL_MOCK_PATTERN = { questions: 65, marks: 100, durationMinutes: 180 } as const;

/** Builds the 65-question, 100-mark full mock: GA 5×1 + 5×2, core 25×1 + 30×2. */
export function buildFullMock(bank: Question[]): Question[] {
  const ga = bank.filter((q) => q.sectionId === "general-aptitude");
  const core = bank.filter((q) => q.sectionId !== "general-aptitude");
  const selected = [
    ...ga.filter((q) => q.marks === 1).slice(0, 5), ...ga.filter((q) => q.marks === 2).slice(0, 5),
    ...core.filter((q) => q.marks === 1).slice(0, 25), ...core.filter((q) => q.marks === 2).slice(0, 30),
  ];
  if (selected.length !== FULL_MOCK_PATTERN.questions) {
    throw new Error("The curated bank cannot yet form a 65-question full mock.");
  }
  const marks = selected.reduce((sum, q) => sum + q.marks, 0);
  if (marks !== FULL_MOCK_PATTERN.marks) {
    throw new Error("The curated bank cannot yet form a 100-mark full mock.");
  }
  return selected;
}

export function fullMockBlueprint(bank: Question[]): MockBlueprint {
  return { mode: "FULL", title: "Full-length CBT Mock", durationMinutes: FULL_MOCK_PATTERN.durationMinutes, questions: buildFullMock(bank) };
}

export function buildSectionalMock(bank: Question[], sectionId: SectionId): Question[] {
  const selected = bank.filter((q) => q.sectionId === sectionId);
  if (!selected.length) throw new Error("No curated questions exist for this section yet.");
  return selected;
}

export function sectionalMockBlueprint(bank: Question[], sectionId: SectionId, label: string, minutes = 30): MockBlueprint {
  return { mode: "SECTIONAL", title: `${label} sectional`, durationMinutes: minutes, questions: buildSectionalMock(bank, sectionId) };
}

export function buildSprintMock(bank: Question[], count = 10, seed = 11): Question[] {
  if (!bank.length) return [];
  const shuffled = shuffleDeterministic(bank, seed);
  const picked: Question[] = [];
  const seenSections = new Set<string>();
  for (const question of shuffled) {
    if (picked.length >= count) break;
    if (!seenSections.has(question.sectionId)) {
      picked.push(question);
      seenSections.add(question.sectionId);
    }
  }
  for (const question of shuffled) {
    if (picked.length >= count) break;
    if (!picked.includes(question)) picked.push(question);
  }
  return picked;
}

export function sprintMockBlueprint(bank: Question[]): MockBlueprint {
  return { mode: "SPRINT", title: "10-question speed sprint", durationMinutes: 15, questions: buildSprintMock(bank, 10) };
}

function initialPalette(questions: Question[]) {
  const states: Record<string, MockSession["paletteStates"][string]> = {};
  for (const question of questions) states[question.id] = "NOT_VISITED";
  return states;
}

export function createMock(title: string, mode: MockSession["mode"], questions: Question[], minutes: number, slotType: MockSession["slotType"] = "DA1"): MockSession {
  return {
    id: createId("mock"), title, mode, slotType, questionIds: questions.map((q) => q.id),
    paletteStates: initialPalette(questions), startedAt: new Date().toISOString(), submittedAt: null,
    rawScore: null, negativeDrag: null, sectionBreakdown: {}, durationSec: minutes * 60,
    responses: {}, questionTimesSec: {}, currentIndex: 0,
  };
}

export function hasAnswer(question: Question, response?: UserResponse) {
  if (!response) return false;
  if (question.type === "MCQ") return response.kind === "MCQ" && !!response.optionId;
  if (question.type === "MSQ") return response.kind === "MSQ" && response.optionIds.length > 0;
  return response.kind === "NAT" && response.value.trim().length > 0;
}

export function analyzeMock(mock: MockSession, questions: Question[]) {
  const askedIds = new Set(mock.questionIds);
  const asked = mock.questionIds
    .map((id) => questions.find((question) => question.id === id))
    .filter((question): question is Question => !!question && askedIds.has(question.id));
  const results = asked.map((question) => ({
    question, response: mock.responses[question.id], ...scoreQuestion(question, mock.responses[question.id]),
  }));
  const rawScore = results.reduce((sum, r) => sum + r.marksAwarded, 0);
  const negativeDrag = results.reduce((sum, r) => sum + r.negativeDrag, 0);
  const sectionBreakdown: MockSession["sectionBreakdown"] = {};
  for (const result of results) {
    const current = sectionBreakdown[result.question.sectionId] ?? { score: 0, maximum: 0 };
    current.score += result.marksAwarded;
    current.maximum += result.question.marks;
    sectionBreakdown[result.question.sectionId] = current;
  }
  const attemptedResults = results.filter((r) => r.status !== "UNATTEMPTED");
  const byType: Record<QuestionType, { attempted: number; correct: number; total: number }> = {
    MCQ: { attempted: 0, correct: 0, total: 0 },
    MSQ: { attempted: 0, correct: 0, total: 0 },
    NAT: { attempted: 0, correct: 0, total: 0 },
  };
  for (const result of results) {
    const bucket = byType[result.question.type];
    bucket.total += 1;
    if (result.status !== "UNATTEMPTED") bucket.attempted += 1;
    if (result.isCorrect) bucket.correct += 1;
  }
  const maximumScore = results.reduce((sum, r) => sum + r.question.marks, 0);
  return {
    results, rawScore: Math.round(rawScore * 100) / 100, negativeDrag: Math.round(negativeDrag * 100) / 100,
    maximumScore, sectionBreakdown, byType,
    attempted: attemptedResults.length, correct: results.filter((r) => r.isCorrect).length,
    accuracy: attemptedResults.length ? Math.round((results.filter((r) => r.isCorrect).length / attemptedResults.length) * 1000) / 10 : 0,
    quadrants: attemptedResults.map((r) => ({
      id: r.question.id, time: mock.questionTimesSec[r.question.id] ?? 0,
      correct: r.isCorrect, marks: r.question.marks, sectionId: r.question.sectionId,
      type: r.question.type, status: r.status,
    })),
  };
}

export interface MockAnalysis {
  results: Array<{ question: Question; response?: UserResponse; status: "UNATTEMPTED" | "CORRECT" | "INCORRECT"; isCorrect: boolean; marksAwarded: number; negativeDrag: number }>;
  rawScore: number;
  negativeDrag: number;
  maximumScore: number;
  sectionBreakdown: MockSession["sectionBreakdown"];
  byType: Record<QuestionType, { attempted: number; correct: number; total: number }>;
  attempted: number;
  correct: number;
  accuracy: number;
  quadrants: Array<{ id: string; time: number; correct: boolean; marks: number; sectionId: string; type: QuestionType; status: string }>;
}

export interface QuadrantSummary {
  fastCorrect: number;
  slowCorrect: number;
  fastWrong: number;
  slowWrong: number;
  unattempted: number;
  thresholdSec: number;
}

export function quadrantSummary(mock: MockSession, analysis: MockAnalysis): QuadrantSummary {
  const perQuestion = mock.durationSec / Math.max(1, mock.questionIds.length);
  const summary: QuadrantSummary = { fastCorrect: 0, slowCorrect: 0, fastWrong: 0, slowWrong: 0, unattempted: 0, thresholdSec: Math.round(perQuestion) };
  for (const result of analysis.results) {
    if (result.status === "UNATTEMPTED") { summary.unattempted += 1; continue; }
    const time = mock.questionTimesSec[result.question.id] ?? 0;
    if (result.isCorrect) {
      if (time <= perQuestion) summary.fastCorrect += 1; else summary.slowCorrect += 1;
    } else if (time <= perQuestion) summary.fastWrong += 1; else summary.slowWrong += 1;
  }
  return summary;
}

export function remediationTargets(mock: MockSession, questions: Question[]) {
  const analysis = analyzeMock(mock, questions);
  return analysis.results
    .filter((result) => result.status !== "CORRECT")
    .map((result) => ({ question: result.question, attempted: result.status !== "UNATTEMPTED" }));
}

export function mockStatusLabel(mock: MockSession) {
  if (mock.submittedAt) return "Submitted";
  const elapsed = (Date.now() - new Date(mock.startedAt).getTime()) / 1000;
  if (elapsed >= mock.durationSec) return "Expired";
  return "In progress";
}
