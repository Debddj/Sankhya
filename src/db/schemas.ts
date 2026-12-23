import { z } from "zod";
import { DEFAULT_EXAM_DATE, isValidExamDate } from "@/lib/exam";
import { isAllowedProviderEndpoint } from "@/lib/provider-endpoints";
import type { UserSettings } from "./types";

export const sectionIdSchema = z.enum([
  "probability-statistics",
  "linear-algebra",
  "calculus-optimization",
  "programming-dsa",
  "database-warehousing",
  "machine-learning",
  "artificial-intelligence",
  "general-aptitude",
]);

export const providerConfigSchema = z.object({
  provider: z.enum(["NONE", "GEMINI", "OPENAI", "ANTHROPIC", "OLLAMA"]),
  model: z.string().max(120).optional(),
  endpoint: z.string().max(500).optional(),
  apiKey: z.string().max(500).optional(),
}).strict().superRefine((config, ctx) => {
  if (!isAllowedProviderEndpoint(config.provider, config.endpoint)) {
    ctx.addIssue({ code: "custom", path: ["endpoint"], message: "Endpoint host is not allowed for this provider" });
  }
});

export const userSettingsSchema = z.object({
  id: z.literal("singleton"),
  productName: z.string().trim().min(1).max(40),
  examDate: z.string().refine(isValidExamDate, "Enter a valid calendar date"),
  examSlot: z.enum(["DA1", "DA2"]),
  dailyMinutes: z.number().int().min(30).max(960),
  planStartDate: z.string().refine(isValidExamDate, "Enter a valid plan start date").optional(),
  providerConfig: providerConfigSchema,
  theme: z.enum(["DARK", "LIGHT", "SYSTEM"]),
  mouseOnlyCalc: z.boolean(),
  updatedAt: z.string().datetime(),
}).strict();

export const defaultSettings: UserSettings = {
  id: "singleton",
  productName: "Sankhya",
  examDate: DEFAULT_EXAM_DATE,
  examSlot: "DA1",
  dailyMinutes: 240,
  providerConfig: { provider: "NONE" },
  theme: "DARK",
  mouseOnlyCalc: false,
  updatedAt: new Date(0).toISOString(),
};

const optionSchema = z.object({
  id: z.string().min(1),
  textLatex: z.string().min(1),
  distractorNote: z.string(),
}).strict();

export const questionSchema = z.object({
  id: z.string().min(1),
  nodeIds: z.array(z.string().min(1)).min(1),
  sectionId: z.string().min(1),
  gaSubSection: z.enum(["VERBAL", "QUANTITATIVE", "ANALYTICAL", "SPATIAL"]).optional(),
  type: z.enum(["MCQ", "MSQ", "NAT"]),
  marks: z.union([z.literal(1), z.literal(2)]),
  difficulty: z.enum(["FOUNDATIONAL", "GATE_STANDARD", "IITM_BOSS"]),
  source: z.enum(["VERIFIED_PYQ", "AI_SYNTHESIZED", "CURATED_SEED"]),
  yearMeta: z.object({
    year: z.number().int(),
    session: z.string(),
    questionNumber: z.number().int().optional(),
  }).optional(),
  stemLatex: z.string().min(1),
  codeBlock: z.object({
    language: z.enum(["python", "sql", "text"]),
    code: z.string(),
  }).optional(),
  options: z.array(optionSchema),
  correctAnswer: z.union([z.string(), z.array(z.string())]),
  natTolerance: z.tuple([z.number(), z.number()]).optional(),
  hintLadder: z.tuple([z.string(), z.string(), z.string()]),
  explanationLatex: z.string().min(1),
  distractorNotes: z.array(z.string()),
  verificationStatus: z.enum(["PROGRAMMATICALLY_VERIFIED", "MANUALLY_REVIEWED", "UNVERIFIED"]),
}).strict().superRefine((q, c) => {
  const ids = new Set(q.options.map((o) => o.id));
  if (ids.size !== q.options.length) c.addIssue({ code: "custom", message: "Option IDs must be unique" });
  if (q.type === "NAT") {
    if (q.options.length || !q.natTolerance) c.addIssue({ code: "custom", message: "NAT requires tolerance and no options" });
    if (q.natTolerance && q.natTolerance[0] > q.natTolerance[1]) c.addIssue({ code: "custom", message: "NAT tolerance must be ordered" });
    if (typeof q.correctAnswer !== "string" || !Number.isFinite(Number(q.correctAnswer))) {
      c.addIssue({ code: "custom", message: "NAT answer must be numeric" });
    }
  } else {
    if (q.options.length < 2 || q.natTolerance) c.addIssue({ code: "custom", message: "Choice questions need options and no tolerance" });
    const answers = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer];
    if (q.type === "MCQ" && (typeof q.correctAnswer !== "string" || answers.length !== 1)) {
      c.addIssue({ code: "custom", message: "MCQ needs one answer" });
    }
    if (q.type === "MSQ" && (!Array.isArray(q.correctAnswer) || !answers.length)) {
      c.addIssue({ code: "custom", message: "MSQ needs an answer set" });
    }
    if (!answers.every((value) => ids.has(value))) c.addIssue({ code: "custom", message: "Unknown answer option" });
  }
  if (q.source === "VERIFIED_PYQ" && !q.yearMeta) c.addIssue({ code: "custom", message: "Verified PYQ requires year metadata" });
  if (q.source !== "VERIFIED_PYQ" && q.yearMeta) c.addIssue({ code: "custom", message: "Only verified PYQ can claim year metadata" });
});

const masteryLayerSchema = z.object({
  layer: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  status: z.enum(["UNSTARTED", "LEARNING", "COMPLETE"]),
  score: z.number().min(0).max(100).nullable(),
  updatedAt: z.string().nullable(),
}).strict();

export const syllabusNodeSchema = z.object({
  id: z.string().min(1),
  sectionId: sectionIdSchema,
  kind: z.enum(["section", "module", "topic"]),
  title: z.string().min(1),
  description: z.string(),
  parentId: z.string().nullable(),
  sourceText: z.string(),
  prereqIds: z.array(z.string()),
  weightageTier: z.enum(["HIGH", "MEDIUM", "FOUNDATION"]),
  estimatedMinutes: z.number().min(0),
  examTrapNotes: z.array(z.string()),
  masteryLayers: z.array(masteryLayerSchema).length(5),
  baselineScore: z.number().min(0).max(100).nullable(),
  baselineSource: z.enum(["DIAGNOSTIC", "SELF_RATING"]).nullable(),
  lastAssessedAt: z.string().nullable(),
  isPoissonCrossTag: z.boolean().optional(),
  crossModuleIds: z.array(z.string()).optional(),
  order: z.number(),
}).strict();

export const userResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("MCQ"), optionId: z.string().nullable() }).strict(),
  z.object({ kind: z.literal("MSQ"), optionIds: z.array(z.string()) }).strict(),
  z.object({ kind: z.literal("NAT"), value: z.string() }).strict(),
]);

const errorCategorySchema = z.enum(["CONCEPT_GAP", "CALCULATION_SLIP", "MISREAD_PROMPT", "TRAP_OPTION", "TIME_PRESSURE"]);

export const attemptLogSchema = z.object({
  id: z.string().min(1),
  questionId: z.string().min(1),
  sessionId: z.string().optional(),
  userResponse: userResponseSchema,
  confidence: z.enum(["SURE", "EDUCATED", "GUESSING"]).optional(),
  isCorrect: z.boolean(),
  marksAwarded: z.number(),
  timeSpentSec: z.number().min(0),
  hintsUsed: z.number().int().min(0).max(3).optional(),
  errorCategory: errorCategorySchema.optional(),
  timestamp: z.string().min(1),
}).strict();

export const fsrsCardSchema = z.object({
  id: z.string().min(1),
  nodeId: z.string().min(1),
  frontLatex: z.string(),
  backLatex: z.string(),
  cardType: z.enum(["FORMULA", "THEOREM", "EDGE_CASE", "MISSED_QUESTION"]),
  stability: z.number(),
  difficulty: z.number(),
  elapsedDays: z.number(),
  scheduledDays: z.number(),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  dueDate: z.string().min(1),
  lastReview: z.string().nullable(),
}).strict();

export const mockSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  mode: z.enum(["FULL", "SECTIONAL", "SPRINT"]),
  slotType: z.enum(["DA1", "DA2"]),
  questionIds: z.array(z.string()),
  paletteStates: z.record(z.string(), z.enum([
    "NOT_VISITED", "NOT_ANSWERED", "ANSWERED", "MARKED_FOR_REVIEW", "ANSWERED_AND_MARKED_FOR_REVIEW",
  ])),
  startedAt: z.string().min(1),
  submittedAt: z.string().nullable(),
  rawScore: z.number().nullable(),
  negativeDrag: z.number().nullable(),
  sectionBreakdown: z.record(z.string(), z.object({ score: z.number(), maximum: z.number() }).strict()),
  durationSec: z.number().min(0),
  responses: z.record(z.string(), userResponseSchema),
  questionTimesSec: z.record(z.string(), z.number().min(0)),
  currentIndex: z.number().int().min(0),
}).strict();

export const errorEntrySchema = z.object({
  id: z.string().min(1),
  questionId: z.string().min(1),
  attemptId: z.string().min(1),
  category: errorCategorySchema,
  reflectionNote: z.string(),
  resolved: z.boolean(),
  linkedFsrsCardId: z.string().nullable(),
}).strict();

export const studyBlockSchema = z.object({
  id: z.string().min(1),
  nodeId: z.string().nullable(),
  kind: z.enum(["POMODORO", "DEEP_WORK"]),
  targetMinutes: z.union([z.literal(25), z.literal(90)]),
  startedAt: z.string().min(1),
  accumulatedSec: z.number().min(0),
  resumedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  status: z.enum(["RUNNING", "PAUSED", "COMPLETED"]),
}).strict();

export const diagnosticSessionSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(["QUESTIONS", "SELF_RATING"]),
  status: z.enum(["IN_PROGRESS", "COMPLETED"]),
  questionIds: z.array(z.string()),
  responses: z.record(z.string(), userResponseSchema),
  questionTimesSec: z.record(z.string(), z.number().min(0)),
  currentIndex: z.number().int().min(0),
  startedAt: z.string().min(1),
  deadlineAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  rawScore: z.number().nullable(),
  maximumScore: z.number().nullable(),
  sectionScores: z.record(z.string(), z.number()),
  selfRatings: z.record(z.string(), z.number()),
}).strict();

export const formulaEntrySchema = z.object({
  id: z.string().min(1),
  nodeId: z.string().min(1),
  sectionId: sectionIdSchema,
  title: z.string().min(1),
  formulaLatex: z.string().min(1),
  note: z.string(),
  pinned: z.boolean(),
  updatedAt: z.string().min(1),
}).strict();

export const studyNoteSchema = z.object({
  id: z.string().min(1),
  nodeId: z.string().min(1),
  content: z.string(),
  updatedAt: z.string().min(1),
}).strict();

export const knowledgeDocumentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["NOTES", "PYQ"]),
  content: z.string(),
  metadata: z.object({
    year: z.number().int().optional(),
    session: z.string().optional(),
  }).strict(),
  createdAt: z.string().min(1),
}).strict();

export const tutorMessageSchema = z.object({
  id: z.string().min(1),
  nodeId: z.string().nullable(),
  role: z.enum(["USER", "ASSISTANT"]),
  mode: z.enum(["SOCRATIC", "PROFESSOR", "TRAP_HUNTER", "DRILLMASTER"]),
  content: z.string(),
  createdAt: z.string().min(1),
}).strict();

export const seedMetadataSchema = z.object({
  id: z.string().min(1),
  value: z.string(),
}).strict();

export const tableSchemas = {
  syllabusNodes: syllabusNodeSchema,
  questions: questionSchema,
  attempts: attemptLogSchema,
  fsrsCards: fsrsCardSchema,
  mocks: mockSessionSchema,
  errors: errorEntrySchema,
  studyBlocks: studyBlockSchema,
  settings: userSettingsSchema,
  diagnostics: diagnosticSessionSchema,
  formulas: formulaEntrySchema,
  notes: studyNoteSchema,
  documents: knowledgeDocumentSchema,
  tutorMessages: tutorMessageSchema,
  metadata: seedMetadataSchema,
} as const;
