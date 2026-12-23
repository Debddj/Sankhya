import type { Difficulty, Question, QuestionOption, SectionId } from "@/db/types";

export function options(...values: string[]): QuestionOption[] {
  return values.map((textLatex, index) => ({ id: optionId(index), textLatex, distractorNote: "" }));
}

function optionId(index: number) {
  return index < 26 ? String.fromCharCode(97 + index) : `o${index + 1}`;
}

function hashId(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 16;
  return hash >>> 0 || 1;
}

function permutation(length: number, seed: number) {
  const order = Array.from({ length }, (_, index) => index);
  let state = seed >>> 0;
  for (let index = length - 1; index > 0; index--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const target = state % (index + 1);
    const current = order[index]!;
    order[index] = order[target]!;
    order[target] = current;
  }
  return order;
}

interface SeedInput {
  id: string;
  node: string | string[];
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
  const originalOptions = type === "NAT" ? [] : options(...(input.choices ?? []));
  let shuffledOptions = originalOptions;
  let answer = input.answer;

  // Deterministic per-question option shuffling prevents position bias in the answer key.
  if (type !== "NAT" && originalOptions.length > 1) {
    const order = permutation(originalOptions.length, hashId(input.id));
    const remap = new Map<string, string>();
    shuffledOptions = order.map((oldIndex, newIndex) => {
      const option = originalOptions[oldIndex]!;
      const id = optionId(newIndex);
      remap.set(option.id, id);
      return { ...option, id };
    });
    answer = Array.isArray(input.answer)
      ? input.answer.map((value) => remap.get(value) ?? value)
      : (remap.get(input.answer) ?? input.answer);
  }

  return {
    id: input.id,
    nodeIds: Array.isArray(input.node) ? input.node : [input.node],
    sectionId: input.section,
    gaSubSection: input.ga,
    type,
    marks: input.marks ?? 1,
    difficulty: input.difficulty ?? "GATE_STANDARD",
    source: "CURATED_SEED",
    stemLatex: input.stem,
    codeBlock: input.code,
    options: shuffledOptions,
    correctAnswer: answer,
    natTolerance: input.tolerance,
    hintLadder: input.hints,
    explanationLatex: input.explanation,
    distractorNotes: [],
    verificationStatus: "MANUALLY_REVIEWED",
  };
}
