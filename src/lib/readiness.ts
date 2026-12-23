import type { FSRSCard, SectionId, SyllabusNode } from "@/db/types";
import { currentRetrievability } from "./fsrs";

export const UNLOCK_THRESHOLD = 60;
export const MASTERED_THRESHOLD = 85;

export function topicNodes(nodes: SyllabusNode[]) {
  return nodes.filter((node) => node.kind === "topic");
}

export function isAssessed(node: SyllabusNode) {
  return node.baselineScore !== null || node.masteryLayers.some((layer) => layer.score !== null || layer.status !== "UNSTARTED");
}

export const MASTERY_LAYER_COUNT = 5;

/** Effective 0–100 mastery blending the diagnostic baseline with all five mastery layers (missing layers count as 0). */
export function nodeMastery(node: SyllabusNode) {
  const hasLayerEvidence = node.masteryLayers.some((layer) => layer.score !== null);
  const layerScore = hasLayerEvidence
    ? node.masteryLayers.reduce((sum, layer) => sum + (layer.score ?? 0), 0) / MASTERY_LAYER_COUNT
    : null;
  if (node.baselineScore === null && layerScore === null) return 0;
  if (node.baselineScore === null) return Math.round(layerScore ?? 0);
  if (layerScore === null) return node.baselineScore;
  return Math.round(0.4 * node.baselineScore + 0.6 * layerScore);
}

export type MasteryState = "UNSTARTED" | "FRAGILE" | "LEARNING" | "STRONG" | "MASTERED";

export function masteryState(node: SyllabusNode): MasteryState {
  if (!isAssessed(node)) return "UNSTARTED";
  const score = nodeMastery(node);
  if (score < 40) return "FRAGILE";
  if (score < 60) return "LEARNING";
  if (score < MASTERED_THRESHOLD) return "STRONG";
  return "MASTERED";
}

export const MASTERY_STATE_LABEL: Record<MasteryState, string> = {
  UNSTARTED: "Unstarted",
  FRAGILE: "Fragile",
  LEARNING: "Learning",
  STRONG: "Strong",
  MASTERED: "Mastered",
};

export function calculateReadiness(nodes: SyllabusNode[]) {
  const topics = topicNodes(nodes);
  if (!topics.length) return { score: null, assessed: 0, total: 0 };
  const assessed = topics.filter(isAssessed).length;
  if (!assessed) return { score: null, assessed: 0, total: topics.length };
  const total = topics.reduce((sum, node) => sum + nodeMastery(node), 0);
  return { score: Math.round((total / topics.length) * 10) / 10, assessed, total: topics.length };
}

export function calculateSectionMetrics(nodes: SyllabusNode[], sectionId: SectionId, cards: FSRSCard[] = [], now = new Date()) {
  const allTopics = topicNodes(nodes).filter((node) => node.sectionId === sectionId);
  const assessedTopics = allTopics.filter(isAssessed);
  const sectionNodeIds = new Set(allTopics.map((node) => node.id));
  const sectionCards = cards.filter((card) => sectionNodeIds.has(card.nodeId));
  return {
    mastery: assessedTopics.length
      ? Math.round(allTopics.reduce((sum, node) => sum + nodeMastery(node), 0) / allTopics.length)
      : null,
    assessed: assessedTopics.length,
    total: allTopics.length,
    predictedRetention: sectionCards.length
      ? Math.round(sectionCards.reduce((sum, card) => sum + currentRetrievability(card, now), 0) / sectionCards.length * 100)
      : null,
    mockAccuracy: null as number | null,
  };
}

export function prerequisitesMet(node: SyllabusNode, nodesById: Map<string, SyllabusNode>) {
  return node.prereqIds.every((id) => {
    const prerequisite = nodesById.get(id);
    return !prerequisite || prerequisite.kind !== "topic" || nodeMastery(prerequisite) >= UNLOCK_THRESHOLD;
  });
}

export function unlockedNodes(nodes: SyllabusNode[]) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  return new Set(topicNodes(nodes).filter((node) => prerequisitesMet(node, nodesById)).map((node) => node.id));
}

export function nextRecommendedNode(nodes: SyllabusNode[], sectionId?: SectionId) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const candidates = topicNodes(nodes).filter((node) =>
    (!sectionId || node.sectionId === sectionId) &&
    nodeMastery(node) < MASTERED_THRESHOLD &&
    prerequisitesMet(node, nodesById),
  );
  const weight = { HIGH: 20, MEDIUM: 10, FOUNDATION: 0 } as const;
  return [...candidates].sort((a, b) => {
    const scoreA = nodeMastery(a) - weight[a.weightageTier];
    const scoreB = nodeMastery(b) - weight[b.weightageTier];
    return scoreA - scoreB || a.order - b.order;
  })[0] ?? null;
}

export function topicsForQuestion(nodeIds: string[], nodesById: Map<string, SyllabusNode>) {
  return nodeIds
    .map((id) => nodesById.get(id))
    .filter((node): node is SyllabusNode => !!node && node.kind === "topic");
}
