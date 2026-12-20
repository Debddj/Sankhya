import type { AttemptLog, ErrorEntry, FSRSCard, MockSession, Question, SectionId, SyllabusNode, UserSettings } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { AT_RISK_THRESHOLD, dueCards, projectedRetrievability } from "./fsrs";
import { getExamInstant } from "./exam";
import { analyzeMock } from "./mocks";
import { calculateSectionMetrics, isAssessed, MASTERED_THRESHOLD, nextRecommendedNode, nodeMastery, topicNodes } from "./readiness";
import { formatMinutes } from "./utils";

export type MissionKind = "REPAIR" | "REVIEW" | "LEARN" | "DRILL" | "MOCK" | "CALIBRATE";

export interface Mission {
  id: string;
  kind: MissionKind;
  title: string;
  subtitle: string;
  minutes: number;
  href: string;
  tone: "danger" | "amber" | "accent" | "math" | "sage";
}

export interface DashboardInput {
  nodes: SyllabusNode[];
  cards: FSRSCard[];
  errors: ErrorEntry[];
  attempts: AttemptLog[];
  mocks: MockSession[];
  questions: Question[];
  settings: UserSettings;
  now: Date;
}

export function safeExamInstant(settings: Pick<UserSettings, "examDate" | "examSlot">) {
  try {
    return getExamInstant(settings);
  } catch {
    return new Date();
  }
}

export function buildMissionQueue(input: DashboardInput): Mission[] {
  const { nodes, cards, errors, mocks, settings, now } = input;
  const missions: Mission[] = [];
  const openErrors = errors
    .filter((entry) => !entry.resolved)
    .sort((a, b) => Number(b.category === "CONCEPT_GAP") - Number(a.category === "CONCEPT_GAP"));

  if (openErrors.length) {
    const top = openErrors[0]!;
    missions.push({
      id: "repair",
      kind: "REPAIR",
      title: openErrors.length === 1 ? "Repair 1 open error" : `Repair ${openErrors.length} open errors`,
      subtitle: `${top.reflectionNote || top.category.replace(/_/g, " ").toLowerCase()} · start with the Error Vault`,
      minutes: Math.min(40, 12 + openErrors.length * 4),
      href: "/review?tab=errors",
      tone: "danger",
    });
  }

  const due = dueCards(cards, now);
  if (due.length) {
    missions.push({
      id: "review",
      kind: "REVIEW",
      title: `FSRS review · ${due.length} card${due.length === 1 ? "" : "s"} due`,
      subtitle: "Protect today's retrievability before new learning.",
      minutes: Math.min(35, Math.max(8, due.length * 3)),
      href: "/review?tab=deck",
      tone: "amber",
    });
  }

  const nextNode = nextRecommendedNode(nodes);
  if (nextNode) {
    const state = isAssessed(nextNode) ? `${nodeMastery(nextNode)}% mastery` : "Not yet studied";
    missions.push({
      id: `learn-${nextNode.id}`,
      kind: "LEARN",
      title: `Atelier · ${nextNode.title}`,
      subtitle: `${nextNode.weightageTier === "HIGH" ? "High weightage" : nextNode.weightageTier === "MEDIUM" ? "Medium weightage" : "Foundation"} · ${state}`,
      minutes: Math.min(45, nextNode.estimatedMinutes || 25),
      href: `/atelier?node=${encodeURIComponent(nextNode.id)}`,
      tone: "accent",
    });
  }

  missions.push({
    id: "drill",
    kind: "DRILL",
    title: "10-question timed sprint",
    subtitle: openErrors.length ? "Mixed tempo drill after error repair." : "Keep calculation speed sharp across sections.",
    minutes: 10,
    href: "/practice?mode=SPRINT",
    tone: "math",
  });

  const exam = safeExamInstant(settings);
  const submitted = mocks.filter((mock) => mock.submittedAt);
  const phase = exam.getTime() > now.getTime() ? phaseForRemaining(settings, now) : 4;
  if (phase >= 3 || submitted.length === 0) {
    const lastMock = submitted.sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""))[0];
    missions.push({
      id: "mock",
      kind: "MOCK",
      title: submitted.length === 0 ? "Baseline sectional mock" : "Next CBT mock",
      subtitle: lastMock
        ? `Last: ${lastMock.title} · ${lastMock.rawScore ?? 0} marks`
        : "Condition your exam-day pacing in exam mode.",
      minutes: lastMock ? 30 : 30,
      href: "/mocks",
      tone: "sage",
    });
  }

  return missions.slice(0, 5);
}

function phaseForRemaining(settings: UserSettings, now: Date) {
  const exam = safeExamInstant(settings);
  const total = 58;
  const days = Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / 86_400_000));
  const ratio = 1 - Math.min(1, days / total);
  return ratio < 0.3 ? 1 : ratio < 0.65 ? 2 : ratio < 0.85 ? 3 : 4;
}

export interface SectionRoi {
  id: SectionId;
  number: number | "GA";
  title: string;
  shortTitle: string;
  accent: "math" | "systems" | "ml" | "aptitude";
  mastery: number | null;
  retention: number | null;
  mockAccuracy: number | null;
  nextTopic: { id: string; title: string; mastery: number } | null;
  assessed: number;
  total: number;
}

export function sectionRoiMatrix(input: Pick<DashboardInput, "nodes" | "cards" | "mocks" | "questions" | "now">): SectionRoi[] {
  const { nodes, cards, mocks, questions, now } = input;
  return SYLLABUS_SECTIONS.map((section) => {
    const metrics = calculateSectionMetrics(nodes, section.id, cards, now);
    let attempted = 0;
    let correct = 0;
    let mockAccuracy: number | null = null;
    for (const mock of mocks) {
      if (!mock.submittedAt) continue;
      const analysis = analyzeMock(mock, questions);
      for (const result of analysis.results) {
        if (result.question.sectionId !== section.id) continue;
        if (result.status === "UNATTEMPTED") continue;
        attempted += 1;
        if (result.isCorrect) correct += 1;
      }
    }
    if (attempted > 0) mockAccuracy = Math.round((correct / attempted) * 1000) / 10;
    const topics = topicNodes(nodes).filter((node) => node.sectionId === section.id);
    const next = [...topics]
      .filter((node) => nodeMastery(node) < MASTERED_THRESHOLD)
      .sort((a, b) => nodeMastery(a) - nodeMastery(b) || a.order - b.order)[0];
    return {
      ...section,
      mastery: metrics.mastery,
      retention: metrics.predictedRetention,
      mockAccuracy,
      nextTopic: next ? { id: next.id, title: next.title, mastery: nodeMastery(next) } : null,
      assessed: metrics.assessed,
      total: metrics.total,
    };
  });
}

export function atRiskList(cards: FSRSCard[], nodes: SyllabusNode[], now: Date, exam: Date) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return cards
    .map((card) => ({ card, projected: projectedRetrievability(card, now, exam), node: byId.get(card.nodeId) }))
    .filter((entry) => entry.projected < AT_RISK_THRESHOLD)
    .sort((a, b) => a.projected - b.projected);
}

export function todayMinutes(blocks: Array<{ kind: string; minutes: number }>) {
  return blocks.reduce((sum, block) => sum + block.minutes, 0);
}

export function dailyRhythmSummary(blocks: Array<{ date?: string; startedAt?: string; accumulatedSec: number }>, todayKey: string) {
  const today = blocks.filter((block) => (block.date ?? block.startedAt?.slice(0, 10)) === todayKey);
  const seconds = today.reduce((sum, block) => sum + block.accumulatedSec, 0);
  return { sessions: today.length, seconds, label: formatMinutes(seconds / 60) };
}
