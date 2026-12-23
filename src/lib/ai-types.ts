import type { Difficulty, ErrorCategory, ProviderConfig, QuestionType, TutorMessage } from "@/db/types";

export interface TutorNodeContext {
  id: string;
  title: string;
  description: string;
  examTrapNotes: string[];
  sectionId?: string;
  mastery?: number;
}

export interface TutorQuestionContext {
  stemLatex: string;
  type: QuestionType;
  marks: 1 | 2;
  hintLadder: [string, string, string];
  explanationLatex?: string;
}

export interface TutorContext {
  node?: TutorNodeContext;
  recentErrorTags?: ErrorCategory[];
  daysRemaining?: number;
  question?: TutorQuestionContext;
}

export interface TutorChatMessage {
  role: "USER" | "ASSISTANT";
  content: string;
}

export interface TutorRequestPayload {
  config: ProviderConfig;
  mode: TutorMessage["mode"];
  message: string;
  history: TutorChatMessage[];
  context: TutorContext;
}

export interface TutorResponseMeta {
  source: "provider" | "local";
  fallbackReason?: string;
}

export interface GenerateQuestionsPayload {
  config: ProviderConfig;
  node: TutorNodeContext;
  difficulty: Difficulty;
  count: number;
}

export interface GenerateQuestionsResult {
  questions: import("@/db/types").Question[];
  rejected: string[];
}

export const TUTOR_MODES: Array<{ id: TutorMessage["mode"]; label: string; blurb: string }> = [
  { id: "SOCRATIC", label: "Socratic Coach", blurb: "Guides with questions and tiered hints — no spoilers." },
  { id: "PROFESSOR", label: "First-Principles Professor", blurb: "Derivations, conditions and analogies." },
  { id: "TRAP_HUNTER", label: "GATE Trap Hunter", blurb: "Stress-tests MSQ conditions and classic traps." },
  { id: "DRILLMASTER", label: "Rapid Drillmaster", blurb: "High-tempo recall prompts for the final stretch." },
];
