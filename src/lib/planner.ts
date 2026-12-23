import type { FSRSCard, SyllabusNode, UserSettings } from "@/db/types";
import { getExamInstant, isValidExamDate } from "./exam";
import { nodeMastery, topicNodes } from "./readiness";
import { DAY_MS, toDateKey } from "./utils";

function dayNumber(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return Math.floor(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) / DAY_MS);
}

function daysBetween(fromKey: string, toKey: string) {
  return dayNumber(toKey) - dayNumber(fromKey);
}

function addDaysToKey(key: string, days: number) {
  return new Date((dayNumber(key) + days) * DAY_MS).toISOString().slice(0, 10);
}

function weekdayOfKey(key: string) {
  return new Date(dayNumber(key) * DAY_MS).getUTCDay();
}

/** Fixed calendar day the plan started on; falls back to today until persisted. */
export function resolvePlanStartDate(settings: Pick<UserSettings, "planStartDate">, now: Date) {
  const candidate = settings.planStartDate;
  return candidate && isValidExamDate(candidate) ? candidate : toDateKey(now);
}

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

export function currentPlanPhase(settings: UserSettings, now: Date): 1 | 2 | 3 | 4 {
  const exam = getExamInstant(settings);
  if (exam.getTime() <= now.getTime()) return 4;
  if (!settings.planStartDate || !isValidExamDate(settings.planStartDate)) {
    const total = Math.max(1, daysBetween(toDateKey(now), settings.examDate));
    return phaseForDay(0, total);
  }
  const totalDays = Math.max(1, daysBetween(settings.planStartDate, settings.examDate));
  const dayIndex = Math.max(0, daysBetween(settings.planStartDate, toDateKey(now)));
  if (dayIndex >= totalDays) return 4;
  return phaseForDay(dayIndex, totalDays);
}

export function buildAdaptivePlan(nodes: SyllabusNode[], cards: FSRSCard[], settings: UserSettings, now = new Date()): PlanBlock[] {
  const exam = getExamInstant(settings);
  const today = toDateKey(now);
  const examKey = settings.examDate;
  const planStart = resolvePlanStartDate(settings, now);
  const firstDate = daysBetween(today, planStart) > 0 ? planStart : today;
  const firstDayIndex = Math.max(0, daysBetween(planStart, firstDate));
  const totalDays = Math.max(1, daysBetween(planStart, examKey));
  const remainingDays = Math.max(0, daysBetween(firstDate, examKey));
  if (exam.getTime() <= now.getTime() || remainingDays === 0) return [];

  const daily = Math.max(30, settings.dailyMinutes);
  const orderedTopics = studyOrder(nodes);
  const openTopics = orderedTopics.filter((node) => nodeMastery(node) < 85);
  const pool = openTopics.length ? openTopics : orderedTopics;
  const blocks: PlanBlock[] = [];
  let cursor = 0;

  for (let offset = 0; offset < remainingDays; offset++) {
    const dayIndex = firstDayIndex + offset;
    if (dayIndex >= totalDays) break;
    const phase = phaseForDay(dayIndex, totalDays);
    const date = addDaysToKey(firstDate, offset);
    const weekday = weekdayOfKey(date);
    const dayDate = new Date(`${date}T12:00:00Z`);

    if (weekday === 0) {
      blocks.push({ date, phase, kind: "REST", nodeId: null, minutes: Math.min(30, daily) });
      continue;
    }

    let used = 0;
    if (phase >= 3 && dayIndex % 7 === 2) {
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
        const dueCard = dueToday[dayIndex % Math.max(1, dueToday.length)];
        const chosenNodeId = dueCard?.nodeId ?? pool[cursor % Math.max(1, pool.length)]?.id ?? null;
        const minutes = Math.min(phase === 4 ? 75 : 45, daily - used);
        blocks.push({ date, phase, kind: "REVIEW", nodeId: chosenNodeId, minutes });
        used += minutes;
      }
    }

    let safety = 0;
    while (used < daily && pool.length > 0 && safety < 64) {
      safety += 1;
      const node = pool[cursor++ % pool.length]!;
      const budget = daily - used;
      const nodeMinutes = Math.max(10, node.estimatedMinutes || 25);
      const minutes = Math.min(nodeMinutes, budget);
      const kind: PlanBlock["kind"] = phase === 4 ? "REVIEW" : phase === 3 ? "REPAIR" : "LEARN";
      blocks.push({ date, phase, kind, nodeId: node.id, minutes });
      used += minutes;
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
