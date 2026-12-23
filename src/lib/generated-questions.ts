import type { Question } from "@/db/types";
import { db } from "@/db/database";
import { questionSchema } from "@/db/schemas";

/**
 * Persists accepted AI-generated questions. Every item is re-validated and
 * forced to remain labelled as unverified AI-synthesized content.
 */
export async function saveGeneratedQuestions(input: Question[]): Promise<Question[]> {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error("No generated questions to save.");
  }
  const validated: Question[] = [];
  const seenIds = new Set<string>();
  for (const [index, item] of input.entries()) {
    if (!item || typeof item !== "object") {
      throw new Error(`Generated question ${index + 1} is not an object.`);
    }
    if (item.source !== "AI_SYNTHESIZED" || item.verificationStatus !== "UNVERIFIED") {
      throw new Error(`Generated question ${index + 1} must be labelled AI-synthesized and unverified.`);
    }
    const parsed = questionSchema.safeParse(item);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path.length ? ` (${issue.path.join(".")})` : "";
      throw new Error(`Generated question ${index + 1} failed validation${path}: ${issue?.message ?? "invalid question"}.`);
    }
    const question = parsed.data as Question;
    if (seenIds.has(question.id)) {
      throw new Error(`Duplicate generated question id: ${question.id}.`);
    }
    seenIds.add(question.id);
    validated.push(question);
  }
  await db.questions.bulkPut(validated);
  return validated;
}

export async function deleteGeneratedQuestion(questionId: string): Promise<void> {
  const existing = await db.questions.get(questionId);
  if (existing?.source === "AI_SYNTHESIZED") {
    await db.questions.delete(questionId);
  }
}
