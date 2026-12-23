import type { ErrorCategory, QuestionType, SectionId, SyllabusSection } from "@/db/types";
import type { MasteryState } from "./readiness";

export const SECTION_COLOR: Record<SyllabusSection["accent"], string> = {
  math: "var(--math)",
  systems: "var(--systems)",
  ml: "var(--ml)",
  aptitude: "var(--aptitude)",
};

export const SECTION_TITLES: Record<SectionId, string> = {
  "probability-statistics": "Probability & Statistics",
  "linear-algebra": "Linear Algebra",
  "calculus-optimization": "Calculus & Optimization",
  "programming-dsa": "Programming, DSA",
  "database-warehousing": "DBMS & Warehousing",
  "machine-learning": "Machine Learning",
  "artificial-intelligence": "Artificial Intelligence",
  "general-aptitude": "General Aptitude",
};

export const SECTION_TITLE = SECTION_TITLES;

export const MASTERY_COLOR: Record<MasteryState, string> = {
  UNSTARTED: "var(--faint)",
  FRAGILE: "var(--danger)",
  LEARNING: "var(--amber)",
  STRONG: "var(--math)",
  MASTERED: "var(--sage)",
};

export const ERROR_CATEGORIES: Array<{ id: ErrorCategory; label: string; blurb: string }> = [
  { id: "CONCEPT_GAP", label: "Concept gap", blurb: "I did not know the governing idea." },
  { id: "CALCULATION_SLIP", label: "Calculation slip", blurb: "I set it up but arithmetic or algebra slipped." },
  { id: "MISREAD_PROMPT", label: "Misread prompt", blurb: "I missed a keyword: NOT, strictly, rounded, exactly." },
  { id: "TRAP_OPTION", label: "Trap option", blurb: "A distractor matched a tempting shortcut." },
  { id: "TIME_PRESSURE", label: "Time pressure", blurb: "I rushed or ran out of time." },
];

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = { MCQ: "MCQ", MSQ: "MSQ", NAT: "NAT" };

export const TRAP_HINT: Record<ErrorCategory, string> = {
  CONCEPT_GAP: "Re-read the intuition layer, then revisit the prerequisite topic.",
  CALCULATION_SLIP: "Slow down and use the algebraic calculator with intermediate checkpoints.",
  MISREAD_PROMPT: "Underline quantifiers and rounding instructions before solving.",
  TRAP_OPTION: "Explain why the tempting distractor is wrong before choosing.",
  TIME_PRESSURE: "Run a short timed micro-sprint on this topic.",
};

export const KIND_LABEL: Record<string, string> = {
  LEARN: "Learn",
  REVIEW: "FSRS review",
  MOCK: "CBT mock",
  REPAIR: "Error repair",
  REST: "Rest",
};
