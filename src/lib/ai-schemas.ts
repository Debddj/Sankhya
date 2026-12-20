import { z } from "zod";
import { providerConfigSchema } from "@/db/schemas";

export const tutorRequestSchema = z.object({
  config: providerConfigSchema,
  mode: z.enum(["SOCRATIC", "PROFESSOR", "TRAP_HUNTER", "DRILLMASTER"]),
  message: z.string().trim().max(6000),
  history: z.array(z.object({
    role: z.enum(["USER", "ASSISTANT"]),
    content: z.string().max(4000),
  })).max(16).default([]),
  context: z.object({
    node: z.object({
      id: z.string().min(1).max(120),
      title: z.string().min(1).max(200),
      description: z.string().max(1200),
      examTrapNotes: z.array(z.string().max(500)).max(12),
      sectionId: z.string().max(80).optional(),
      mastery: z.number().min(0).max(100).optional(),
    }).optional(),
    recentErrorTags: z.array(z.enum(["CONCEPT_GAP", "CALCULATION_SLIP", "MISREAD_PROMPT", "TRAP_OPTION", "TIME_PRESSURE"])).max(30).optional(),
    daysRemaining: z.number().int().min(0).max(1000).optional(),
    question: z.object({
      stemLatex: z.string().min(1).max(3000),
      type: z.enum(["MCQ", "MSQ", "NAT"]),
      marks: z.union([z.literal(1), z.literal(2)]),
      hintLadder: z.tuple([z.string().max(800), z.string().max(800), z.string().max(800)]),
      explanationLatex: z.string().max(3000).optional(),
    }).optional(),
  }).default({}),
}).strict();

export const generateRequestSchema = z.object({
  config: providerConfigSchema,
  node: z.object({
    id: z.string().min(1).max(120),
    title: z.string().min(1).max(200),
    description: z.string().max(1200),
    examTrapNotes: z.array(z.string().max(500)).max(12),
    sectionId: z.string().max(80).optional(),
  }),
  difficulty: z.enum(["FOUNDATIONAL", "GATE_STANDARD", "IITM_BOSS"]),
  count: z.number().int().min(1).max(5).default(3),
}).strict();

export type TutorRequestInput = z.infer<typeof tutorRequestSchema>;
export type GenerateRequestInput = z.infer<typeof generateRequestSchema>;

/** Shape we ask a model to produce for a generated practice question. */
export const generatedQuestionSchema = z.object({
  nodeIds: z.array(z.string().min(1)).min(1).max(5).optional(),
  sectionId: z.string().min(1).optional(),
  type: z.enum(["MCQ", "MSQ", "NAT"]),
  marks: z.union([z.literal(1), z.literal(2)]),
  difficulty: z.enum(["FOUNDATIONAL", "GATE_STANDARD", "IITM_BOSS"]).optional(),
  source: z.string().optional(),
  stemLatex: z.string().min(8).max(4000),
  options: z.array(z.object({
    id: z.string().min(1).max(4),
    textLatex: z.string().min(1).max(1000),
    distractorNote: z.string().max(600).catch("").default(""),
  })).max(8).optional().default([]),
  correctAnswer: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  natTolerance: z.tuple([z.number(), z.number()]).optional(),
  hintLadder: z.tuple([z.string().min(1).max(800), z.string().min(1).max(800), z.string().min(1).max(800)]),
  explanationLatex: z.string().min(1).max(4000),
  distractorNotes: z.array(z.string().max(600)).max(10).optional().default([]),
  verificationStatus: z.enum(["PROGRAMMATICALLY_VERIFIED", "MANUALLY_REVIEWED", "UNVERIFIED"]).optional(),
});
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export function toGeneratedQuestionArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["questions", "items", "data"]) {
      if (Array.isArray(record[key])) return record[key] as unknown[];
    }
  }
  return [];
}

/** Extracts the first JSON object or array from a model response, tolerating code fences and prose. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? text).trim();
  const firstArray = candidate.indexOf("[");
  const firstObject = candidate.indexOf("{");
  let start = -1;
  let end = -1;
  if (firstArray !== -1 && (firstObject === -1 || firstArray < firstObject)) {
    start = firstArray;
    end = candidate.lastIndexOf("]");
  } else if (firstObject !== -1) {
    start = firstObject;
    end = candidate.lastIndexOf("}");
  }
  if (start === -1 || end <= start) throw new Error("The model response did not contain JSON.");
  return JSON.parse(candidate.slice(start, end + 1)) as unknown;
}
