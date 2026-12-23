import { beforeEach, describe, expect, it } from "vitest";
import { SankhyaDatabase, tableNames } from "@/db/database";
import { DexieSankhyaRepository } from "@/db/local-repository";
import { defaultSettings, providerConfigSchema, questionSchema, userSettingsSchema } from "@/db/schemas";
import { ensureSeeded } from "@/db/seed";
import { seed } from "@/data/questions/helpers";
import { extractJson, generateRequestSchema, toGeneratedQuestionArray, tutorRequestSchema } from "@/lib/ai-schemas";
import { localTutorReply } from "@/lib/tutor";

describe("strict Zod schemas", () => {
  it("validates userSettingsSchema and providerConfigSchema strictly", () => {
    expect(userSettingsSchema.safeParse(defaultSettings).success).toBe(true);
    expect(userSettingsSchema.safeParse({ ...defaultSettings, extra: true }).success).toBe(false);
    expect(userSettingsSchema.safeParse({ ...defaultSettings, examDate: "2027-02-29" }).success).toBe(false);
    expect(userSettingsSchema.safeParse({ ...defaultSettings, dailyMinutes: 15 }).success).toBe(false);
    expect(userSettingsSchema.safeParse({ ...defaultSettings, dailyMinutes: 1200 }).success).toBe(false);
    expect(userSettingsSchema.safeParse({ ...defaultSettings, productName: "   " }).success).toBe(false);
    expect(providerConfigSchema.safeParse({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "k" }).success).toBe(true);
    expect(providerConfigSchema.safeParse({ provider: "UNKNOWN" }).success).toBe(false);
    expect(providerConfigSchema.safeParse({ provider: "NONE", foo: "bar" }).success).toBe(false);
  });

  it("enforces NAT, MCQ, MSQ, option uniqueness, and PYQ provenance rules in questionSchema", () => {
    const validMcq = seed({
      id: "q-mcq", node: "svd", section: "linear-algebra", type: "MCQ",
      stem: "Stem", choices: ["A", "B"], answer: "a", hints: ["1", "2", "3"], explanation: "E",
    });
    expect(questionSchema.safeParse(validMcq).success).toBe(true);

    // Duplicate option IDs
    expect(questionSchema.safeParse({
      ...validMcq,
      options: [{ id: "a", textLatex: "1", distractorNote: "" }, { id: "a", textLatex: "2", distractorNote: "" }],
    }).success).toBe(false);

    // MCQ with array answer or unknown answer
    expect(questionSchema.safeParse({ ...validMcq, correctAnswer: ["a"] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...validMcq, correctAnswer: "z" }).success).toBe(false);

    // MSQ with empty answer array
    expect(questionSchema.safeParse({ ...validMcq, type: "MSQ", correctAnswer: [] }).success).toBe(false);

    // NAT rules
    const validNat = seed({
      id: "q-nat", node: "svd", section: "linear-algebra", type: "NAT",
      stem: "Stem", answer: "2.5", tolerance: [2.4, 2.6], hints: ["1", "2", "3"], explanation: "E",
    });
    expect(questionSchema.safeParse(validNat).success).toBe(true);
    expect(questionSchema.safeParse({ ...validNat, tolerance: undefined, natTolerance: [3, 2] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...validNat, options: [{ id: "a", textLatex: "1", distractorNote: "" }] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...validNat, correctAnswer: "not-a-number" }).success).toBe(false);

    // PYQ provenance rules
    expect(questionSchema.safeParse({ ...validMcq, source: "VERIFIED_PYQ" }).success).toBe(false);
    expect(questionSchema.safeParse({ ...validMcq, source: "CURATED_SEED", yearMeta: { year: 2025, session: "DA" } }).success).toBe(false);
    expect(questionSchema.safeParse({ ...validMcq, source: "VERIFIED_PYQ", yearMeta: { year: 2025, session: "DA" } }).success).toBe(true);
  });

  it("validates AI schemas, JSON extraction, and local tutor fallback", () => {
    expect(tutorRequestSchema.safeParse({
      config: { provider: "NONE" },
      mode: "SOCRATIC",
      message: "Help with Bayes theorem",
    }).success).toBe(true);
    expect(generateRequestSchema.safeParse({
      config: { provider: "OLLAMA", endpoint: "http://localhost:11434" },
      node: { id: "svd", title: "SVD", description: "Desc", examTrapNotes: [] },
      difficulty: "GATE_STANDARD",
      count: 3,
    }).success).toBe(true);

    expect(extractJson('```json\n{"questions":[{"a":1}]}\n```')).toEqual({ questions: [{ a: 1 }] });
    expect(extractJson("Sure! Here you go: [1, 2, 3] hope this helps")).toEqual([1, 2, 3]);
    expect(() => extractJson("no json here")).toThrow(/did not contain JSON/i);
    expect(toGeneratedQuestionArray({ items: [1, 2] })).toEqual([1, 2]);
    expect(toGeneratedQuestionArray("bad")).toEqual([]);

    const node = {
      id: "bayes-theorem",
      title: "Bayes' theorem",
      description: "Posterior probability update.",
      examTrapNotes: ["Do not swap P(A|B) and P(B|A)."],
    };
    const question = {
      stemLatex: "Find P(D|+)",
      type: "NAT" as const,
      marks: 2 as const,
      hintLadder: ["Use prior", "Compute denominator", "Divide"] as [string, string, string],
    };
    expect(localTutorReply(node, [], "SOCRATIC", "hint?", question)).toContain("Tier 1 hint");
    expect(localTutorReply(node, [{ category: "TRAP_OPTION" }], "TRAP_HUNTER", "why?", question)).toContain("TRAP_OPTION");
    expect(localTutorReply(node, [], "PROFESSOR", "explain", question)).toContain("Posterior probability update");
    expect(localTutorReply(node, [], "DRILLMASTER", "quiz", question)).toContain("Use prior");
  });
});

describe("DexieSankhyaRepository and backup roundtrip", () => {
  let database: SankhyaDatabase;
  let repo: DexieSankhyaRepository;

  beforeEach(async () => {
    database = new SankhyaDatabase(`test_repo_${Math.random().toString(36).slice(2)}`);
    repo = new DexieSankhyaRepository(database);
    await ensureSeeded(database);
  });

  it("seeds settings, syllabus, questions, and formulas idempotently", async () => {
    const firstNodes = await database.syllabusNodes.count();
    const firstQuestions = await database.questions.count();
    const firstFormulas = await database.formulas.count();
    await ensureSeeded(database);
    expect(await database.syllabusNodes.count()).toBe(firstNodes);
    expect(await database.questions.count()).toBe(firstQuestions);
    expect(await database.formulas.count()).toBe(firstFormulas);
    expect((await repo.getSettings())?.productName).toBe("Sankhya");
  });

  it("persists validated settings and round-trips full JSON backups", async () => {
    await repo.saveSettings({ ...defaultSettings, productName: "Sankhya Lab", examSlot: "DA2", dailyMinutes: 300 });
    expect((await repo.getSettings())?.productName).toBe("Sankhya Lab");

    await database.notes.put({ id: "note_svd", nodeId: "svd", content: "My SVD note", updatedAt: new Date().toISOString() });
    const backup = await repo.exportBackup();
    expect(backup.format).toBe("sankhya-backup");
    expect(backup.version).toBe(1);
    for (const table of tableNames) expect(Array.isArray(backup.data[table])).toBe(true);

    // Wipe and restore into a fresh database
    const restoredDb = new SankhyaDatabase(`test_restore_${Math.random().toString(36).slice(2)}`);
    const restoredRepo = new DexieSankhyaRepository(restoredDb);
    await restoredRepo.importBackup(backup);
    expect((await restoredRepo.getSettings())?.productName).toBe("Sankhya Lab");
    expect((await restoredDb.notes.get("note_svd"))?.content).toBe("My SVD note");
    restoredDb.close();
    database.close();
  });

  it("rejects malformed or unsupported backup payloads", async () => {
    await expect(repo.importBackup(null)).rejects.toThrow(/not a Sankhya backup/i);
    await expect(repo.importBackup({ format: "other", version: 1, data: {} })).rejects.toThrow(/Unsupported/i);
    await expect(repo.importBackup({ format: "sankhya-backup", version: 2, data: {} })).rejects.toThrow(/Unsupported/i);
    await expect(repo.importBackup({ format: "sankhya-backup", version: 1, data: { notes: "not-array" } })).rejects.toThrow(/Invalid table/i);
    database.close();
  });

  it("redacts provider API keys from exported backups", async () => {
    await repo.saveSettings({
      ...defaultSettings,
      providerConfig: { provider: "OPENAI", model: "gpt-test", apiKey: "sk-super-secret-value" },
    });
    const backup = await repo.exportBackup();
    expect(JSON.stringify(backup)).not.toContain("sk-super-secret-value");
    const settingsRows = backup.data.settings as Array<Record<string, unknown>>;
    const providerConfig = settingsRows[0]!.providerConfig as Record<string, unknown>;
    expect(providerConfig.provider).toBe("OPENAI");
    expect(providerConfig.model).toBe("gpt-test");
    expect(providerConfig.apiKey).toBeUndefined();
    database.close();
  });

  it("strictly validates every imported row and leaves existing data untouched on failure", async () => {
    await database.notes.put({ id: "note_svd", nodeId: "svd", content: "Keep me", updatedAt: new Date().toISOString() });
    const backup = await repo.exportBackup();

    const badNotes = structuredClone(backup);
    badNotes.data.notes = [{ id: "broken-note" }];
    await expect(repo.importBackup(badNotes)).rejects.toThrow(/Invalid row in notes/i);

    const badSettings = structuredClone(backup);
    badSettings.data.settings = [{ ...defaultSettings, dailyMinutes: 5 }];
    await expect(repo.importBackup(badSettings)).rejects.toThrow(/Invalid row in settings/i);

    const unknownField = structuredClone(backup);
    unknownField.data.notes = [{ id: "extra", nodeId: "svd", content: "x", updatedAt: "now", extra: true }];
    await expect(repo.importBackup(unknownField)).rejects.toThrow(/Invalid row in notes/i);

    expect((await database.notes.get("note_svd"))?.content).toBe("Keep me");
    database.close();
  });
});
