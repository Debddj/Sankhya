"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, Gauge, LoaderCircle, SlidersHorizontal, XCircle } from "lucide-react";
import { DIAGNOSTIC_QUESTIONS } from "@/data/questions";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import type { Question, UserResponse } from "@/db/types";
import { useAppData } from "@/hooks/use-app-data";
import { useNow } from "@/hooks/use-now";
import { applySelfRatings, completeDiagnostic } from "@/lib/study-actions";
import { scoreQuestion } from "@/lib/exam";
import { createId, formatDuration } from "@/lib/utils";
import { SECTION_TITLE } from "@/lib/presentation";
import { toast } from "@/components/ui/toast";
import { ProgressBar } from "@/components/ui/progress";
import { QuestionInput, QuestionStem, emptyResponse, hasResponse } from "@/components/practice/question-input";

type Phase = "choose" | "questions" | "ratings" | "done";

interface DiagnosticResult {
  rawScore: number;
  maximumScore: number;
  sectionScores: Record<string, number>;
  results: Array<{ question: Question; isCorrect: boolean; response?: UserResponse }>;
}

export function DiagnosticRunner() {
  const data = useAppData();
  const { now, ready: clockReady } = useNow(1000);
  const [phase, setPhase] = useState<Phase>("choose");
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, UserResponse>>({});
  const [questionTimesSec, setQuestionTimesSec] = useState<Record<string, number>>({});
  const [startedAt] = useState(() => new Date().toISOString());
  const questionEnteredAt = useRef(0);
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [ratings, setRatings] = useState<Record<string, number>>({});

  const questions = DIAGNOSTIC_QUESTIONS;
  const topics = useMemo(() => data?.nodes.filter((node) => node.kind === "topic") ?? [], [data]);
  const current = questions[index];

  function chooseMode(mode: "questions" | "ratings") {
    setPhase(mode);
    setIndex(0);
    setResponses({});
    setQuestionTimesSec({});
    setResult(null);
    questionEnteredAt.current = Date.now();
  }

  async function submitDiagnostic() {
    if (saving) return;
    setSaving(true);
    try {
      const questionsById = new Map(questions.map((question) => [question.id, question]));
      const times = { ...questionTimesSec };
      if (current) times[current.id] = (times[current.id] ?? 0) + Math.max(1, Math.round((Date.now() - questionEnteredAt.current) / 1000));
      const { session, summary } = await completeDiagnostic({
        id: createId("diag"), questions, responses, questionTimesSec: times, startedAt,
      });
      setResult({
        rawScore: summary.rawScore,
        maximumScore: summary.maximumScore,
        sectionScores: summary.sectionScores,
        results: summary.results.map((entry) => ({
          question: questionsById.get(entry.question.id) ?? entry.question,
          isCorrect: entry.isCorrect,
          response: responses[entry.question.id],
        })),
      });
      void session;
      setPhase("done");
      toast("Diagnostic baseline saved");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save the diagnostic");
    } finally {
      setSaving(false);
    }
  }

  async function submitRatings() {
    if (saving) return;
    setSaving(true);
    try {
      const payload: Record<string, number> = {};
      for (const node of topics) payload[node.id] = ratings[node.id] ?? 40;
      await applySelfRatings(payload);
      toast("Self-rating map saved as your baseline");
      setPhase("done");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save ratings");
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <div className="shimmer h-64" aria-busy="true" />;

  if (phase === "choose") {
    const existing = data.diagnostics.filter((entry) => entry.status === "COMPLETED");
    return (
      <div className="space-y-6">
        <header className="page-head">
          <div>
            <p className="eyebrow">Diagnostic calibration · 20 minutes</p>
            <h1 className="page-title mt-1">Never waste time re-learning what you know.</h1>
            <p className="mt-2 max-w-[64ch] text-[13px] leading-relaxed text-muted">
              Choose the 14-question calibration across all eight sections, or map your confidence per micro-topic with sliders. Either path seeds your adaptive planner and unlocks practice shortcuts.
            </p>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <article className="panel flex flex-col gap-4 p-5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--accent-soft)] text-accent"><ClipboardList size={19} /></span>
            <div>
              <p className="eyebrow">Option A · Recommended</p>
              <h2 className="mt-1 font-serif text-2xl">14-question diagnostic</h2>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">
                A targeted set spanning Probability &amp; Statistics, Linear Algebra, Calculus, Programming &amp; DSA, DBMS, ML, AI and General Aptitude. No hints, no negative-marking stress — just an honest baseline.
              </p>
            </div>
            <ul className="space-y-1.5 text-[11.5px] text-muted">
              <li>· 14 curated questions · roughly 20 minutes</li>
              <li>· Updates baseline mastery for each linked topic</li>
              <li>· Works offline, saved only in this browser</li>
            </ul>
            <button className="button button-primary mt-auto self-start" onClick={() => chooseMode("questions")}>
              Start 14-question diagnostic <ArrowRight size={14} />
            </button>
          </article>

          <article className="panel flex flex-col gap-4 p-5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--math-soft)] text-[color:var(--math)]"><SlidersHorizontal size={19} /></span>
            <div>
              <p className="eyebrow">Option B · 3 minutes</p>
              <h2 className="mt-1 font-serif text-2xl">Self-rating map</h2>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">
                Rate your current confidence from 0 to 100 on every topic. The planner treats these as provisional baselines until practice and FSRS reviews confirm or adjust them.
              </p>
            </div>
            <ul className="space-y-1.5 text-[11.5px] text-muted">
              <li>· {topics.length} micro-topics across all sections</li>
              <li>· Great when your exam date is close</li>
              <li>· Editable later by re-running this calibration</li>
            </ul>
            <button className="button button-outline mt-auto self-start" onClick={() => chooseMode("ratings")}>
              Rate topics instead <ArrowRight size={14} />
            </button>
          </article>
        </div>

        {existing.length > 0 && (
          <section className="panel p-5">
            <p className="eyebrow">Past calibrations</p>
            <div className="mt-3 space-y-2">
              {existing.slice().sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")).slice(0, 5).map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-canvas px-3 py-2 text-[11.5px]">
                  <span className="flex items-center gap-2"><Gauge size={13} className="text-accent" /> {entry.mode === "QUESTIONS" ? "Question diagnostic" : "Self-rating map"} · {entry.completedAt ? new Date(entry.completedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"}</span>
                  <span className="num text-muted">{entry.rawScore !== null && entry.maximumScore ? `${entry.rawScore} / ${entry.maximumScore}` : "Confidence baseline"}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (phase === "questions" && current) {
    const response = responses[current.id] ?? emptyResponse(current);
    const answeredCount = questions.filter((question) => hasResponse(question, responses[question.id])).length;
    const isLast = index === questions.length - 1;
    const canAdvance = hasResponse(current, response);
    const currentSection = current.sectionId;

    const currentId = current.id;
    function persistCurrentTime() {
      const elapsed = Math.max(1, Math.round((Date.now() - questionEnteredAt.current) / 1000));
      setQuestionTimesSec((previous) => ({ ...previous, [currentId]: (previous[currentId] ?? 0) + elapsed }));
      questionEnteredAt.current = Date.now();
    }

    return (
      <div className="mx-auto max-w-[820px] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button className="button button-ghost button-sm" onClick={() => setPhase("choose")}><ArrowLeft size={13} /> Calibration menu</button>
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <span className="badge badge-math">{SECTION_TITLE[currentSection]}</span>
            <span className="num">Q{index + 1} / {questions.length}</span>
            <span className="num">Answered {answeredCount}</span>
          </div>
        </div>
        <ProgressBar value={((index + 1) / questions.length) * 100} tone="accent" label="Diagnostic progress" />

        <article className="panel p-5 md:p-7">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Diagnostic calibration · no hints</p>
            <span className="badge">{current.type} · {current.marks} mark{current.marks === 1 ? "" : "s"}</span>
          </div>
          <div className="mt-4">
            <QuestionStem question={current} />
          </div>
          <QuestionInput question={current} response={response} onChange={(next) => setResponses((previous) => ({ ...previous, [current.id]: next }))} />

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <button
              className="button button-outline button-sm"
              disabled={index === 0}
              onClick={() => { persistCurrentTime(); setIndex((value) => Math.max(0, value - 1)); }}
            >
              <ArrowLeft size={13} /> Previous
            </button>
            {isLast ? (
              <button className="button button-primary button-sm" disabled={saving} onClick={() => void submitDiagnostic()}>
                {saving ? <LoaderCircle size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                Submit diagnostic
              </button>
            ) : (
              <button
                className="button button-primary button-sm"
                disabled={!canAdvance}
                onClick={() => { persistCurrentTime(); setIndex((value) => Math.min(questions.length - 1, value + 1)); }}
              >
                Next question <ArrowRight size={13} />
              </button>
            )}
          </div>
          {!canAdvance && !isLast && <p className="mt-2 text-right text-[10px] text-faint">Answer to continue, or use Previous to review.</p>}
        </article>
      </div>
    );
  }

  if (phase === "ratings") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button className="button button-ghost button-sm" onClick={() => setPhase("choose")}><ArrowLeft size={13} /> Calibration menu</button>
          <button className="button button-primary button-sm" disabled={saving} onClick={() => void submitRatings()}>
            {saving && <LoaderCircle size={13} className="animate-spin" />} Save self-rating baseline
          </button>
        </div>
        <div>
          <p className="eyebrow">Self-rating map</p>
          <h1 className="mt-1 font-serif text-3xl">How solid is each micro-topic today?</h1>
          <p className="mt-2 max-w-[64ch] text-[13px] text-muted">0 = never seen, 40 = fragile, 65 = can solve with effort, 85+ = exam-ready. Sliders start at 40 so untouched topics stay open in the planner.</p>
        </div>
        <div className="space-y-5">
          {SYLLABUS_SECTIONS.map((section) => {
            const sectionTopics = topics.filter((node) => node.sectionId === section.id);
            if (!sectionTopics.length) return null;
            return (
              <section key={section.id} className="panel p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-xl">{section.title}</h2>
                  <span className="badge">{sectionTopics.length} topics</span>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {sectionTopics.map((topic) => {
                    const value = ratings[topic.id] ?? 40;
                    return (
                      <label key={topic.id} className="block rounded-lg border bg-canvas px-3 py-2.5">
                        <span className="flex items-center justify-between gap-2 text-[11.5px] font-medium">
                          <span className="truncate">{topic.title}</span>
                          <span className="num font-mono text-[11px] text-accent">{value}</span>
                        </span>
                        <input
                          type="range" min={0} max={100} step={5} value={value}
                          onChange={(event) => setRatings((previous) => ({ ...previous, [topic.id]: Number(event.target.value) }))}
                          className="mt-2"
                          aria-label={`Self-rating for ${topic.title}`}
                        />
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <div className="flex justify-end">
          <button className="button button-primary" disabled={saving} onClick={() => void submitRatings()}>
            {saving && <LoaderCircle size={13} className="animate-spin" />} Save self-rating baseline
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <div className="panel p-6 md:p-8">
        <p className="eyebrow">Calibration complete</p>
        {result ? (
          <>
            <h1 className="mt-1 font-serif text-3xl">Baseline captured: <span className="num">{result.rawScore}</span> / {result.maximumScore}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">Topic baselines are now seeded from your answers. Unanswered or missed concepts stay open in the adaptive planner; your Flight Deck is updated.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {Object.entries(result.sectionScores).map(([sectionId, score]) => (
                <div key={sectionId} className="sunken px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-medium">{SECTION_TITLE[sectionId as keyof typeof SECTION_TITLE] ?? sectionId}</span>
                    <span className="num font-semibold">{score}%</span>
                  </div>
                  <ProgressBar value={score} tone={score >= 70 ? "sage" : score >= 40 ? "amber" : "danger"} className="mt-2" />
                </div>
              ))}
            </div>
            <details className="mt-5 rounded-xl border bg-canvas p-4">
              <summary className="cursor-pointer text-[12px] font-semibold">Review answers &amp; explanations ({result.results.length} questions)</summary>
              <div className="mt-3 space-y-3">
                {result.results.map((entry, position) => {
                  const scored = scoreQuestion(entry.question, entry.response);
                  return (
                    <div key={entry.question.id} className="rounded-lg border bg-surface p-3">
                      <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted">
                        {scored.isCorrect ? <CheckCircle2 size={13} className="text-[color:var(--sage)]" /> : <XCircle size={13} className="text-[color:var(--danger)]" />}
                        Q{position + 1} · {entry.question.type} · {entry.question.marks}m · {scored.isCorrect ? "Correct" : scored.status === "UNATTEMPTED" ? "Unattempted" : "Incorrect"}
                      </div>
                      <div className="mt-2"><QuestionStem question={entry.question} /></div>
                      <p className="mt-2 text-[11px] text-muted"><span className="font-semibold text-ink">Why: </span>{entry.question.explanationLatex}</p>
                    </div>
                  );
                })}
              </div>
            </details>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/" className="button button-primary">Open Flight Deck</Link>
              <Link href="/planner" className="button button-outline">View adaptive planner</Link>
              <button className="button button-ghost" onClick={() => chooseMode("questions")}>Retake diagnostic</button>
            </div>
          </>
        ) : (
          <>
            <h1 className="mt-1 font-serif text-3xl">Self-rating baseline saved</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">Your per-topic confidence is now the provisional baseline. Practice attempts, Feynman checks and FSRS reviews will sharpen it over time.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/" className="button button-primary">Open Flight Deck</Link>
              <Link href="/planner" className="button button-outline">View adaptive planner</Link>
              <button className="button button-ghost" onClick={() => chooseMode("ratings")}>Adjust ratings</button>
            </div>
          </>
        )}
      </div>
      <p className="text-center text-[10px] text-faint">
        {clockReady
          ? `Session length: ${formatDuration(Math.max(1, Math.round((now.getTime() - new Date(startedAt).getTime()) / 1000)))} · saved locally`
          : "Session saved locally"}
      </p>
    </div>
  );
}
