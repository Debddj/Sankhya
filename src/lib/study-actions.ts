import { db } from "@/db/database";
import type {
  AttemptLog, Confidence, DiagnosticSession, ErrorCategory, ErrorEntry, FormulaEntry,
  FSRSCard, KnowledgeDocument, MockSession, Question, StudyBlock, SyllabusNode, UserResponse,
} from "@/db/types";
import { getExamInstant, scoreDiagnostic, scoreQuestion } from "./exam";
import { createFsrsCard, reviewCard, type ReviewRating } from "./fsrs";
import { answerText } from "./practice";
import { clamp, createId, DAY_MS } from "./utils";

const nowIso = () => new Date().toISOString();

export async function updateMasteryLayer(
  nodeId: string,
  layer: 1 | 2 | 3 | 4 | 5,
  score: number | null,
  status?: "UNSTARTED" | "LEARNING" | "COMPLETE",
) {
  const node = await db.syllabusNodes.get(nodeId);
  if (!node) return;
  const stamp = nowIso();
  const layers = node.masteryLayers.map((entry) => (
    entry.layer === layer
      ? {
        ...entry,
        score: score === null ? null : Math.round(clamp(score)),
        status: status ?? (score === null ? "UNSTARTED" : score >= 80 ? "COMPLETE" : "LEARNING"),
        updatedAt: stamp,
      }
      : entry
  ));
  await db.syllabusNodes.put({ ...node, masteryLayers: layers, lastAssessedAt: stamp });
}

export async function markLayerStudied(nodeId: string, layer: 1 | 2 | 3 | 4 | 5) {
  const node = await db.syllabusNodes.get(nodeId);
  if (!node) return;
  const existing = node.masteryLayers.find((entry) => entry.layer === layer);
  const score = Math.max(existing?.score ?? 0, layer === 5 ? 90 : 75);
  await updateMasteryLayer(nodeId, layer, score, "COMPLETE");
}

export async function recordFeynmanCheck(nodeId: string, text: string) {
  const content = text.trim();
  if (!content) throw new Error("Write a short explanation before submitting the Feynman check.");
  const stamp = nowIso();
  await db.notes.put({ id: `feynman_${nodeId}`, nodeId, content, updatedAt: stamp });
  await updateMasteryLayer(nodeId, 5, content.length > 60 ? 90 : 72, "COMPLETE");
}

export async function saveNote(nodeId: string, content: string) {
  await db.notes.put({ id: `note_${nodeId}`, nodeId, content, updatedAt: nowIso() });
}

const HINT_FACTORS = [1, 0.85, 0.7, 0.55] as const;

export function hintFactor(hintsUsed = 0) {
  const index = Math.min(3, Math.max(0, Math.round(hintsUsed)));
  return HINT_FACTORS[index]!;
}

/** Recomputes practice layers 3 (Socratic accuracy) and 4 (calibration) from every attempted answer. */
async function refreshPracticeLayers(nodeId: string) {
  const node = await db.syllabusNodes.get(nodeId);
  if (!node || node.kind !== "topic") return;
  const questionById = new Map(
    (await db.questions.toArray())
      .filter((question) => question.nodeIds.includes(nodeId))
      .map((question) => [question.id, question]),
  );
  const attempts = (await db.attempts.toArray()).filter((attempt) => {
    const question = questionById.get(attempt.questionId);
    return !!question && scoreQuestion(question, attempt.userResponse).status !== "UNATTEMPTED";
  });
  if (!attempts.length) return;
  let correctScore = 0;
  let calibrationScore = 0;
  for (const attempt of attempts) {
    if (attempt.isCorrect) {
      const factor = hintFactor(attempt.hintsUsed);
      correctScore += factor;
      calibrationScore += 90 * factor;
    }
  }
  const accuracy = (correctScore / attempts.length) * 100;
  const calibration = calibrationScore / attempts.length;
  await updateMasteryLayer(nodeId, 3, accuracy, accuracy >= 80 && attempts.length >= 2 ? "COMPLETE" : "LEARNING");
  await updateMasteryLayer(nodeId, 4, calibration, calibration >= 80 && attempts.length >= 2 ? "COMPLETE" : "LEARNING");
}

export async function ensureMissedCard(question: Question): Promise<FSRSCard> {
  const id = `card_${question.id}`;
  const existing = await db.fsrsCards.get(id);
  if (existing) return existing;
  const card = createFsrsCard({
    id,
    nodeId: question.nodeIds[0] ?? question.sectionId,
    frontLatex: `**${question.type} · ${question.marks} mark${question.marks === 1 ? "" : "s"}**\n\n${question.stemLatex}${question.codeBlock ? `\n\n\`\`\`${question.codeBlock.language}\n${question.codeBlock.code}\n\`\`\`` : ""}`,
    backLatex: `**Answer:** ${answerText(question)}\n\n${question.explanationLatex}`,
    cardType: "MISSED_QUESTION",
  });
  await db.fsrsCards.put(card);
  return card;
}

export interface PracticeAttemptInput {
  question: Question;
  response: UserResponse;
  confidence?: Confidence;
  timeSpentSec: number;
  hintsUsed?: number;
  errorCategory?: ErrorCategory;
  reflectionNote?: string;
  sessionId?: string;
}

export async function recordPracticeAttempt(input: PracticeAttemptInput) {
  const { question, response, confidence, timeSpentSec, hintsUsed = 0, errorCategory, reflectionNote = "", sessionId } = input;
  const result = scoreQuestion(question, response);
  const attempt: AttemptLog = {
    id: createId("att"),
    questionId: question.id,
    sessionId,
    userResponse: response,
    confidence,
    isCorrect: result.isCorrect,
    marksAwarded: result.marksAwarded,
    timeSpentSec: Math.max(0, Math.round(timeSpentSec)),
    hintsUsed: Math.min(3, Math.max(0, Math.round(hintsUsed))),
    errorCategory,
    timestamp: nowIso(),
  };
  await db.attempts.put(attempt);

  for (const nodeId of question.nodeIds) await refreshPracticeLayers(nodeId);

  let card: FSRSCard | null = null;
  if (!result.isCorrect) card = await ensureMissedCard(question);

  let error: ErrorEntry | null = null;
  if (!result.isCorrect && errorCategory) {
    error = {
      id: createId("err"),
      questionId: question.id,
      attemptId: attempt.id,
      category: errorCategory,
      reflectionNote: reflectionNote.trim(),
      resolved: false,
      linkedFsrsCardId: card?.id ?? `card_${question.id}`,
    };
    await db.errors.put(error);
  }
  return { attempt, error, card, result };
}

/** Tags an already-logged attempt with an error category without creating a duplicate attempt. */
export async function tagAttemptError(input: {
  question: Question;
  attemptId: string;
  errorCategory: ErrorCategory;
  reflectionNote?: string;
}) {
  const card = await ensureMissedCard(input.question);
  const error: ErrorEntry = {
    id: createId("err"),
    questionId: input.question.id,
    attemptId: input.attemptId,
    category: input.errorCategory,
    reflectionNote: (input.reflectionNote ?? "").trim(),
    resolved: false,
    linkedFsrsCardId: card.id,
  };
  await db.errors.put(error);
  return error;
}

export async function setErrorResolved(id: string, resolved: boolean) {
  const entry = await db.errors.get(id);
  if (entry) await db.errors.put({ ...entry, resolved });
}

export async function updateErrorReflection(id: string, reflectionNote: string) {
  const entry = await db.errors.get(id);
  if (entry) await db.errors.put({ ...entry, reflectionNote: reflectionNote.trim() });
}

export async function deleteErrorEntry(id: string) {
  await db.errors.delete(id);
}

export async function rateFsrsCard(cardId: string, rating: ReviewRating) {
  const [card, settings] = await Promise.all([db.fsrsCards.get(cardId), db.settings.get("singleton")]);
  if (!card) throw new Error("That review card no longer exists.");
  const now = new Date();
  const exam = settings ? getExamInstant(settings) : undefined;
  const updated = reviewCard(card, rating, now, exam);
  await db.fsrsCards.put(updated);
  if (updated.nodeId) {
    const node = await db.syllabusNodes.get(updated.nodeId);
    if (node && (rating === "GOOD" || rating === "EASY")) {
      const current = node.masteryLayers.find((entry) => entry.layer === 5)?.score ?? 60;
      await updateMasteryLayer(node.id, 5, Math.min(100, Math.max(current, 80)), "COMPLETE");
    }
  }
  return updated;
}

export async function addFsrsCard(input: Pick<FSRSCard, "nodeId" | "frontLatex" | "backLatex" | "cardType">) {
  const card = createFsrsCard({ id: createId("card"), ...input });
  await db.fsrsCards.put(card);
  return card;
}

export async function deleteFsrsCard(id: string) {
  await db.fsrsCards.delete(id);
}

export async function upsertFormula(input: Pick<FormulaEntry, "id" | "nodeId" | "sectionId" | "title" | "formulaLatex" | "note">) {
  const existing = await db.formulas.get(input.id);
  const entry: FormulaEntry = {
    ...input,
    pinned: existing?.pinned ?? true,
    updatedAt: nowIso(),
  };
  await db.formulas.put(entry);
  return entry;
}

export async function toggleFormulaPin(id: string) {
  const entry = await db.formulas.get(id);
  if (entry) await db.formulas.put({ ...entry, pinned: !entry.pinned, updatedAt: nowIso() });
}

export async function deleteFormula(id: string) {
  await db.formulas.delete(id);
}

export interface DiagnosticSubmission {
  id: string;
  questions: Question[];
  responses: Record<string, UserResponse>;
  questionTimesSec: Record<string, number>;
  startedAt: string;
}

export async function completeDiagnostic(submission: DiagnosticSubmission) {
  const summary = scoreDiagnostic(submission.questions, submission.responses);
  const completedAt = nowIso();
  const session: DiagnosticSession = {
    id: submission.id,
    mode: "QUESTIONS",
    status: "COMPLETED",
    questionIds: submission.questions.map((question) => question.id),
    responses: submission.responses,
    questionTimesSec: submission.questionTimesSec,
    currentIndex: 0,
    startedAt: submission.startedAt,
    deadlineAt: null,
    completedAt,
    rawScore: summary.rawScore,
    maximumScore: summary.maximumScore,
    sectionScores: summary.sectionScores,
    selfRatings: {},
  };
  await db.diagnostics.put(session);

  const nodes = await db.syllabusNodes.toArray();
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const changed = new Map<string, SyllabusNode>();
  for (const result of summary.results) {
    for (const nodeId of result.question.nodeIds) {
      const node = byId.get(nodeId);
      if (!node || node.kind !== "topic") continue;
      changed.set(nodeId, {
        ...node,
        baselineScore: result.isCorrect ? 90 : 25,
        baselineSource: "DIAGNOSTIC",
        lastAssessedAt: completedAt,
      });
    }
  }
  if (changed.size) await db.syllabusNodes.bulkPut([...changed.values()]);

  // Diagnostic answers also feed the same practice mastery layers as practice and mocks.
  for (const result of summary.results) {
    if (result.status === "UNATTEMPTED") continue;
    const response = submission.responses[result.question.id];
    if (!response) continue;
    const attempt: AttemptLog = {
      id: createId("att"),
      questionId: result.question.id,
      sessionId: submission.id,
      userResponse: response,
      isCorrect: result.isCorrect,
      marksAwarded: result.marksAwarded,
      timeSpentSec: Math.max(0, Math.round(submission.questionTimesSec[result.question.id] ?? 0)),
      hintsUsed: 0,
      timestamp: completedAt,
    };
    await db.attempts.put(attempt);
    for (const nodeId of result.question.nodeIds) await refreshPracticeLayers(nodeId);
  }
  return { session, summary };
}

export async function applySelfRatings(ratings: Record<string, number>) {
  const completedAt = nowIso();
  const nodes = await db.syllabusNodes.toArray();
  const topics = nodes.filter((node) => node.kind === "topic");
  const updated: SyllabusNode[] = [];
  const sectionBuckets = new Map<string, number[]>();
  for (const node of topics) {
    const rating = ratings[node.id];
    if (rating === undefined) continue;
    const score = Math.round(clamp(rating));
    updated.push({ ...node, baselineScore: score, baselineSource: "SELF_RATING", lastAssessedAt: completedAt });
    sectionBuckets.set(node.sectionId, [...(sectionBuckets.get(node.sectionId) ?? []), score]);
  }
  if (updated.length) await db.syllabusNodes.bulkPut(updated);
  const sectionScores: Record<string, number> = {};
  for (const [sectionId, values] of sectionBuckets) {
    sectionScores[sectionId] = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }
  const session: DiagnosticSession = {
    id: createId("diag"),
    mode: "SELF_RATING",
    status: "COMPLETED",
    questionIds: [],
    responses: {},
    questionTimesSec: {},
    currentIndex: 0,
    startedAt: completedAt,
    deadlineAt: null,
    completedAt,
    rawScore: null,
    maximumScore: null,
    sectionScores,
    selfRatings: ratings,
  };
  await db.diagnostics.put(session);
  return session;
}

export function blockElapsedSec(block: StudyBlock, now: Date) {
  const running = block.status === "RUNNING" && block.resumedAt
    ? Math.max(0, (now.getTime() - new Date(block.resumedAt).getTime()) / 1000)
    : 0;
  return block.accumulatedSec + running;
}

export async function startFocusBlock(kind: StudyBlock["kind"]) {
  const now = new Date();
  const active = await db.studyBlocks.filter((block) => block.status === "RUNNING" || block.status === "PAUSED").toArray();
  for (const block of active) {
    await db.studyBlocks.put({
      ...block,
      accumulatedSec: Math.round(blockElapsedSec(block, now)),
      status: "COMPLETED",
      endedAt: now.toISOString(),
      resumedAt: null,
    });
  }
  const block: StudyBlock = {
    id: createId("block"),
    nodeId: null,
    kind,
    targetMinutes: kind === "POMODORO" ? 25 : 90,
    startedAt: now.toISOString(),
    accumulatedSec: 0,
    resumedAt: now.toISOString(),
    endedAt: null,
    status: "RUNNING",
  };
  await db.studyBlocks.put(block);
  return block;
}

export async function toggleStudyBlock(blockId: string) {
  const block = await db.studyBlocks.get(blockId);
  if (!block) return;
  const now = new Date();
  if (block.status === "RUNNING") {
    await db.studyBlocks.put({
      ...block,
      accumulatedSec: Math.round(blockElapsedSec(block, now)),
      status: "PAUSED",
      resumedAt: null,
    });
  } else if (block.status === "PAUSED") {
    await db.studyBlocks.put({ ...block, status: "RUNNING", resumedAt: now.toISOString() });
  }
}

export async function finishStudyBlock(blockId: string) {
  const block = await db.studyBlocks.get(blockId);
  if (!block) return;
  const now = new Date();
  await db.studyBlocks.put({
    ...block,
    accumulatedSec: Math.round(blockElapsedSec(block, now)),
    status: "COMPLETED",
    endedAt: now.toISOString(),
    resumedAt: null,
  });
}

export async function discardStudyBlock(blockId: string) {
  await db.studyBlocks.delete(blockId);
}

export async function remediateMock(mock: MockSession, questions: Question[]) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const existing = await db.attempts.where("sessionId").equals(mock.id).toArray();
  const alreadyLogged = new Set(existing.map((attempt) => attempt.questionId));
  let created = 0;
  for (const questionId of mock.questionIds) {
    const question = byId.get(questionId);
    if (!question || alreadyLogged.has(questionId)) continue;
    const response = mock.responses[questionId];
    const result = scoreQuestion(question, response);
    if (result.status === "UNATTEMPTED" || !response) continue;
    const time = mock.questionTimesSec[questionId] ?? 0;
    const category: ErrorCategory | undefined = result.status === "CORRECT"
      ? undefined
      : question.type === "MCQ" ? "TRAP_OPTION" : "CONCEPT_GAP";
    await recordPracticeAttempt({
      question,
      response,
      timeSpentSec: time,
      errorCategory: category,
      reflectionNote: category ? `From mock: ${mock.title}` : undefined,
      sessionId: mock.id,
    });
    created += 1;
  }
  return created;
}

export async function saveKnowledgeDocument(input: Omit<KnowledgeDocument, "id" | "createdAt">) {
  const document: KnowledgeDocument = { ...input, id: createId("doc"), createdAt: nowIso() };
  await db.documents.put(document);
  return document;
}

export async function deleteKnowledgeDocument(id: string) {
  await db.documents.delete(id);
}

export function daysToExam(settings: { examDate: string; examSlot: "DA1" | "DA2" }, now: Date) {
  const exam = getExamInstant(settings);
  return Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / DAY_MS));
}
