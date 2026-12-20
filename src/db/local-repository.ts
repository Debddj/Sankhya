import { db, tableNames, type SankhyaDatabase } from "./database";
import { userSettingsSchema } from "./schemas";
import type { DiagnosticSession, UserSettings } from "./types";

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
    for (const name of tableNames) data[name] = await this.database.table(name).toArray();
    return { format: "sankhya-backup", version: 1, exportedAt: new Date().toISOString(), data };
  }
  async importBackup(payload: unknown) {
    if (!payload || typeof payload !== "object") throw new Error("This is not a Sankhya backup file.");
    const candidate = payload as { format?: string; version?: number; data?: Record<string, unknown[]> };
    if (candidate.format !== "sankhya-backup" || candidate.version !== 1 || !candidate.data) throw new Error("Unsupported backup format or version.");
    for (const name of tableNames) if (candidate.data[name] && !Array.isArray(candidate.data[name])) throw new Error(`Invalid table: ${name}`);
    await this.database.transaction("rw", tableNames.map((name) => this.database.table(name)), async () => {
      for (const name of tableNames) {
        const rows = candidate.data?.[name];
        if (rows) { await this.database.table(name).clear(); await this.database.table(name).bulkAdd(rows); }
      }
    });
  }
}
export const repository = new DexieSankhyaRepository();
