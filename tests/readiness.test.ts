import { describe, expect, it } from "vitest";
import { QUESTION_BANK } from "@/data/questions";
import { SYLLABUS_NODE_MAP, SYLLABUS_NODES } from "@/data/syllabus";
import { questionSchema } from "@/db/schemas";
import type { SyllabusNode } from "@/db/types";
import {
  calculateReadiness,
  calculateSectionMetrics,
  isAssessed,
  masteryState,
  nextRecommendedNode,
  nodeMastery,
  prerequisitesMet,
  topicsForQuestion,
  unlockedNodes,
} from "@/lib/readiness";
import { validateSyllabusGraph } from "@/lib/syllabus-graph";
import { createFsrsCard } from "@/lib/fsrs";

function makeTopic(overrides: Partial<SyllabusNode>): SyllabusNode {
  return {
    id: overrides.id ?? "topic-1",
    sectionId: overrides.sectionId ?? "probability-statistics",
    kind: overrides.kind ?? "topic",
    title: overrides.title ?? "Topic",
    description: "",
    parentId: overrides.parentId ?? null,
    sourceText: "",
    prereqIds: overrides.prereqIds ?? [],
    weightageTier: overrides.weightageTier ?? "MEDIUM",
    estimatedMinutes: 25,
    examTrapNotes: [],
    masteryLayers: overrides.masteryLayers ?? [1, 2, 3, 4, 5].map((layer) => ({
      layer: layer as 1 | 2 | 3 | 4 | 5, status: "UNSTARTED", score: null, updatedAt: null,
    })),
    baselineScore: overrides.baselineScore ?? null,
    baselineSource: overrides.baselineSource ?? null,
    lastAssessedAt: null,
    order: overrides.order ?? 1,
  };
}

describe("syllabus DAG and question bank integrity", () => {
  it("has an acyclic, reference-complete syllabus graph", () => {
    expect(validateSyllabusGraph(SYLLABUS_NODES)).toBe(true);
  });

  it("rejects duplicate IDs, missing prerequisites, and cycles", () => {
    const a = makeTopic({ id: "a", prereqIds: ["b"] });
    const b = makeTopic({ id: "b", prereqIds: ["a"] });
    expect(() => validateSyllabusGraph([a, b])).toThrow(/cycle/i);
    expect(() => validateSyllabusGraph([a, a])).toThrow(/Duplicate/i);
    expect(() => validateSyllabusGraph([makeTopic({ id: "x", prereqIds: ["missing"] })])).toThrow(/Missing prerequisite/i);
    expect(() => validateSyllabusGraph([makeTopic({ id: "self", prereqIds: ["self"] })])).toThrow(/Self/i);
  });

  it("validates every seeded question against strict questionSchema and avoids fake PYQ tags", () => {
    expect(QUESTION_BANK.length).toBeGreaterThanOrEqual(65);
    const ids = new Set<string>();
    for (const question of QUESTION_BANK) {
      expect(questionSchema.safeParse(question).success, `Failed schema for ${question.id}`).toBe(true);
      expect(ids.has(question.id), `Duplicate id ${question.id}`).toBe(false);
      ids.add(question.id);
      for (const nodeId of question.nodeIds) {
        expect(SYLLABUS_NODE_MAP.has(nodeId), `Unknown nodeId ${nodeId} in ${question.id}`).toBe(true);
      }
      if (question.source !== "VERIFIED_PYQ") {
        expect(question.yearMeta).toBeUndefined();
      }
    }
  });
});

describe("readiness and mastery layer calculations", () => {
  it("blends baseline and layer scores 40/60 when both exist", () => {
    const unstarted = makeTopic({});
    expect(isAssessed(unstarted)).toBe(false);
    expect(nodeMastery(unstarted)).toBe(0);
    expect(masteryState(unstarted)).toBe("UNSTARTED");

    const baseOnly = makeTopic({ baselineScore: 50 });
    expect(nodeMastery(baseOnly)).toBe(50);
    expect(masteryState(baseOnly)).toBe("LEARNING");

    const layersOnly = makeTopic({
      masteryLayers: [
        { layer: 1, status: "COMPLETE", score: 80, updatedAt: null },
        { layer: 2, status: "COMPLETE", score: 100, updatedAt: null },
        { layer: 3, status: "UNSTARTED", score: null, updatedAt: null },
        { layer: 4, status: "UNSTARTED", score: null, updatedAt: null },
        { layer: 5, status: "UNSTARTED", score: null, updatedAt: null },
      ],
    });
    // Two layers at 80/100 score (80 + 100) / 5 layers = 36 because missing layers count as zero.
    expect(nodeMastery(layersOnly)).toBe(36);
    expect(masteryState(layersOnly)).toBe("FRAGILE");

    const blended = makeTopic({
      baselineScore: 50,
      masteryLayers: [
        { layer: 1, status: "COMPLETE", score: 100, updatedAt: null },
        { layer: 2, status: "UNSTARTED", score: null, updatedAt: null },
        { layer: 3, status: "UNSTARTED", score: null, updatedAt: null },
        { layer: 4, status: "UNSTARTED", score: null, updatedAt: null },
        { layer: 5, status: "UNSTARTED", score: null, updatedAt: null },
      ],
    });
    // 0.4 * 50 baseline + 0.6 * (100 / 5 layers) = 20 + 12 = 32.
    expect(nodeMastery(blended)).toBe(32);
    expect(masteryState(blended)).toBe("FRAGILE");
  });

  it("handles readiness, prerequisites, unlocking, and recommendation", () => {
    const empty = calculateReadiness([]);
    expect(empty).toEqual({ score: null, assessed: 0, total: 0 });

    const t1 = makeTopic({ id: "t1", baselineScore: 30, weightageTier: "FOUNDATION", order: 1 });
    const t2 = makeTopic({ id: "t2", prereqIds: ["t1"], baselineScore: 80, weightageTier: "HIGH", order: 2 });
    const t3 = makeTopic({ id: "t3", baselineScore: 70, weightageTier: "HIGH", order: 3 });

    expect(masteryState(t1)).toBe("FRAGILE");
    expect(calculateReadiness([t1, t2, t3]).score).toBe(60);

    const byId = new Map([[t1.id, t1], [t2.id, t2], [t3.id, t3]]);
    expect(prerequisitesMet(t1, byId)).toBe(true);
    expect(prerequisitesMet(t2, byId)).toBe(false);
    expect(unlockedNodes([t1, t2, t3])).toEqual(new Set(["t1", "t3"]));
    expect(nextRecommendedNode([t1, t2, t3])?.id).toBe("t1");
    expect(topicsForQuestion(["t1", "missing"], byId).map((n) => n.id)).toEqual(["t1"]);

    const now = new Date("2026-12-01T00:00:00.000Z");
    const metrics = calculateSectionMetrics(
      [t1, t2],
      "probability-statistics",
      [createFsrsCard({ id: "c1", nodeId: "t1", frontLatex: "Q", backLatex: "A", cardType: "FORMULA" }, now)],
      now,
    );
    expect(metrics.assessed).toBe(2);
    expect(metrics.mastery).toBe(55);
    expect(metrics.predictedRetention).toBe(100);
  });
});
