import type { FSRSCard } from "@/db/types";
import { clamp, DAY_MS } from "./utils";

export type ReviewRating = "AGAIN" | "HARD" | "GOOD" | "EASY";
export const ratingValue: Record<ReviewRating, number> = { AGAIN: 1, HARD: 2, GOOD: 3, EASY: 4 };
export const RETENTION_TARGET = 0.9;
export const AT_RISK_THRESHOLD = 0.85;
const W = [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61];
const DAY = DAY_MS;
const DECAY = -0.5;
const FACTOR = 19 / 81;

/** FSRS power-law forgetting curve: R(t, S) = (1 + 19/81 · t/S)^(-0.5). */
export const retrievability = (card: Pick<FSRSCard, "stability">, elapsedDays: number) =>
  Math.pow(1 + (19 / 81) * Math.max(0, elapsedDays) / Math.max(0.01, card.stability), -0.5);

export function elapsedDaysSince(card: Pick<FSRSCard, "lastReview">, now = new Date()) {
  if (!card.lastReview) return 0;
  return Math.max(0, (now.getTime() - new Date(card.lastReview).getTime()) / DAY);
}

export function currentRetrievability(card: FSRSCard, now = new Date()) {
  return retrievability(card, elapsedDaysSince(card, now));
}

export function projectedRetrievability(card: FSRSCard, now: Date, target: Date) {
  if (target.getTime() <= now.getTime()) return currentRetrievability(card, now);
  const futureElapsed = elapsedDaysSince(card, now) + (target.getTime() - now.getTime()) / DAY;
  return retrievability(card, futureElapsed);
}

export function createFsrsCard(input: Pick<FSRSCard, "id" | "nodeId" | "frontLatex" | "backLatex" | "cardType">, now = new Date()): FSRSCard {
  return { ...input, stability: 0.4, difficulty: 5, elapsedDays: 0, scheduledDays: 0, reps: 0, lapses: 0,
    dueDate: now.toISOString(), lastReview: null };
}

export function reviewCard(card: FSRSCard, rating: ReviewRating, now = new Date(), examInstant?: Date): FSRSCard {
  const grade = ratingValue[rating];
  const elapsed = elapsedDaysSince(card, now);
  const recall = retrievability(card, elapsed);
  let stability: number;
  let difficulty: number;
  if (card.reps === 0) {
    stability = W[grade - 1]!;
    difficulty = clamp(W[4]! - (grade - 3) * W[5]!, 1, 10);
  } else {
    const rawDifficulty = card.difficulty - W[6]! * (grade - 3);
    difficulty = clamp(W[7]! * (W[4]! - rawDifficulty) + rawDifficulty, 1, 10);
    if (rating === "AGAIN") {
      stability = Math.min(card.stability, W[11]! * Math.pow(difficulty, -W[12]!) *
        (Math.pow(card.stability + 1, W[13]!) - 1) * Math.exp(W[14]! * (1 - recall)));
    } else {
      const hard = rating === "HARD" ? W[15]! : 1;
      const easy = rating === "EASY" ? W[16]! : 1;
      stability = card.stability * (1 + Math.exp(W[8]!) * (11 - difficulty) * Math.pow(card.stability, -W[9]!) *
        (Math.exp(W[10]! * (1 - recall)) - 1) * hard * easy);
    }
  }
  stability = clamp(stability, 0.1, 3650);
  const desired = Math.max(1, Math.round(stability / FACTOR * (Math.pow(RETENTION_TARGET, 1 / DECAY) - 1)));
  const daysToExam = examInstant
    ? Math.max(0, Math.floor((examInstant.getTime() - now.getTime()) / DAY))
    : 3650;
  const scheduledDays = Math.min(desired, daysToExam);
  return { ...card, stability, difficulty, elapsedDays: elapsed, scheduledDays, reps: card.reps + 1,
    lapses: card.lapses + (rating === "AGAIN" ? 1 : 0), lastReview: now.toISOString(),
    dueDate: new Date(now.getTime() + scheduledDays * DAY).toISOString() };
}

export function isDue(card: FSRSCard, now = new Date()) {
  return new Date(card.dueDate).getTime() <= now.getTime();
}

export function dueCards(cards: FSRSCard[], now = new Date()) {
  return cards.filter((card) => isDue(card, now)).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
}

/** Cards whose predicted retrievability on exam day drops below the threshold. */
export function atRiskCards(cards: FSRSCard[], now: Date, examInstant: Date, threshold = AT_RISK_THRESHOLD) {
  return cards
    .filter((card) => projectedRetrievability(card, now, examInstant) < threshold)
    .map((card) => ({ card, projected: projectedRetrievability(card, now, examInstant) }))
    .sort((a, b) => a.projected - b.projected);
}

export function previewIntervals(card: FSRSCard, now: Date, examInstant?: Date): Record<ReviewRating, number> {
  return {
    AGAIN: reviewCard(card, "AGAIN", now, examInstant).scheduledDays,
    HARD: reviewCard(card, "HARD", now, examInstant).scheduledDays,
    GOOD: reviewCard(card, "GOOD", now, examInstant).scheduledDays,
    EASY: reviewCard(card, "EASY", now, examInstant).scheduledDays,
  };
}

export function formatInterval(days: number) {
  if (days <= 0) return "today";
  if (days === 1) return "1 day";
  if (days < 30) return `${days} days`;
  const months = Math.round(days / 30);
  return months <= 1 ? "1 month" : `${months} months`;
}
