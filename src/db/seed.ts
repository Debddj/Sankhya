import { SYLLABUS_NODES } from "@/data/syllabus";
import { QUESTION_BANK } from "@/data/questions";
import { db, type SankhyaDatabase } from "./database";
import { defaultSettings, userSettingsSchema } from "./schemas";
import { defaultFormulaEntries } from "@/data/formulas";

export async function ensureSeeded(database: SankhyaDatabase = db) {
  await database.transaction("rw", [database.syllabusNodes, database.questions, database.settings, database.formulas, database.metadata], async () => {
    const existing = await database.syllabusNodes.toArray();
    const byId = new Map(existing.map((node) => [node.id, node]));
    await database.syllabusNodes.bulkPut(SYLLABUS_NODES.map((node) => {
      const old = byId.get(node.id);
      return old ? { ...node, baselineScore: old.baselineScore, baselineSource: old.baselineSource,
        lastAssessedAt: old.lastAssessedAt, masteryLayers: old.masteryLayers } : node;
    }));
    const currentIds = new Set(SYLLABUS_NODES.map((node) => node.id));
    const stale = existing.filter((node) => !currentIds.has(node.id)).map((node) => node.id);
    if (stale.length) await database.syllabusNodes.bulkDelete(stale);
    for (const question of QUESTION_BANK) if (!await database.questions.get(question.id)) await database.questions.put(question);
    for (const formula of defaultFormulaEntries()) if (!await database.formulas.get(formula.id)) await database.formulas.put(formula);
    const settings = await database.settings.get("singleton");
    if (!settings) await database.settings.put({ ...defaultSettings, updatedAt: new Date().toISOString() });
    else await database.settings.put(userSettingsSchema.parse(settings));
    await database.metadata.put({ id: "seed-version", value: "1" });
  });
}
