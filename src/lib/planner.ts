import type { FSRSCard, SyllabusNode, UserSettings } from "@/db/types";
import { getExamInstant } from "./exam";
import { nodeMastery, topicNodes } from "./readiness";
import { DAY_MS, toDateKey } from "./utils";

export interface PlanBlock {
  date: string;
  phase: 1 | 2 | 3 | 4;
  kind: "LEARN" | "REVIEW" | "MOCK" | "REPAIR" | "REST";
  nodeId: string | null;
  minutes: number;
}

export interface PlanPhase {
  phase: 1 | 2 | 3 | 4;
  name: string;
  range: string;
  share: number;
  description: string;
}

export const PLAN_PHASES: PlanPhase[] = [
  { phase: 1, name: "Foundation & High-ROI Gaps", range: "first 30%", share: 0.3,
    description: "Close weak high-weightage math and prerequisite gaps while FSRS accumulates early reviews." },
  { phase: 2, name: "Core Synthesis & Drill Precision", range: "next 35%", share: 0.35,
    description: "Cover the remaining core sections and GA with dense MCQ/MSQ/NAT drilling." },
  { phase: 3, name: "Authentic CBT Mock Conditioning", range: "next 20%", share: 0.2,
    description: "Weekly full-length timed mocks in your DA1/DA2 window, interleaved with error repair." },
  { phase: 4, name: "Taper & Memory Lock", range: "final 15%", share: 0.15,
    description: "No new heavy topics — FSRS reviews, Error Vault zero, formula recall and calm pacing." },
];

export function phaseForDay(dayIndex: number, totalDays: number): 1 | 2 | 3 | 4 {
  const ratio = dayIndex / Math.max(1, totalDays);
  return ratio < 0.3 ? 1 : ratio < 0.65 ? 2 : ratio < 0.85 ? 3 : 4;
}

/** Stable topological order by syllabus sequence, so prerequisite topics are always scheduled earlier. */
export function studyOrder(nodes: SyllabusNode[]) {
  const topics = topicNodes(nodes).sort((a, b) => a.order - b.order);
  const topicIds = new Set(topics.map((node) => node.id));
  const visited = new Set<string>();
  const ordered: SyllabusNode[] = [];
  const byId = new Map(topics.map((node) => [node.id, node]));
  const visit = (node: SyllabusNode) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    for (const prerequisite of node.prereqIds) {
      const parent = byId.get(prerequisite);
      if (parent && topicIds.has(parent.id)) visit(parent);
    }
    ordered.push(node);
  };
  for (const node of topics) visit(node);
  return ordered;
}

export function buildAdaptivePlan(nodes: SyllabusNode[], cards: FSRSCard[], settings: UserSettings, now = new Date()): PlanBlock[] {
  const exam = getExamInstant(settings);
  const days = Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / DAY_MS));
  const daily = Math.max(30, settings.dailyMinutes);
  const orderedTopics = studyOrder(nodes);
  const openTopics = orderedTopics.filter((node) => nodeMastery(node) < 85);
  const pool = openTopics.length ? openTopics : orderedTopics;
  const blocks: PlanBlock[] = [];
  let cursor = 0;

  for (let day = 0; day < days; day++) {
    const phase = phaseForDay(day, days);
    const dayDate = new Date(now.getTime() + day * DAY_MS);
    const date = toDateKey(dayDate);
    const weekday = dayDate.getDay();

    if (weekday === 0) {
      blocks.push({ date, phase, kind: "REST", nodeId: null, minutes: Math.min(30, daily) });
      continue;
    }

    let used = 0;
    if (phase >= 3 && day % 7 === 2) {
      const minutes = Math.min(180, daily);
      blocks.push({ date, phase, kind: "MOCK", nodeId: null, minutes });
      used += minutes;
    }

    const dueUpTo = dayDate.getTime() + DAY_MS;
    const dueToday = cards
      .filter((card) => new Date(card.dueDate).getTime() <= dueUpTo)
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    if (phase === 4 || dueToday.length > 0) {
      if (used < daily) {
        const dueCard = dueToday[day % Math.max(1, dueToday.length)];
        const chosenNodeId = dueCard?.nodeId ?? pool[cursor % pool.length]?.id ?? null;
        const minutes = Math.min(phase === 4 ? 75 : 45, daily - used);
        blocks.push({ date, phase, kind: "REVIEW", nodeId: chosenNodeId, minutes });
        used += minutes;
      }
    }

    if (used < daily && pool.length > 0) {
      const node = pool[cursor++ % pool.length]!;
      const budget = daily - used;
      const minutes = Math.max(10, Math.min(node.estimatedMinutes || 25, budget));
      blocks.push({ date, phase, kind: phase === 3 ? "REPAIR" : "LEARN", nodeId: node.id, minutes });
    }
  }

  return blocks;
}

export function summarizePlan(blocks: PlanBlock[]) {
  const byKind: Record<PlanBlock["kind"], number> = { LEARN: 0, REVIEW: 0, MOCK: 0, REPAIR: 0, REST: 0 };
  const byPhase: Record<PlanPhase["phase"], number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const block of blocks) {
    byKind[block.kind] += block.minutes;
    byPhase[block.phase] += block.minutes;
  }
  return {
    days: new Set(blocks.map((block) => block.date)).size,
    totalMinutes: blocks.reduce((sum, block) => sum + block.minutes, 0),
    byKind,
    byPhase,
  };
}

export function phaseDateRanges(blocks: PlanBlock[]) {
  const ranges = new Map<PlanPhase["phase"], { start: string; end: string; days: number }>();
  for (const block of blocks) {
    const current = ranges.get(block.phase);
    if (!current) ranges.set(block.phase, { start: block.date, end: block.date, days: 1 });
    else {
      current.end = block.date;
      current.days += 1;
    }
  }
  return ranges;
}
