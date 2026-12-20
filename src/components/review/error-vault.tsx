"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Clock, RotateCcw, Save, Search, Sparkles, Trash2,
} from "lucide-react";
import type { ErrorCategory, ErrorEntry, FSRSCard, Question } from "@/db/types";
import { ERROR_CATEGORIES, QUESTION_TYPE_LABEL, SECTION_TITLE, TRAP_HINT } from "@/lib/presentation";
import { deleteErrorEntry, setErrorResolved, updateErrorReflection } from "@/lib/study-actions";
import { MathText } from "@/components/ui/math-text";
import { toast } from "@/components/ui/toast";

type ResolutionFilter = "OPEN" | "RESOLVED" | "ALL";

export function ErrorVault({ errors, questions, cards }: {
  errors: ErrorEntry[];
  questions: Question[];
  cards: FSRSCard[];
}) {
  const [category, setCategory] = useState<ErrorCategory | "ALL">("ALL");
  const [resolution, setResolution] = useState<ResolutionFilter>("OPEN");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const questionsById = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);
  const cardsById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const categoryLabel = useMemo(
    () => new Map(ERROR_CATEGORIES.map((entry) => [entry.id, entry.label])),
    [],
  );

  const counts = useMemo(() => {
    const map = new Map<ErrorCategory, number>();
    for (const entry of errors) map.set(entry.category, (map.get(entry.category) ?? 0) + 1);
    return map;
  }, [errors]);

  const openCount = errors.filter((entry) => !entry.resolved).length;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return errors
      .filter((entry) => category === "ALL" || entry.category === category)
      .filter((entry) => resolution === "ALL" || (resolution === "RESOLVED" ? entry.resolved : !entry.resolved))
      .filter((entry) => {
        if (!needle) return true;
        const question = questionsById.get(entry.questionId);
        const haystack = [
          question?.stemLatex ?? "",
          entry.reflectionNote,
          categoryLabel.get(entry.category) ?? entry.category,
          question ? SECTION_TITLE[question.sectionId] : "",
        ].join(" ").toLowerCase();
        return haystack.includes(needle);
      })
      .sort((a, b) => Number(a.resolved) - Number(b.resolved));
  }, [errors, category, resolution, query, questionsById, categoryLabel]);

  async function handleResolve(entry: ErrorEntry, resolved: boolean) {
    try {
      await setErrorResolved(entry.id, resolved);
      toast(resolved ? "Marked resolved — the reflection stays in your vault." : "Reopened in the Error Vault.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not update this error entry.");
    }
  }

  async function handleDelete(entry: ErrorEntry) {
    try {
      await deleteErrorEntry(entry.id);
      toast("Error entry removed from the vault.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not delete this error entry.");
    }
  }

  async function handleSaveReflection(entry: ErrorEntry) {
    const draft = drafts[entry.id];
    if (draft === undefined) return;
    setSavingId(entry.id);
    try {
      await updateErrorReflection(entry.id, draft);
      setDrafts((current) => {
        const next = { ...current };
        delete next[entry.id];
        return next;
      });
      toast("Reflection saved.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save this reflection.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6" aria-label="Error categories">
        <button
          type="button"
          onClick={() => setCategory("ALL")}
          aria-pressed={category === "ALL"}
          className={`rounded-xl border px-3.5 py-3 text-left transition-colors ${category === "ALL" ? "border-[color:var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:bg-elevated"}`}
        >
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">All errors</span>
          <span className="num mt-1 block font-serif text-2xl leading-none">{errors.length}</span>
        </button>
        {ERROR_CATEGORIES.map((entry) => {
          const active = category === entry.id;
          const count = counts.get(entry.id) ?? 0;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setCategory(entry.id)}
              aria-pressed={active}
              title={entry.blurb}
              className={`rounded-xl border px-3.5 py-3 text-left transition-colors ${active ? "border-[color:var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:bg-elevated"}`}
            >
              <span className="block truncate text-[10px] font-semibold uppercase tracking-wider text-muted">{entry.label}</span>
              <span className="num mt-1 block font-serif text-2xl leading-none">{count}</span>
            </button>
          );
        })}
      </section>

      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Search Error Vault</span>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search stems, reflections, sections…"
              className="input pl-9"
            />
          </label>
          <div className="seg" role="tablist" aria-label="Resolution filter">
            {(["OPEN", "RESOLVED", "ALL"] as ResolutionFilter[]).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={resolution === value}
                data-active={resolution === value}
                className="seg-item"
                onClick={() => setResolution(value)}
              >
                {value === "OPEN" ? `Open (${openCount})` : value === "RESOLVED" ? "Resolved" : "All"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="panel p-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--accent-soft)] text-accent">
            {errors.length === 0 ? <Sparkles size={22} /> : <CheckCircle2 size={22} />}
          </span>
          <h2 className="mt-3 font-serif text-2xl">
            {errors.length === 0 ? "Your Error Vault is empty" : "No entries match this view"}
          </h2>
          <p className="mx-auto mt-2 max-w-[52ch] text-[12px] leading-relaxed text-muted">
            {errors.length === 0
              ? "Miss a question in the Practice Arena or a mock and tag its root cause. Every tagged error lands here with its FSRS memory card."
              : "Try a different category, resolution filter, or search term."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/practice" className="button button-primary button-sm"><Sparkles size={13} /> Open Practice Arena</Link>
            <Link href="/mocks" className="button button-outline button-sm"><Clock size={13} /> Mock Lab</Link>
          </div>
        </section>
      ) : (
        <ol className="space-y-3">
          {filtered.map((entry) => {
            const question = questionsById.get(entry.questionId);
            const linkedCard = entry.linkedFsrsCardId ? cardsById.get(entry.linkedFsrsCardId) : undefined;
            const draft = drafts[entry.id] ?? entry.reflectionNote;
            const dirty = (drafts[entry.id] ?? entry.reflectionNote) !== entry.reflectionNote;
            const label = categoryLabel.get(entry.category) ?? entry.category;
            return (
              <li key={entry.id} className={`panel p-4 md:p-5 ${entry.resolved ? "opacity-75" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`badge ${entry.resolved ? "badge-sage" : "badge-danger"}`}>
                      {entry.resolved ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />} {label}
                    </span>
                    {question && (
                      <>
                        <span className="badge badge-math">{QUESTION_TYPE_LABEL[question.type]} · {question.marks}m</span>
                        <span className="badge">{SECTION_TITLE[question.sectionId]}</span>
                      </>
                    )}
                    {linkedCard && (
                      <span className="badge badge-systems" title={`Next review ${new Date(linkedCard.dueDate).toLocaleDateString("en-IN")}`}>
                        FSRS card · {linkedCard.reps} rep{linkedCard.reps === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      className="button button-outline button-sm"
                      onClick={() => void handleResolve(entry, !entry.resolved)}
                    >
                      {entry.resolved ? <RotateCcw size={12} /> : <CheckCircle2 size={12} />}
                      {entry.resolved ? "Reopen" : "Mark resolved"}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => void handleDelete(entry)}
                      aria-label="Delete error entry"
                      title="Delete entry"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {question ? (
                  <>
                    <div className="mt-3">
                      <MathText className="text-[13px] leading-relaxed">{question.stemLatex}</MathText>
                    </div>
                    {question.codeBlock && (
                      <pre className="code-block mt-2.5"><code>{question.codeBlock.code}</code></pre>
                    )}
                  </>
                ) : (
                  <p className="mt-3 text-[12px] text-muted">This question is no longer in the local bank.</p>
                )}

                <div className="mt-3 rounded-xl border-l-[3px] border border-[color:var(--line)] border-l-[color:var(--amber)] bg-[var(--amber-soft)] px-3.5 py-2.5 text-[11.5px] leading-relaxed">
                  <span className="font-semibold">Next move:</span> {TRAP_HINT[entry.category]}
                </div>

                <div className="mt-3">
                  <label htmlFor={`reflection-${entry.id}`} className="field-label">Root-cause reflection</label>
                  <textarea
                    id={`reflection-${entry.id}`}
                    rows={2}
                    value={draft}
                    onChange={(event) => setDrafts((current) => ({ ...current, [entry.id]: event.target.value }))}
                    placeholder="What exact step or judgment failed? Write the correction you will repeat next time."
                    className="textarea mt-1.5 text-[12px]"
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] text-muted">
                      {question ? `${question.distractorNotes[0] ?? "Review the worked explanation before re-attempting."}` : "Reflection is stored locally."}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {question && (
                        <Link href={`/practice?start=${encodeURIComponent(question.id)}`} className="button button-ghost button-sm">
                          <Sparkles size={12} /> Re-attempt
                        </Link>
                      )}
                      <button
                        type="button"
                        className="button button-primary button-sm"
                        disabled={!dirty || savingId === entry.id}
                        onClick={() => void handleSaveReflection(entry)}
                      >
                        <Save size={12} /> {savingId === entry.id ? "Saving…" : "Save reflection"}
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
