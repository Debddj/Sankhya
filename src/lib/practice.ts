import type { AttemptLog, Difficulty, Question, QuestionType, SectionId } from "@/db/types";
import { shuffleDeterministic } from "./utils";

export type PracticeMode = "UNTIMED" | "SPRINT" | "TRAP_HUNTER";

export interface PracticeFilters {
  sectionId?: SectionId | null;
  nodeId?: string | null;
  type?: QuestionType | null;
  difficulty?: Difficulty | null;
  mode?: PracticeMode;
  limit?: number;
  seed?: number;
}

export const PRACTICE_MODES: Array<{ id: PracticeMode; label: string; blurb: string; minutes: number | null }> = [
  { id: "UNTIMED", label: "Untimed Mastery", blurb: "Hint ladder, confidence tag and error taxonomy at your pace.", minutes: null },
  { id: "SPRINT", label: "10-Min Speed Sprint", blurb: "A timed set of 12 mixed items to build exam tempo.", minutes: 10 },
  { id: "TRAP_HUNTER", label: "Trap Hunter", blurb: "Prioritizes MSQ and higher-weightage items with trap-heavy stems.", minutes: null },
];

export function filterPracticeQuestions(bank: Question[], filters: PracticeFilters = {}): Question[] {
  const { sectionId, nodeId, type, difficulty, mode = "UNTIMED", limit, seed = 17 } = filters;
  let pool = bank.filter((question) => (
    (!sectionId || question.sectionId === sectionId) &&
    (!nodeId || question.nodeIds.includes(nodeId)) &&
    (!type || question.type === type) &&
    (!difficulty || question.difficulty === difficulty)
  ));
  if (mode === "SPRINT") {
    pool = shuffleDeterministic(pool, seed).slice(0, limit ?? 12);
  } else if (mode === "TRAP_HUNTER") {
    const score = (question: Question) =>
      (question.type === "MSQ" ? 4 : 0) + (question.marks === 2 ? 2 : 0) + (question.difficulty === "IITM_BOSS" ? 3 : 0);
    pool = [...pool].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id)).slice(0, limit ?? 12);
  } else if (limit) {
    pool = pool.slice(0, limit);
  }
  return pool;
}

export function answerText(question: Question) {
  if (question.type === "NAT") return typeof question.correctAnswer === "string" ? question.correctAnswer : question.correctAnswer.join(", ");
  const answers = Array.isArray(question.correctAnswer) ? question.correctAnswer : [question.correctAnswer];
  const options = question.options.filter((option) => answers.includes(option.id));
  if (!options.length) return answers.join(", ");
  return options.map((option) => `${option.id.toUpperCase()}. ${option.textLatex}`).join(question.type === "MSQ" ? "  ·  " : "");
}

export function provenanceLabel(question: Question) {
  if (question.source === "VERIFIED_PYQ" && question.yearMeta) {
    return `Verified PYQ · ${question.yearMeta.year} ${question.yearMeta.session}`;
  }
  if (question.source === "AI_SYNTHESIZED") return "AI-synthesized · GATE-calibrated · unverified";
  return "Curated seed · GATE-calibrated";
}

export function isGradedCorrect(question: Question, response: Parameters<typeof import("./exam").scoreQuestion>[1]) {
  return import("./exam").then(({ scoreQuestion }) => scoreQuestion(question, response));
}

export function confidenceStats(attempts: AttemptLog[]) {
  const confident = attempts.filter((attempt) => attempt.confidence === "SURE");
  const guessing = attempts.filter((attempt) => attempt.confidence === "GUESSING");
  const educated = attempts.filter((attempt) => attempt.confidence === "EDUCATED");
  const rate = (subset: AttemptLog[]) => subset.length
    ? Math.round((subset.filter((attempt) => attempt.isCorrect).length / subset.length) * 1000) / 10
    : null;
  return {
    tagged: attempts.filter((attempt) => !!attempt.confidence).length,
    sureAccuracy: rate(confident), educatedAccuracy: rate(educated), guessingAccuracy: rate(guessing),
    overconfidentPct: confident.length
      ? Math.round((confident.filter((attempt) => !attempt.isCorrect).length / confident.length) * 1000) / 10
      : null,
  };
}

export interface SessionOutcome {
  answered: number;
  correct: number;
  marksEarned: number;
  negativeDrag: number;
  accuracy: number;
}

export function summarizeOutcomes(results: Array<{ isCorrect: boolean; marksAwarded: number; negativeDrag: number; status: string }>): SessionOutcome {
  const answered = results.filter((result) => result.status !== "UNATTEMPTED").length;
  const correct = results.filter((result) => result.isCorrect).length;
  const marksEarned = results.reduce((sum, result) => sum + result.marksAwarded, 0);
  const negativeDrag = results.reduce((sum, result) => sum + result.negativeDrag, 0);
  return {
    answered, correct,
    marksEarned: Math.round(marksEarned * 100) / 100,
    negativeDrag: Math.round(negativeDrag * 100) / 100,
    accuracy: answered ? Math.round((correct / answered) * 1000) / 10 : 0,
  };
}
