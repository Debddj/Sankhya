import type { ErrorEntry, TutorMessage } from "@/db/types";
import type { TutorNodeContext, TutorQuestionContext } from "./ai-types";

export function localTutorReply(
  node: TutorNodeContext | undefined,
  errors: Pick<ErrorEntry, "category">[],
  mode: TutorMessage["mode"],
  prompt: string,
  question?: TutorQuestionContext,
) {
  const title = node?.title ?? "this concept";
  const promptNote = prompt.trim().length > 160
    ? "\n\nYou have written a substantial response — separate your assumptions from your deductions and check each against the definition."
    : "";
  const questionNote = question
    ? `\n\n**Active question (${question.type}, ${question.marks} mark${question.marks === 1 ? "" : "s"})** — read it again for quantifiers and units before touching the calculator.`
    : "";

  if (mode === "PROFESSOR") {
    return `Let us build **${title}** from the syllabus definition.\n\n${node?.description ?? "Start with the precise definition, then test a small example."}\n\nA useful next step is to state the assumptions in your own words before reaching for a formula. Which assumption would fail first in an exam-style variation?${questionNote}${promptNote}`;
  }

  if (mode === "TRAP_HUNTER") {
    const traps = node?.examTrapNotes.length
      ? node.examTrapNotes.map((note) => `- ${note}`).join("\n")
      : "- Check the domain, units, strict versus non-strict inequalities, and boundary cases.";
    const tagNote = errors.length
      ? `\n\nYour recent error pattern: ${Array.from(new Set(errors.map((entry) => entry.category))).join(", ")}. Name the trap that matches this pattern.`
      : "";
    return `For **${title}**, interrogate the option before calculating.\n\n${traps}${tagNote}${questionNote}\n\nWhich premise in your question rules out the tempting shortcut?`;
  }

  if (mode === "DRILLMASTER") {
    const firstHint = question ? `\n\nUse the prompt: ${question.hintLadder[0]}\n` : "";
    return `Use this retrieval prompt for **${title}**:\n\n1. Write the governing relation without looking at your notes.\n2. Name one condition under which it does not apply.\n3. Construct a tiny numerical example and verify each step.${firstHint}\n\nYour current error log has ${errors.length} entr${errors.length === 1 ? "y" : "ies"}. Revisit one after attempting this prompt.${promptNote}`;
  }

  const hint = question
    ? `\n\n**Tier 1 hint:** ${question.hintLadder[0]}`
    : "";
  return `Do not reach for the answer yet. For **${title}**, what is the smallest fact you already know that constrains the result?\n\n${node ? `The syllabus focus is: ${node.description}` : "State the definition first, then identify the unknown."}${hint}${promptNote}\n\nTry explaining that first step; I will respond to your reasoning.`;
}
