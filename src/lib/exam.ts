import type { DiagnosticSession, Question, UserResponse, UserSettings } from "@/db/types";

export const DEFAULT_EXAM_DATE = "2027-02-14";
export const EXAM_SLOTS = {
  DA1: { start: "09:30", end: "12:30", label: "09:30–12:30 IST" },
  DA2: { start: "14:30", end: "17:30", label: "14:30–17:30 IST" },
} as const;

export const EXAM_PATTERN = {
  durationMinutes: 180,
  questions: 65,
  marks: 100,
  generalAptitude: { questions: 10, marks: 15 },
  coreDa: { questions: 55, marks: 85 },
} as const;

export function getExamInstant(settings: Pick<UserSettings, "examDate" | "examSlot">) {
  return new Date(`${settings.examDate}T${EXAM_SLOTS[settings.examSlot].start}:00+05:30`);
}

export interface CountdownParts {
  totalMilliseconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

export function getCountdown(target: Date, now: Date): CountdownParts {
  const totalMilliseconds = target.getTime() - now.getTime();
  const totalSeconds = Math.max(0, Math.floor(totalMilliseconds / 1000));
  return {
    totalMilliseconds,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    isPast: totalMilliseconds <= 0,
  };
}

export function isValidExamDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export interface ScoreResult {
  status: "UNATTEMPTED" | "CORRECT" | "INCORRECT";
  isCorrect: boolean;
  marksAwarded: number;
  negativeDrag: number;
}

function setsMatch(actual: string[], expected: string[]) {
  const actualSet = new Set(actual);
  return actualSet.size === actual.length &&
    actualSet.size === expected.length &&
    expected.every((value) => actualSet.has(value));
}

export function scoreQuestion(question: Question, response?: UserResponse): ScoreResult {
  if (!response) return { status: "UNATTEMPTED", isCorrect: false, marksAwarded: 0, negativeDrag: 0 };

  if (question.type === "MCQ" && response.kind === "MCQ") {
    if (!response.optionId) return { status: "UNATTEMPTED", isCorrect: false, marksAwarded: 0, negativeDrag: 0 };
    const isCorrect = response.optionId === question.correctAnswer;
    const penalty = isCorrect ? 0 : question.marks / 3;
    return {
      status: isCorrect ? "CORRECT" : "INCORRECT",
      isCorrect,
      marksAwarded: isCorrect ? question.marks : -penalty,
      negativeDrag: penalty,
    };
  }

  if (question.type === "MSQ" && response.kind === "MSQ") {
    if (response.optionIds.length === 0) return { status: "UNATTEMPTED", isCorrect: false, marksAwarded: 0, negativeDrag: 0 };
    const expected = Array.isArray(question.correctAnswer) ? question.correctAnswer : [];
    const isCorrect = setsMatch(response.optionIds, expected);
    return {
      status: isCorrect ? "CORRECT" : "INCORRECT",
      isCorrect,
      marksAwarded: isCorrect ? question.marks : 0,
      negativeDrag: 0,
    };
  }

  if (question.type === "NAT" && response.kind === "NAT") {
    if (!response.value.trim()) return { status: "UNATTEMPTED", isCorrect: false, marksAwarded: 0, negativeDrag: 0 };
    const value = Number(response.value);
    const tolerance = question.natTolerance;
    const isCorrect = Number.isFinite(value) && !!tolerance && value >= tolerance[0] && value <= tolerance[1];
    return {
      status: isCorrect ? "CORRECT" : "INCORRECT",
      isCorrect,
      marksAwarded: isCorrect ? question.marks : 0,
      negativeDrag: 0,
    };
  }

  return { status: "UNATTEMPTED", isCorrect: false, marksAwarded: 0, negativeDrag: 0 };
}

export function scoreDiagnostic(questions: Question[], responses: DiagnosticSession["responses"]) {
  const results = questions.map((question) => ({
    question,
    ...scoreQuestion(question, responses[question.id]),
  }));
  const sectionScores: Record<string, number> = {};
  for (const sectionId of new Set(questions.map((question) => question.sectionId))) {
    const sectionResults = results.filter((result) => result.question.sectionId === sectionId);
    const earned = sectionResults.reduce((sum, result) => sum + (result.isCorrect ? result.question.marks : 0), 0);
    const maximum = sectionResults.reduce((sum, result) => sum + result.question.marks, 0);
    sectionScores[sectionId] = maximum ? Math.round((earned / maximum) * 1000) / 10 : 0;
  }
  return {
    results,
    rawScore: Math.round(results.reduce((sum, result) => sum + result.marksAwarded, 0) * 100) / 100,
    maximumScore: results.reduce((sum, result) => sum + result.question.marks, 0),
    sectionScores,
  };
}
