import { db, tableNames, type SankhyaDatabase } from "./database";
import { tableSchemas, userSettingsSchema } from "./schemas";
import type { DiagnosticSession, UserSettings } from "./types";

function redactSettingsRow(row: unknown) {
  if (!row || typeof row !== "object") return row;
  const settings = row as UserSettings;
  const config = settings.providerConfig ?? { provider: "NONE" as const };
  const safeConfig = {
    provider: config.provider,
    ...(config.model !== undefined ? { model: config.model } : {}),
    ...(config.endpoint !== undefined ? { endpoint: config.endpoint } : {}),
  };
  return { ...settings, providerConfig: safeConfig };
}

export class DexieSankhyaRepository {
  constructor(private database: SankhyaDatabase = db) {}
  getSettings() { return this.database.settings.get("singleton"); }
  async saveSettings(settings: UserSettings) {
    await this.database.settings.put(userSettingsSchema.parse({ ...settings, updatedAt: new Date().toISOString() }));
  }
  getNodes() { return this.database.syllabusNodes.toArray(); }
  async saveDiagnostic(session: DiagnosticSession) { await this.database.diagnostics.put(session); }
  async exportBackup() {
    const data: Record<string, unknown[]> = {};
    for (const name of tableNames) {
      const rows = await this.database.table(name).toArray();
      data[name] = name === "settings" ? rows.map(redactSettingsRow) : rows;
    }
    return { format: "sankhya-backup", version: 1, exportedAt: new Date().toISOString(), data };
  }
  async importBackup(payload: unknown) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("This is not a Sankhya backup file.");
    }
    const candidate = payload as { format?: string; version?: number; data?: unknown };
    if (candidate.format !== "sankhya-backup" || candidate.version !== 1 || !candidate.data || typeof candidate.data !== "object" || Array.isArray(candidate.data)) {
      throw new Error("Unsupported backup format or version.");
    }
    const data = candidate.data as Record<string, unknown>;
    for (const key of Object.keys(data)) {
      if (!(tableNames as readonly string[]).includes(key)) throw new Error(`Invalid table: ${key}`);
      if (!Array.isArray(data[key])) throw new Error(`Invalid table: ${key}`);
    }
    for (const name of tableNames) {
      const rows = data[name];
      if (rows === undefined) continue;
      const schema = tableSchemas[name];
      for (const [index, row] of (rows as unknown[]).entries()) {
        const result = schema.safeParse(row);
        if (!result.success) {
          const issue = result.error.issues[0];
          const path = issue?.path.length ? ` (${issue.path.join(".")})` : "";
          throw new Error(`Invalid row in ${name} at index ${index}${path}: ${issue?.message ?? "validation failed"}.`);
        }
      }
    }
    await this.database.transaction("rw", tableNames.map((name) => this.database.table(name)), async () => {
      for (const name of tableNames) {
        const rows = data[name];
        if (rows !== undefined) {
          await this.database.table(name).clear();
          await this.database.table(name).bulkAdd(rows as unknown[]);
        }
      }
    });
  }
}
export const repository = new DexieSankhyaRepository();
