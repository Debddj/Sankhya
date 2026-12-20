import { describe, expect, it } from "vitest";
import { SYLLABUS_NODES } from "@/data/syllabus";
import { defaultSettings } from "@/db/schemas";
import { createFsrsCard } from "@/lib/fsrs";
import {
  buildAdaptivePlan,
  phaseDateRanges,
  phaseForDay,
  studyOrder,
  summarizePlan,
} from "@/lib/planner";

describe("adaptive 4-phase planner", () => {
  it("maps day ratios into phases 1 through 4", () => {
    expect(phaseForDay(0, 100)).toBe(1);
    expect(phaseForDay(29, 100)).toBe(1);
    expect(phaseForDay(30, 100)).toBe(2);
    expect(phaseForDay(64, 100)).toBe(2);
    expect(phaseForDay(65, 100)).toBe(3);
    expect(phaseForDay(84, 100)).toBe(3);
    expect(phaseForDay(85, 100)).toBe(4);
    expect(phaseForDay(99, 100)).toBe(4);
  });

  it("orders prerequisites before dependents in studyOrder", () => {
    const ordered = studyOrder(SYLLABUS_NODES);
    const indexById = new Map(ordered.map((node, index) => [node.id, index]));
    for (const node of ordered) {
      const myIndex = indexById.get(node.id)!;
      for (const prereq of node.prereqIds) {
        const prereqIndex = indexById.get(prereq);
        if (prereqIndex !== undefined) {
          expect(prereqIndex).toBeLessThan(myIndex);
        }
      }
    }
  });

  it("builds rest, review, mock, repair, and learn blocks within daily budget", () => {
    const now = new Date("2026-12-20T00:00:00.000Z");
    const settings = { ...defaultSettings, examDate: "2027-02-14", dailyMinutes: 240 };
    const dueCard = createFsrsCard({
      id: "due-1",
      nodeId: "bayes-theorem",
      frontLatex: "Q",
      backLatex: "A",
      cardType: "FORMULA",
    }, now);

    const plan = buildAdaptivePlan(SYLLABUS_NODES, [dueCard], settings, now);
    expect(plan.length).toBeGreaterThan(0);

    const summary = summarizePlan(plan);
    expect(summary.days).toBeGreaterThan(40);
    expect(summary.byKind.REST).toBeGreaterThan(0);
    expect(summary.byKind.MOCK).toBeGreaterThan(0);
    expect(summary.byKind.REVIEW).toBeGreaterThan(0);
    expect(summary.byKind.REPAIR).toBeGreaterThan(0);
    expect(summary.byKind.LEARN).toBeGreaterThan(0);

    const minutesByDay = new Map<string, number>();
    for (const block of plan) {
      minutesByDay.set(block.date, (minutesByDay.get(block.date) ?? 0) + block.minutes);
    }
    for (const total of minutesByDay.values()) {
      expect(total).toBeLessThanOrEqual(settings.dailyMinutes);
    }

    const ranges = phaseDateRanges(plan);
    expect(ranges.size).toBe(4);
    expect(ranges.get(1)!.start <= ranges.get(4)!.end).toBe(true);
  });

  it("returns empty plan when exam date is already past", () => {
    const settings = { ...defaultSettings, examDate: "2026-01-01" };
    const plan = buildAdaptivePlan(SYLLABUS_NODES, [], settings, new Date("2026-12-19T00:00:00.000Z"));
    expect(plan).toEqual([]);
  });
});
