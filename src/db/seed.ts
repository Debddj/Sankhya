import { SYLLABUS_NODES } from "@/data/syllabus";
import { QUESTION_BANK } from "@/data/questions";
import { db, type SankhyaDatabase } from "./database";
import { defaultSettings, userSettingsSchema } from "./schemas";
import { defaultFormulaEntries } from "@/data/formulas";
import { toDateKey } from "@/lib/utils";

const SEED_VERSION = "2";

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

    // Updates to curated questions (stem fixes, answer corrections) always reach existing users.
    for (const question of QUESTION_BANK) await database.questions.put(question);

    // Seed built-in formulas once: a deleted built-in stays deleted, while newly added defaults appear.
    const seedVersion = await database.metadata.get("seed-version");
    const formulaMeta = await database.metadata.get("seeded-formula-ids");
    const formulaDefaults = defaultFormulaEntries();
    const seededFormulaIds = new Set<string>();
    if (formulaMeta) {
      try {
        const parsed = JSON.parse(formulaMeta.value) as unknown;
        if (Array.isArray(parsed)) {
          for (const id of parsed) if (typeof id === "string") seededFormulaIds.add(id);
        }
      } catch {
        // Corrupt metadata is ignored; missing built-in formulas are re-evaluated below.
      }
      for (const formula of formulaDefaults) {
        if (seededFormulaIds.has(formula.id)) continue;
        await database.formulas.put(formula);
        seededFormulaIds.add(formula.id);
      }
    } else if (!seedVersion) {
      for (const formula of formulaDefaults) {
        await database.formulas.put(formula);
        seededFormulaIds.add(formula.id);
      }
    } else {
      // Upgrade from seed version 1: current built-ins were already offered; keep user deletions.
      for (const formula of formulaDefaults) seededFormulaIds.add(formula.id);
      const existingFormulaIds = new Set((await database.formulas.toArray()).map((formula) => formula.id));
      for (const formula of formulaDefaults) {
        if (existingFormulaIds.has(formula.id)) continue;
        seededFormulaIds.add(formula.id);
      }
    }
    await database.metadata.put({ id: "seeded-formula-ids", value: JSON.stringify([...seededFormulaIds]) });

    const now = new Date().toISOString();
    const todayKey = toDateKey(new Date());
    const settings = await database.settings.get("singleton");
    if (!settings) {
      await database.settings.put({ ...defaultSettings, planStartDate: todayKey, updatedAt: now });
    } else {
      const parsed = userSettingsSchema.safeParse(settings);
      if (!parsed.success) {
        // Recover from a corrupt or legacy settings row instead of locking the workspace.
        await database.settings.put({ ...defaultSettings, planStartDate: todayKey, updatedAt: now });
      } else if (!parsed.data.planStartDate) {
        await database.settings.put({ ...parsed.data, planStartDate: todayKey });
      }
    }
    await database.metadata.put({ id: "seed-version", value: SEED_VERSION });
  });
}
