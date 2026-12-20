"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/database";
export function useAppData() {
  return useLiveQuery(async () => ({
    nodes: await db.syllabusNodes.toArray(), questions: await db.questions.toArray(),
    settings: await db.settings.get("singleton"), attempts: await db.attempts.toArray(),
    cards: await db.fsrsCards.toArray(), errors: await db.errors.toArray(),
    mocks: await db.mocks.toArray(), formulas: await db.formulas.toArray(),
    diagnostics: await db.diagnostics.toArray(), blocks: await db.studyBlocks.toArray(),
  }), []);
}
export type AppDataSnapshot = NonNullable<ReturnType<typeof useAppData>>;
