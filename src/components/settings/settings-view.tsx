"use client";
import { useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useNow } from "@/hooks/use-now";
import { useAppData } from "@/hooks/use-app-data";
import {
  AlertTriangle, Bot, CalendarClock, CheckCircle2, Database, Download, HardDrive,
  Moon, RefreshCw, Save, ShieldCheck, Sun, Trash2, Upload,
} from "lucide-react";
import { db, tableNames } from "@/db/database";
import { repository } from "@/db/local-repository";
import { defaultSettings, providerConfigSchema, userSettingsSchema } from "@/db/schemas";
import { ensureSeeded } from "@/db/seed";
import type { AIProvider, ProviderConfig, UserSettings } from "@/db/types";
import { EXAM_PATTERN, EXAM_SLOTS, getCountdown, getExamInstant, isValidExamDate } from "@/lib/exam";
import { isProviderReady } from "@/lib/ai-provider";
import { formatDateLabel } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";

const PROVIDERS: Array<{ id: AIProvider; label: string; blurb: string; modelHint: string; endpointHint: string; needsKey: boolean }> = [
  { id: "NONE", label: "Local fallback", blurb: "No network calls. A built-in rule-based tutor answers with concept cues and hint ladders.", modelHint: "", endpointHint: "", needsKey: false },
  { id: "GEMINI", label: "Gemini", blurb: "Google AI Studio API key. Requests go to generativelanguage.googleapis.com.", modelHint: "gemini-2.0-flash", endpointHint: "https://generativelanguage.googleapis.com/v1beta", needsKey: true },
  { id: "OPENAI", label: "OpenAI", blurb: "OpenAI chat completions API. Requests go only to api.openai.com.", modelHint: "gpt-4o-mini", endpointHint: "https://api.openai.com/v1", needsKey: true },
  { id: "ANTHROPIC", label: "Anthropic", blurb: "Claude Messages API. Billed by Anthropic at your account's rates.", modelHint: "claude-3-5-haiku-latest", endpointHint: "https://api.anthropic.com", needsKey: true },
  { id: "OLLAMA", label: "Ollama (local)", blurb: "Point at a local Ollama server — no API key, no per-token cost, works offline.", modelHint: "llama3.1", endpointHint: "http://localhost:11434", needsKey: false },
];

const THEME_OPTIONS: Array<{ id: UserSettings["theme"]; label: string; icon: typeof Moon }> = [
  { id: "DARK", label: "Obsidian Slate", icon: Moon },
  { id: "LIGHT", label: "Warm Paper", icon: Sun },
  { id: "SYSTEM", label: "Follow system", icon: HardDrive },
];

const DAILY_PRESETS = [60, 120, 240, 360] as const;

function normalizeProvider(config: ProviderConfig): ProviderConfig {
  if (config.provider === "NONE") return { provider: "NONE" };
  return {
    provider: config.provider,
    model: config.model?.trim() || undefined,
    endpoint: config.endpoint?.trim() || undefined,
    apiKey: config.apiKey?.trim() || undefined,
  };
}

function sameSettings(a: UserSettings, b: UserSettings) {
  return a.productName === b.productName
    && a.examDate === b.examDate
    && a.examSlot === b.examSlot
    && a.dailyMinutes === b.dailyMinutes
    && a.theme === b.theme
    && (a.planStartDate ?? "") === (b.planStartDate ?? "")
    && a.mouseOnlyCalc === b.mouseOnlyCalc
    && a.providerConfig.provider === b.providerConfig.provider
    && (a.providerConfig.model ?? "") === (b.providerConfig.model ?? "")
    && (a.providerConfig.endpoint ?? "") === (b.providerConfig.endpoint ?? "")
    && (a.providerConfig.apiKey ?? "") === (b.providerConfig.apiKey ?? "");
}

function applyThemeToDocument(setTheme: (theme: string) => void, theme: UserSettings["theme"]) {
  setTheme(theme === "DARK" ? "dark" : theme === "LIGHT" ? "light" : "system");
}

export function SettingsView() {
  const data = useAppData();
  const { setTheme } = useTheme();
  const { now, ready: clockReady } = useNow(30_000);
  const importRef = useRef<HTMLInputElement>(null);

  const saved = data?.settings ?? null;
  const [draft, setDraft] = useState<UserSettings | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const form = draft ?? saved;
  const dirty = !!form && !!saved && !sameSettings(form, saved);

  const examPreview = useMemo(() => {
    if (!form || !isValidExamDate(form.examDate)) return null;
    try {
      const instant = getExamInstant(form);
      const countdown = clockReady ? getCountdown(instant, now) : null;
      return {
        formatted: formatDateLabel(form.examDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
        slotLabel: EXAM_SLOTS[form.examSlot].label,
        days: countdown ? Math.max(0, countdown.days) : null,
      };
    } catch {
      return null;
    }
  }, [form, now, clockReady]);

  const localCounts = useMemo(() => ({
    attempts: data?.attempts.length ?? 0,
    cards: data?.cards.length ?? 0,
    mocks: data?.mocks.length ?? 0,
    errors: data?.errors.length ?? 0,
    blocks: data?.blocks.length ?? 0,
    diagnostics: data?.diagnostics.length ?? 0,
  }), [data]);

  if (!data || !form) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="shimmer h-24 w-full" />
        <div className="shimmer h-64" />
        <div className="shimmer h-48" />
      </div>
    );
  }

  function patch(next: Partial<UserSettings>) {
    setDraft((current) => {
      const base = current ?? saved;
      return base ? { ...base, ...next } : base;
    });
  }

  function patchProvider(next: Partial<ProviderConfig>) {
    setDraft((current) => {
      const base = current ?? saved;
      return base ? { ...base, providerConfig: { ...base.providerConfig, ...next } } : base;
    });
  }

  function chooseProvider(provider: AIProvider) {
    setDraft((current) => {
      const base = current ?? saved;
      if (!base) return base;
      // Switching providers starts clean so an old endpoint or API key is never sent to a different host.
      if (provider === "NONE") return { ...base, providerConfig: { provider: "NONE" } };
      return { ...base, providerConfig: { provider, model: "", endpoint: "", apiKey: "" } };
    });
  }

  function validate(candidate: UserSettings) {
    const nextErrors: Record<string, string> = {};
    const productName = candidate.productName.trim();
    if (!productName) nextErrors.productName = "Workspace name cannot be empty.";
    else if (productName.length > 40) nextErrors.productName = "Keep the name to 40 characters or fewer.";
    if (!isValidExamDate(candidate.examDate)) nextErrors.examDate = "Enter a real calendar date in YYYY-MM-DD format.";
    if (!Number.isInteger(candidate.dailyMinutes) || candidate.dailyMinutes < 30 || candidate.dailyMinutes > 960) {
      nextErrors.dailyMinutes = "Daily minutes must be a whole number between 30 and 960.";
    }
    const providerResult = providerConfigSchema.safeParse(candidate.providerConfig);
    if (!providerResult.success) nextErrors.providerConfig = providerResult.error.issues[0]?.message ?? "Check the provider fields.";
    const result = userSettingsSchema.safeParse({ ...candidate, productName, providerConfig: normalizeProvider(candidate.providerConfig) });
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !nextErrors[key]) nextErrors[key] = issue.message;
      }
    }
    return { errors: nextErrors, parsed: result.success ? result.data : null };
  }

  async function handleSave() {
    if (!form || saving) return;
    const candidate = { ...form, productName: form.productName.trim(), dailyMinutes: Number(form.dailyMinutes), providerConfig: normalizeProvider(form.providerConfig), updatedAt: new Date().toISOString() };
    const { errors: nextErrors, parsed } = validate(candidate);
    setErrors(nextErrors);
    if (!parsed) {
      toast("Some settings need attention before saving.");
      return;
    }
    setSaving(true);
    try {
      await repository.saveSettings(parsed);
      applyThemeToDocument(setTheme, parsed.theme);
      setDraft(parsed);
      toast("Settings saved to this browser.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save your settings.");
    } finally {
      setSaving(false);
    }
  }

  function handleDiscard() {
    if (!saved) return;
    setDraft(null);
    setErrors({});
    toast("Unsaved changes discarded.");
  }

  async function handleExport() {
    if (busyAction) return;
    setBusyAction("export");
    try {
      const backup = await repository.exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `sankhya-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast(`Backup exported · ${Object.keys(backup.data).length} tables included.`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not export your backup.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleImportFile(file: File | undefined) {
    if (!file || busyAction) return;
    setBusyAction("import");
    try {
      const text = await file.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error("That file is not valid JSON.");
      }
      await repository.importBackup(payload);
      await ensureSeeded();
      const next = await repository.getSettings();
      if (next) {
        setDraft(next);
        applyThemeToDocument(setTheme, next.theme);
      }
      setErrors({});
      toast(`Backup restored from ${file.name}.`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not import that backup.");
    } finally {
      setBusyAction(null);
      if (importRef.current) importRef.current.value = "";
    }
  }

  async function handleResetWorkspace() {
    if (busyAction) return;
    setBusyAction("reset");
    try {
      const tables = tableNames.map((name) => db.table(name));
      await db.transaction("rw", tables, async () => {
        for (const name of tableNames) await db.table(name).clear();
      });
      await ensureSeeded();
      const next = await repository.getSettings();
      if (next) {
        setDraft(next);
        applyThemeToDocument(setTheme, next.theme);
      }
      setErrors({});
      setConfirmReset(false);
      toast("Workspace reset and re-seeded from the built-in syllabus, question bank and formula vault.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not reset the workspace.");
    } finally {
      setBusyAction(null);
    }
  }

  const providerMeta = PROVIDERS.find((entry) => entry.id === form.providerConfig.provider) ?? PROVIDERS[0]!;
  const providerReady = isProviderReady(form.providerConfig);
  const dailyHours = Number.isFinite(form.dailyMinutes) ? Math.round((form.dailyMinutes / 60) * 10) / 10 : 0;

  return (
    <div className="space-y-6">
      <header className="page-head !mb-0">
        <div>
          <p className="eyebrow">Settings · schedule · appearance · providers · backups</p>
          <h1 className="page-title mt-1">Tune your workspace.</h1>
          <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-muted">
            Everything here is stored locally in this browser. Change your exam window, daily pace, theme, CBT realism defaults, and optional bring-your-own-key AI provider — then export a backup whenever you want.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty && <span className="badge badge-amber"><AlertTriangle size={10} /> Unsaved changes</span>}
          {!dirty && <span className="badge badge-sage"><CheckCircle2 size={10} /> All changes saved</span>}
          {dirty && (
            <button type="button" className="button button-ghost button-sm" onClick={handleDiscard} disabled={saving}>
              Discard
            </button>
          )}
          <button type="button" className="button button-primary button-sm" onClick={() => void handleSave()} disabled={saving || !dirty}>
            {saving ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
            {saving ? "Saving…" : "Save settings"}
          </button>
        </div>
      </header>

      <section className="panel p-5 md:p-6" aria-label="Exam and study schedule">
        <div className="flex items-center gap-2">
          <CalendarClock size={16} className="text-accent" />
          <div>
            <p className="eyebrow">Exam window &amp; daily pace</p>
            <h2 className="section-title mt-0.5">Identity, date and capacity</h2>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="field-label">Workspace name</span>
            <input
              className="input mt-1.5"
              value={form.productName}
              maxLength={40}
              aria-invalid={!!errors.productName}
              onChange={(event) => patch({ productName: event.target.value })}
              placeholder="Sankhya"
            />
            {errors.productName ? (
              <p className="mt-1 text-[11px] text-[color:var(--danger)]">{errors.productName}</p>
            ) : (
              <p className="field-hint">Shown in the sidebar and backups.</p>
            )}
          </label>

          <label className="block">
            <span className="field-label">Exam date (GATE 2027)</span>
            <input
              type="date"
              className="input mt-1.5"
              value={form.examDate}
              aria-invalid={!!errors.examDate}
              onChange={(event) => patch({ examDate: event.target.value })}
            />
            {errors.examDate ? (
              <p className="mt-1 text-[11px] text-[color:var(--danger)]">{errors.examDate}</p>
            ) : (
              <p className="field-hint">
                {examPreview
                  ? `${examPreview.formatted}${examPreview.days !== null ? ` · ${examPreview.days} day${examPreview.days === 1 ? "" : "s"} away` : ""}`
                  : "Default is 14 February 2027. FSRS intervals and the planner are clamped to this date."}
              </p>
            )}
          </label>

          <div>
            <span className="field-label">Exam slot (IST)</span>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Exam slot">
              {(["DA1", "DA2"] as const).map((slot) => {
                const active = form.examSlot === slot;
                const info = EXAM_SLOTS[slot];
                return (
                  <button
                    key={slot}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => patch({ examSlot: slot })}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors ${active ? "border-[color:var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:bg-elevated"}`}
                  >
                    <span className="block text-[12px] font-semibold">{slot}</span>
                    <span className="num mt-0.5 block font-mono text-[10.5px] text-muted">{info.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="field-hint">Used for the countdown, planner mock windows and CBT conditioning.</p>
          </div>

          <div>
            <label htmlFor="daily-minutes" className="field-label">Daily study capacity (minutes)</label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                id="daily-minutes"
                type="number"
                inputMode="numeric"
                min={30}
                max={960}
                step={15}
                className="input num w-[132px] font-mono"
                value={Number.isFinite(form.dailyMinutes) ? form.dailyMinutes : 0}
                aria-invalid={!!errors.dailyMinutes}
                onChange={(event) => patch({ dailyMinutes: Number(event.target.value) })}
              />
              <span className="text-[11px] text-muted">≈ {dailyHours} h / day</span>
              <div className="flex flex-wrap gap-1.5">
                {DAILY_PRESETS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className="chip"
                    data-active={form.dailyMinutes === minutes}
                    onClick={() => patch({ dailyMinutes: minutes })}
                  >
                    {minutes < 60 ? `${minutes}m` : `${minutes / 60}h`}
                  </button>
                ))}
              </div>
            </div>
            {errors.dailyMinutes ? (
              <p className="mt-1 text-[11px] text-[color:var(--danger)]">{errors.dailyMinutes}</p>
            ) : (
              <p className="field-hint">Allowed range: 30–960 minutes. Drives the adaptive planner and mission queue.</p>
            )}
          </div>
        </div>

        <div className="sunken mt-5 grid gap-2 text-[11px] text-muted sm:grid-cols-4">
          <p><span className="eyebrow block">Paper pattern</span>{EXAM_PATTERN.questions} questions · {EXAM_PATTERN.marks} marks</p>
          <p><span className="eyebrow block">Duration</span>{EXAM_PATTERN.durationMinutes} minutes · CBT</p>
          <p><span className="eyebrow block">General Aptitude</span>{EXAM_PATTERN.generalAptitude.questions} Qs · {EXAM_PATTERN.generalAptitude.marks} marks</p>
          <p><span className="eyebrow block">Data Science &amp; AI</span>{EXAM_PATTERN.coreDa.questions} Qs · {EXAM_PATTERN.coreDa.marks} marks</p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="panel p-5 md:p-6" aria-label="Appearance and CBT defaults">
          <p className="eyebrow">Appearance &amp; exam realism</p>
          <h2 className="section-title mt-0.5">Theme and CBT defaults</h2>

          <div className="mt-4">
            <span className="field-label">Theme</span>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Theme">
              {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
                const active = form.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => patch({ theme: id })}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[11.5px] font-medium transition-colors ${active ? "border-[color:var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:bg-elevated"}`}
                  >
                    <Icon size={14} className={active ? "text-accent" : "text-muted"} />
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="field-hint">Applied immediately when you save settings.</p>
          </div>

          <div className="mt-5 rounded-xl border bg-canvas p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold">Mouse-only exam realism mode</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Default for CBT mocks: disables keyboard typing on NAT inputs and restricts the algebraic GATE calculator to on-screen clicks only (toggle still available from the CBT header).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.mouseOnlyCalc}
                aria-label="Mouse-only exam realism mode"
                onClick={() => patch({ mouseOnlyCalc: !form.mouseOnlyCalc })}
                className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${form.mouseOnlyCalc ? "border-[color:var(--accent)] bg-accent" : "border-[color:var(--line-strong)] bg-surface-2"}`}
              >
                <span
                  className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-surface shadow transition-all ${form.mouseOnlyCalc ? "left-[22px]" : "left-0.5"}`}
                />
              </button>
            </div>
            <p className="mt-2.5 text-[10.5px] text-muted">
              Current default: <span className="font-semibold text-ink">{form.mouseOnlyCalc ? "On — strict mouse-only CBT" : "Off — keyboard + mouse allowed"}</span>
            </p>
          </div>
        </section>

        <section className="panel p-5 md:p-6" aria-label="AI tutor provider">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow">AI Tutor · bring your own key</p>
              <h2 className="section-title mt-0.5">Provider adapter</h2>
            </div>
            <span className={`badge ${providerReady ? "badge-sage" : "badge-accent"}`}>
              <Bot size={11} /> {providerReady ? "Provider configured" : form.providerConfig.provider === "NONE" ? "Local fallback" : "Needs credentials"}
            </span>
          </div>

          <div className="mt-4">
            <span className="field-label">Provider</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="AI provider">
              {PROVIDERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={form.providerConfig.provider === entry.id}
                  data-active={form.providerConfig.provider === entry.id}
                  className="chip"
                  onClick={() => chooseProvider(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <p className="field-hint">{providerMeta.blurb}</p>
          </div>

          {form.providerConfig.provider !== "NONE" && (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="field-label">Model</span>
                  <input
                    className="input mt-1.5 font-mono text-[12px]"
                    value={form.providerConfig.model ?? ""}
                    onChange={(event) => patchProvider({ model: event.target.value })}
                    placeholder={providerMeta.modelHint}
                    maxLength={120}
                  />
                </label>
                <label className="block">
                  <span className="field-label">Endpoint {form.providerConfig.provider === "OLLAMA" ? "(required)" : "(optional override)"}</span>
                  <input
                    className="input mt-1.5 font-mono text-[12px]"
                    value={form.providerConfig.endpoint ?? ""}
                    onChange={(event) => patchProvider({ endpoint: event.target.value })}
                    placeholder={providerMeta.endpointHint}
                    maxLength={500}
                  />
                </label>
              </div>
              {providerMeta.needsKey && (
                <label className="block">
                  <span className="field-label">API key</span>
                  <input
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    className="input mt-1.5 font-mono text-[12px]"
                    value={form.providerConfig.apiKey ?? ""}
                    onChange={(event) => patchProvider({ apiKey: event.target.value })}
                    placeholder="Paste your API key — stored only in this browser"
                    maxLength={500}
                  />
                </label>
              )}
              {errors.providerConfig && (
                <p className="text-[11px] text-[color:var(--danger)]">{errors.providerConfig}</p>
              )}
              <div className="callout callout-amber">
                <p className="text-[11px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">Cost &amp; privacy transparency:</span>{" "}
                  {form.providerConfig.provider === "OLLAMA"
                    ? "Requests go only to the local Ollama endpoint you specify. No API key is stored or charged."
                    : "Your key is saved in this browser's IndexedDB and sent only to the provider's official HTTPS endpoint. Exported backups never include your key. The provider bills your account at its own rates for every tutor or question-generation request. Without a key, Sankhya uses its built-in offline tutor fallback."}
                </p>
              </div>
            </div>
          )}

          {form.providerConfig.provider === "NONE" && (
            <div className="callout mt-4">
              <p className="text-[11px] leading-relaxed text-muted">
                <span className="font-semibold text-ink">Offline by default:</span> the Socratic tutor, hint ladders and question-generation guardrails stay local with no API cost. Add a provider above only if you want live LLM explanations.
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="panel p-5 md:p-6" aria-label="Backup and local data">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Database size={16} className="text-accent" />
              <div>
                <p className="eyebrow">Local data · backup · reset</p>
                <h2 className="section-title mt-0.5">Own your progress</h2>
              </div>
            </div>
            <p className="mt-2 max-w-[64ch] text-[12px] leading-relaxed text-muted">
              Export a single JSON file containing every table — syllabus progress, attempts, FSRS cards, mocks, errors, notes, documents, formulae and settings — and import it on any browser to restore the workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button button-primary button-sm" disabled={busyAction !== null} onClick={() => void handleExport()}>
              {busyAction === "export" ? <RefreshCw size={13} className="animate-spin" /> : <Download size={13} />}
              {busyAction === "export" ? "Exporting…" : "Export JSON backup"}
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Import JSON backup"
              onChange={(event) => void handleImportFile(event.target.files?.[0])}
            />
            <button type="button" className="button button-outline button-sm" disabled={busyAction !== null} onClick={() => importRef.current?.click()}>
              {busyAction === "import" ? <RefreshCw size={13} className="animate-spin" /> : <Upload size={13} />}
              {busyAction === "import" ? "Importing…" : "Import backup"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {([
            ["Attempts", localCounts.attempts],
            ["FSRS cards", localCounts.cards],
            ["Mocks", localCounts.mocks],
            ["Error entries", localCounts.errors],
            ["Focus blocks", localCounts.blocks],
            ["Diagnostics", localCounts.diagnostics],
          ] as const).map(([label, value]) => (
            <div key={label} className="sunken px-3 py-2.5">
              <span className="num block font-serif text-2xl leading-none">{value}</span>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-wider text-muted">{label}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--danger)] bg-[var(--danger-soft)] px-4 py-3.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[color:var(--danger)]" />
            <div>
              <p className="text-[12px] font-semibold">Danger zone · reset local workspace</p>
              <p className="mt-0.5 max-w-[62ch] text-[11px] leading-relaxed text-muted">
                Clears all local tables and re-seeds the syllabus, curated question bank, formula vault and default settings. Export a backup first — this cannot be undone.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="button button-ghost button-sm"
              disabled={busyAction !== null}
              onClick={() => {
                patch({ ...defaultSettings, planStartDate: form.planStartDate, updatedAt: form.updatedAt });
                setErrors({});
                toast("Default settings loaded into the form — save to apply.");
              }}
            >
              Load default settings
            </button>
            <button type="button" className="button button-outline button-sm !border-[color:var(--danger)] !text-[color:var(--danger)]" onClick={() => setConfirmReset(true)}>
              <Trash2 size={13} /> Reset &amp; re-seed workspace
            </button>
          </div>
        </div>
      </section>

      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent
          title="Reset the entire local workspace?"
          description="This deletes every attempt, FSRS card, mock, error entry, focus block, note, uploaded document and setting in this browser, then re-seeds the built-in catalogue."
        >
          <div className="callout callout-trap mt-4">
            <p className="text-[11.5px] leading-relaxed text-muted">
              There is no server copy. If you might want this progress back, cancel and use <span className="font-semibold text-ink">Export JSON backup</span> first.
            </p>
          </div>
          <div className="mt-5 flex justify-end gap-2 border-t pt-4">
            <button type="button" className="button button-ghost button-sm" onClick={() => setConfirmReset(false)} disabled={busyAction === "reset"}>
              Cancel
            </button>
            <button type="button" className="button button-primary button-sm" onClick={() => void handleResetWorkspace()} disabled={busyAction === "reset"}>
              {busyAction === "reset" ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
              {busyAction === "reset" ? "Resetting…" : "Yes, wipe and re-seed"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
