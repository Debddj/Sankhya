import { describe, expect, it } from "vitest";
import {
  atRiskCards,
  createFsrsCard,
  currentRetrievability,
  dueCards,
  elapsedDaysSince,
  formatInterval,
  isDue,
  previewIntervals,
  projectedRetrievability,
  retrievability,
  reviewCard,
} from "@/lib/fsrs";

const DAY_MS = 86_400_000;
const baseNow = new Date("2026-12-01T00:00:00.000Z");

describe("FSRS power-law memory model", () => {
  it("computes retrievability at 0 and S days accurately", () => {
    expect(retrievability({ stability: 10 }, 0)).toBe(1);
    expect(retrievability({ stability: 10 }, 10)).toBeCloseTo(0.9, 6);
    expect(retrievability({ stability: 10 }, 40)).toBeLessThan(0.9);
  });

  it("handles new cards and elapsed day projections", () => {
    const card = createFsrsCard({
      id: "c1",
      nodeId: "bayes-theorem",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "FORMULA",
    }, baseNow);
    expect(card.reps).toBe(0);
    expect(elapsedDaysSince(card, baseNow)).toBe(0);
    expect(currentRetrievability(card, baseNow)).toBe(1);
    expect(isDue(card, baseNow)).toBe(true);
    expect(isDue(card, new Date(baseNow.getTime() - 1000))).toBe(false);

    const later = new Date(baseNow.getTime() + 10 * DAY_MS);
    expect(projectedRetrievability(card, baseNow, later)).toBeLessThan(1);
    expect(projectedRetrievability(card, later, baseNow)).toBe(1);
  });

  it("increases stability on GOOD/EASY and logs lapses on AGAIN", () => {
    const fresh = createFsrsCard({
      id: "c1",
      nodeId: "svd",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "THEOREM",
    }, baseNow);

    const firstGood = reviewCard(fresh, "GOOD", baseNow);
    expect(firstGood.reps).toBe(1);
    expect(firstGood.lapses).toBe(0);
    expect(firstGood.scheduledDays).toBeGreaterThanOrEqual(1);

    const reviewAt = new Date(baseNow.getTime() + firstGood.scheduledDays * DAY_MS);
    const secondEasy = reviewCard(firstGood, "EASY", reviewAt);
    expect(secondEasy.stability).toBeGreaterThan(firstGood.stability);
    expect(secondEasy.scheduledDays).toBeGreaterThanOrEqual(firstGood.scheduledDays);

    const lapse = reviewCard(secondEasy, "AGAIN", new Date(reviewAt.getTime() + 5 * DAY_MS));
    expect(lapse.lapses).toBe(1);
    expect(lapse.stability).toBeLessThanOrEqual(secondEasy.stability);
  });

  it("clamps scheduled review intervals to exam date", () => {
    const fresh = createFsrsCard({
      id: "c-clamp",
      nodeId: "bayes-theorem",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "FORMULA",
    }, baseNow);
    const examSoon = new Date(baseNow.getTime() + 3 * DAY_MS);
    const easy = reviewCard(fresh, "EASY", baseNow, examSoon);
    expect(easy.scheduledDays).toBeLessThanOrEqual(3);
    expect(new Date(easy.dueDate).getTime()).toBeLessThanOrEqual(examSoon.getTime());

    const preview = previewIntervals(fresh, baseNow, examSoon);
    expect(preview.EASY).toBeLessThanOrEqual(3);
    expect(preview.GOOD).toBeLessThanOrEqual(3);
    expect(preview.HARD).toBeLessThanOrEqual(3);
    expect(preview.AGAIN).toBeLessThanOrEqual(3);
  });

  it("sorts due and at-risk cards correctly", () => {
    const older = createFsrsCard({ id: "old", nodeId: "n1", frontLatex: "Q", backLatex: "A", cardType: "FORMULA" }, new Date(baseNow.getTime() - 5 * DAY_MS));
    const newer = createFsrsCard({ id: "new", nodeId: "n2", frontLatex: "Q", backLatex: "A", cardType: "FORMULA" }, new Date(baseNow.getTime() - DAY_MS));
    const future = { ...createFsrsCard({ id: "fut", nodeId: "n3", frontLatex: "Q", backLatex: "A", cardType: "FORMULA" }, baseNow), dueDate: new Date(baseNow.getTime() + 10 * DAY_MS).toISOString(), stability: 1000, lastReview: baseNow.toISOString() };

    expect(dueCards([newer, future, older], baseNow).map((c) => c.id)).toEqual(["old", "new"]);
    const exam = new Date(baseNow.getTime() + 60 * DAY_MS);
    const risks = atRiskCards([future, older], baseNow, exam);
    expect(risks.map((entry) => entry.card.id)).toEqual(["old"]);
  });

  it("formats intervals in human-readable units", () => {
    expect(formatInterval(0)).toBe("today");
    expect(formatInterval(1)).toBe("1 day");
    expect(formatInterval(12)).toBe("12 days");
    expect(formatInterval(30)).toBe("1 month");
    expect(formatInterval(90)).toBe("3 months");
  });
});
