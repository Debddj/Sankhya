import type { Difficulty, Question, QuestionOption, SectionId } from "@/db/types";

export function options(...values: string[]): QuestionOption[] {
  return values.map((textLatex, index) => ({ id: String.fromCharCode(97 + index), textLatex, distractorNote: "" }));
}

interface SeedInput {
  id: string;
  node: string;
  section: SectionId;
  type?: Question["type"];
  marks?: 1 | 2;
  difficulty?: Difficulty;
  stem: string;
  choices?: string[];
  answer: string | string[];
  tolerance?: [number, number];
  hints: [string, string, string];
  explanation: string;
  ga?: Question["gaSubSection"];
  code?: Question["codeBlock"];
}

export function seed(input: SeedInput): Question {
  const type = input.type ?? "MCQ";
  return {
    id: input.id, nodeIds: [input.node], sectionId: input.section, gaSubSection: input.ga,
    type, marks: input.marks ?? 1, difficulty: input.difficulty ?? "GATE_STANDARD",
    source: "CURATED_SEED", stemLatex: input.stem, codeBlock: input.code,
    options: type === "NAT" ? [] : options(...(input.choices ?? [])),
    correctAnswer: input.answer, natTolerance: input.tolerance,
    hintLadder: input.hints, explanationLatex: input.explanation,
    distractorNotes: [], verificationStatus: "MANUALLY_REVIEWED",
  };
}
