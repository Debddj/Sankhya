"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Clock, Flame, Lightbulb, LoaderCircle,
  Play, RotateCcw, ShieldAlert, Sparkles, Target, XCircle,
} from "lucide-react";
import type { Confidence, Difficulty, ErrorCategory, Question, QuestionType, SectionId, UserResponse } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { useAppData } from "@/hooks/use-app-data";
import { useNow } from "@/hooks/use-now";
import { useUIStore } from "@/hooks/use-ui-store";
import { PRACTICE_MODES, filterPracticeQuestions, answerText, summarizeOutcomes, type PracticeMode } from "@/lib/practice";
import { ERROR_CATEGORIES, QUESTION_TYPE_LABEL, SECTION_TITLE, TRAP_HINT } from "@/lib/presentation";
import { scoreQuestion } from "@/lib/exam";
import { recordPracticeAttempt, tagAttemptError } from "@/lib/study-actions";
import { formatDuration } from "@/lib/utils";
import { ProgressBar } from "@/components/ui/progress";
import { MathText } from "@/components/ui/math-text";
import { toast } from "@/components/ui/toast";
import { QuestionInput, QuestionMeta, QuestionStem, emptyResponse, hasResponse } from "@/components/practice/question-input";
import { QuestionGenerator } from "@/components/practice/question-generator";

const CONFIDENCE_OPTIONS: Array<{ id: Confidence; label: string; hint: string }> = [
  { id: "SURE", label: "Sure", hint: "I can defend every step." },
  { id: "EDUCATED", label: "Educated guess", hint: "Narrowed to 2 options or an estimate." },
  { id: "GUESSING", label: "Guessing", hint: "Mostly intuition — flag it." },
];

interface Outcome {
  questionId: string;
  isCorrect: boolean;
  marksAwarded: number;
  negativeDrag: number;
  status: string;
  errorCategory?: ErrorCategory;
}

type Phase = "setup" | "active" | "summary";

export function PracticeArena() {
  const data = useAppData();
  const searchParams = useSearchParams();
  const { now } = useNow(1000);
  const setActiveQuestion = useUIStore((state) => state.setActiveQuestion);

  const initialMode = (searchParams.get("mode") as PracticeMode | null) ?? "UNTIMED";
  const [mode, setMode] = useState<PracticeMode>(PRACTICE_MODES.some((entry) => entry.id === initialMode) ? initialMode : "UNTIMED");
  const [sectionId, setSectionId] = useState<SectionId | "ALL">((searchParams.get("section") as SectionId | null) ?? "ALL");
  const [nodeId, setNodeId] = useState<string>(searchParams.get("node") ?? "ALL");
  const [type, setType] = useState<QuestionType | "ALL">("ALL");
  const [difficulty, setDifficulty] = useState<Difficulty | "ALL">("ALL");
  const startId = searchParams.get("start");

  const [phase, setPhase] = useState<Phase>("setup");
  const [sessionQuestions, setSessionQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, UserResponse>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [attemptIds, setAttemptIds] = useState<Record<string, string>>({});
  const [tagged, setTagged] = useState<Record<string, boolean>>({});
  const [hints, setHints] = useState<Record<string, number>>({});
  const [confidence, setConfidence] = useState<Record<string, Confidence | undefined>>({});
  const [errorChoice, setErrorChoice] = useState<ErrorCategory | null>(null);
  const [reflection, setReflection] = useState("");
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const questionEnteredAt = useRef(0);

  const nodes = useMemo(() => data?.nodes ?? [], [data?.nodes]);
  const topics = useMemo(() => nodes.filter((node) => node.kind === "topic"), [nodes]);
  const current = phase === "active" ? sessionQuestions[index] : undefined;

  useEffect(() => {
    if (!current) {
      setActiveQuestion(null);
      return;
    }
    setActiveQuestion({
      stemLatex: current.stemLatex, type: current.type, marks: current.marks,
      hintLadder: current.hintLadder, explanationLatex: current.explanationLatex,
    });
  }, [current, setActiveQuestion]);

  const finishSession = useCallback(() => {
    setPhase("summary");
    setDeadline(null);
    setActiveQuestion(null);
  }, [setActiveQuestion]);

  useEffect(() => {
    if (phase !== "active" || deadline === null) return;
    const remaining = deadline - Date.now();
    const id = setTimeout(() => finishSession(), Math.max(0, remaining));
    return () => clearTimeout(id);
  }, [phase, deadline, finishSession]);

  function buildPool() {
    if (!data) return [];
    const pool = filterPracticeQuestions(data.questions, {
      mode,
      sectionId: sectionId === "ALL" ? null : sectionId,
      nodeId: nodeId === "ALL" ? null : nodeId,
      type: type === "ALL" ? null : type,
      difficulty: difficulty === "ALL" ? null : difficulty,
      limit: mode === "UNTIMED" ? undefined : 12,
      seed: 17,
    });
    if (startId) {
      const pinned = pool.find((question) => question.id === startId) ?? data.questions.find((question) => question.id === startId);
      if (pinned) return [pinned, ...pool.filter((question) => question.id !== pinned.id)];
    }
    return pool;
  }

  function startSession() {
    const pool = buildPool();
    if (!pool.length) {
      toast("No curated questions match these filters. Widen the section or clear the topic.");
      return;
    }
    setSessionQuestions(pool);
    setIndex(0);
    setResponses({});
    setRevealed({});
    setSaved({});
    setAttemptIds({});
    setTagged({});
    setHints({});
    setConfidence({});
    setErrorChoice(null);
    setReflection("");
    setOutcomes([]);
    questionEnteredAt.current = Date.now();
    setDeadline(mode === "SPRINT" ? Date.now() + 10 * 60 * 1000 : null);
    setPhase("active");
  }

  function elapsedForCurrent() {
    return Math.max(1, Math.round((Date.now() - questionEnteredAt.current) / 1000));
  }

  async function saveAttempt(question: Question, category?: ErrorCategory) {
    const response = responses[question.id] ?? emptyResponse(question);
    const timeSpentSec = elapsedForCurrent();
    const result = scoreQuestion(question, response);
    const outcome = await recordPracticeAttempt({
      question, response, confidence: confidence[question.id], timeSpentSec,
      hintsUsed: hints[question.id] ?? 0,
      errorCategory: category, reflectionNote: category ? reflection : undefined,
    });
    setAttemptIds((previous) => ({ ...previous, [question.id]: outcome.attempt.id }));
    setOutcomes((previous) => [
      ...previous.filter((entry) => entry.questionId !== question.id),
      {
        questionId: question.id, isCorrect: result.isCorrect, marksAwarded: result.marksAwarded,
        negativeDrag: result.negativeDrag, status: result.status, errorCategory: category,
      },
    ]);
    setSaved((previous) => ({ ...previous, [question.id]: true }));
    return result;
  }

  async function handleSubmit() {
    if (!current || busy) return;
    const key = current.id;
    const response = responses[key] ?? emptyResponse(current);
    if (!hasResponse(current, response)) { toast("Choose or enter an answer first"); return; }
    if (!confidence[key]) { toast("Tag your confidence before checking the answer"); return; }
    setBusy(true);
    try {
      // Every checked answer is persisted immediately; wrong answers are tagged afterwards.
      const result = await saveAttempt(current);
      setRevealed((previous) => ({ ...previous, [key]: true }));
      if (result.isCorrect) {
        toast(`Correct · +${result.marksAwarded} mark${result.marksAwarded === 1 ? "" : "s"}`);
      } else {
        toast("Answer logged · tag the root cause or end the session safely.");
      }
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save this attempt");
    } finally {
      setBusy(false);
    }
  }

  async function applyErrorTag(category: ErrorCategory) {
    if (!current) return false;
    const question = current;
    const attemptId = attemptIds[question.id];
    if (!attemptId) return false;
    setBusy(true);
    try {
      await tagAttemptError({ question, attemptId, errorCategory: category, reflectionNote: reflection });
      setTagged((previous) => ({ ...previous, [question.id]: true }));
      setOutcomes((previous) => previous.map((entry) => (
        entry.questionId === question.id ? { ...entry, errorCategory: category } : entry
      )));
      return true;
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save the error tag");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleTagAndSave() {
    if (!current || busy || !errorChoice) return;
    const ok = await applyErrorTag(errorChoice);
    if (ok) toast("Logged to Error Vault · missed-question card scheduled");
  }

  function advance() {
    setErrorChoice(null);
    setReflection("");
    questionEnteredAt.current = Date.now();
    if (index >= sessionQuestions.length - 1) finishSession();
    else setIndex((value) => value + 1);
  }

  if (!data) return <div className="shimmer h-96" aria-busy="true" />;

  const modeMeta = PRACTICE_MODES.find((entry) => entry.id === mode) ?? PRACTICE_MODES[0]!;
  const sectionTopics = topics.filter((node) => sectionId === "ALL" || node.sectionId === sectionId);

  if (phase === "setup") {
    const preview = buildPool();
    return (
      <div className="space-y-6">
        <header className="page-head">
          <div>
            <p className="eyebrow">Practice Arena · adaptive drilling</p>
            <h1 className="page-title mt-1">Precision over volume.</h1>
            <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-muted">
              Untimed mastery with a 3-tier hint ladder, mandatory confidence tagging, and a five-category error taxonomy. Every miss becomes an FSRS card automatically.
            </p>
          </div>
          <Link href="/review?tab=errors" className="button button-outline button-sm"><AlertTriangle size={13} /> Review Error Vault</Link>
        </header>

        <section className="grid gap-3 md:grid-cols-3" aria-label="Practice modes">
          {PRACTICE_MODES.map((entry) => (
            <button
              key={entry.id}
              onClick={() => setMode(entry.id)}
              aria-pressed={mode === entry.id}
              className={`panel p-4 text-left transition-colors ${mode === entry.id ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "hover:border-[var(--line-strong)]"}`}
            >
              <div className="flex items-center justify-between">
                <span className="eyebrow">{entry.minutes ? `${entry.minutes}-min timed` : "Self-paced"}</span>
                {entry.id === "SPRINT" ? <Clock size={14} className="text-accent" /> : entry.id === "TRAP_HUNTER" ? <ShieldAlert size={14} className="text-[color:var(--danger)]" /> : <Target size={14} className="text-accent" />}
              </div>
              <p className="mt-1.5 font-serif text-xl">{entry.label}</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{entry.blurb}</p>
            </button>
          ))}
        </section>

        <section className="panel p-5">
          <p className="eyebrow">Session filters</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className="field-label">Section</span>
              <select className="select" value={sectionId} onChange={(event) => { const next = event.target.value as SectionId | "ALL"; setSectionId(next); if (nodeId !== "ALL" && nodes.find((node) => node.id === nodeId)?.sectionId !== next && next !== "ALL") setNodeId("ALL"); }}>
                <option value="ALL">All 8 sections</option>
                {SYLLABUS_SECTIONS.map((section) => (
                  <option key={section.id} value={section.id}>{String(section.number).padStart(2, "0")} · {section.shortTitle}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Micro-topic</span>
              <select className="select" value={nodeId} onChange={(event) => {
                const value = event.target.value;
                setNodeId(value);
                if (value === "ALL") return;
                const topic = topics.find((node) => node.id === value);
                if (topic) setSectionId(topic.sectionId);
              }}>
                <option value="ALL">All topics</option>
                {SYLLABUS_SECTIONS.map((section) => {
                  const sectionList = (sectionId === "ALL" ? sectionTopics : sectionTopics.filter((node) => node.sectionId === section.id)).filter((node) => node.sectionId === section.id);
                  if (!sectionList.length) return null;
                  return (
                    <optgroup key={section.id} label={section.shortTitle}>
                      {sectionList.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
                    </optgroup>
                  );
                })}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Question type</span>
              <select className="select" value={type} onChange={(event) => setType(event.target.value as QuestionType | "ALL")}>
                <option value="ALL">MCQ + MSQ + NAT</option>
                <option value="MCQ">{QUESTION_TYPE_LABEL.MCQ} · −1/3 or −2/3 negative</option>
                <option value="MSQ">{QUESTION_TYPE_LABEL.MSQ} · exact subset, no negative</option>
                <option value="NAT">{QUESTION_TYPE_LABEL.NAT} · tolerance range, no negative</option>
              </select>
            </label>
            <label className="block">
              <span className="field-label">Difficulty</span>
              <select className="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | "ALL")}>
                <option value="ALL">All levels</option>
                <option value="FOUNDATIONAL">Foundational</option>
                <option value="GATE_STANDARD">GATE standard</option>
                <option value="IITM_BOSS">IITM boss</option>
              </select>
            </label>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div>
              <p className="text-[12.5px] font-semibold">{preview.length} question{preview.length === 1 ? "" : "s"} ready · {modeMeta.label}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {nodeId !== "ALL" ? `Topic: ${topics.find((node) => node.id === nodeId)?.title ?? nodeId}` : sectionId !== "ALL" ? `Section: ${SECTION_TITLE[sectionId]}` : "Curated GATE-calibrated bank · no fake PYQ labels"}
                {startId ? " · pinned starting question included" : ""}
              </p>
            </div>
            <button className="button button-primary" onClick={startSession} disabled={!preview.length}>
              <Play size={14} /> Start {modeMeta.label} {preview.length ? `· ${Math.min(preview.length, 12)}${mode === "UNTIMED" && preview.length > 12 ? "+" : ""} Qs` : ""}
            </button>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Exam scoring reminders">
          {[
            ["MCQ", "Correct +marks · wrong −⅓ of 1m or −⅔ of 2m · blank 0"],
            ["MSQ", "Exact subset only · no partial credit · no negative marking"],
            ["NAT", "Numerical value inside the tolerance window · no negative marking"],
            ["Hints", "Reveal tier 1 → 2 → 3. Hints are visible to the AI tutor and reduce mastery credit for a correct answer (×1.00 → ×0.85 → ×0.70 → ×0.55)."],
          ].map(([title, body]) => (
            <div key={title} className="sunken px-4 py-3">
              <p className="badge badge-math">{title}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </section>

        <QuestionGenerator
          providerConfig={data.settings?.providerConfig ?? { provider: "NONE" }}
          topics={topics}
          defaultNodeId={nodeId !== "ALL" ? nodeId : undefined}
        />
      </div>
    );
  }

  if (phase === "summary") {
    const summaryMeta = summarizeOutcomes(outcomes);
    const accuracyTone = summaryMeta.accuracy >= 75 ? "sage" : summaryMeta.accuracy >= 50 ? "amber" : "danger";
    const totalQuestions = sessionQuestions.length;
    const unattempted = Math.max(0, totalQuestions - outcomes.length);
    return (
      <div className="mx-auto max-w-[860px] space-y-5">
        <div className="panel p-6 md:p-8">
          <p className="eyebrow">Session complete · {modeMeta.label}</p>
          <h1 className="mt-1 font-serif text-3xl">You logged {outcomes.length} attempt{outcomes.length === 1 ? "" : "s"}.</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            {unattempted ? `${unattempted} question${unattempted === 1 ? "" : "s"} left unattempted. ` : ""}Every miss created a missed-question card in your FSRS deck and every error tag waits in the Error Vault.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <div className="sunken px-4 py-3"><span className="eyebrow">Accuracy</span><p className={`num mt-1 font-serif text-3xl ${accuracyTone === "sage" ? "text-[color:var(--sage)]" : accuracyTone === "amber" ? "text-[color:var(--amber)]" : "text-[color:var(--danger)]"}`}>{summaryMeta.accuracy}%</p></div>
            <div className="sunken px-4 py-3"><span className="eyebrow">Correct</span><p className="num mt-1 font-serif text-3xl">{summaryMeta.correct}<span className="text-sm text-muted">/{summaryMeta.answered}</span></p></div>
            <div className="sunken px-4 py-3"><span className="eyebrow">Marks earned</span><p className="num mt-1 font-serif text-3xl">{summaryMeta.marksEarned}</p></div>
            <div className="sunken px-4 py-3"><span className="eyebrow">Negative drag</span><p className="num mt-1 font-serif text-3xl text-[color:var(--danger)]">−{summaryMeta.negativeDrag}</p></div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="button button-primary" onClick={startSession}><RotateCcw size={13} /> Run this session again</button>
            <button className="button button-outline" onClick={() => { setPhase("setup"); setOutcomes([]); }}>Change filters</button>
            <Link href="/review?tab=errors" className="button button-outline"><AlertTriangle size={13} /> Error Vault</Link>
            <Link href="/review?tab=deck" className="button button-outline"><Sparkles size={13} /> FSRS deck</Link>
          </div>
        </div>

        {outcomes.length > 0 && (
          <div className="panel overflow-hidden">
            <div className="border-b px-5 py-3"><p className="eyebrow">Attempt log</p></div>
            <div className="divide-y">
              {outcomes.map((outcome) => {
                const question = sessionQuestions.find((entry) => entry.id === outcome.questionId);
                return (
                  <div key={outcome.questionId} className="flex flex-wrap items-start gap-3 px-5 py-3">
                    {outcome.isCorrect ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[color:var(--sage)]" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-[color:var(--danger)]" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-muted">{question ? `${question.type} · ${question.marks}m · ${SECTION_TITLE[question.sectionId]}` : outcome.questionId}</p>
                      {question && <MathText className="mt-1 line-clamp-2 text-[12px]">{question.stemLatex}</MathText>}
                    </div>
                    <span className="badge">{outcome.status === "UNATTEMPTED" ? "Unattempted" : outcome.marksAwarded > 0 ? `+${outcome.marksAwarded}m` : outcome.marksAwarded < 0 ? `${outcome.marksAwarded.toFixed(2)}m` : "0m"}</span>
                    {outcome.errorCategory && <span className="badge badge-danger">{ERROR_CATEGORIES.find((entry) => entry.id === outcome.errorCategory)?.label}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!current) return null;
  const key = current.id;
  const response = responses[key] ?? emptyResponse(current);
  const isRevealed = !!revealed[key];
  const isSaved = !!saved[key];
  const result = isRevealed ? scoreQuestion(current, response) : null;
  const hintCount = hints[key] ?? 0;
  const isLast = index >= sessionQuestions.length - 1;
  const answeredCount = Object.keys(saved).length;
  const correctCount = outcomes.filter((entry) => entry.isCorrect).length;
  const remainingMs = deadline !== null ? Math.max(0, deadline - now.getTime()) : null;

  return (
    <div className="mx-auto max-w-[900px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="button button-ghost button-sm" onClick={finishSession}><ArrowLeft size={13} /> End session</button>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span className="badge badge-accent">{modeMeta.label}</span>
          <span className="badge">{SECTION_TITLE[current.sectionId]}</span>
          <span className="num">Q{index + 1} / {sessionQuestions.length}</span>
          <span className="num">✓ {correctCount} · logged {answeredCount}</span>
          {remainingMs !== null && (
            <span className={`num flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-semibold ${remainingMs < 60_000 ? "bg-[var(--danger-soft)] text-[color:var(--danger)]" : "bg-[var(--accent-soft)] text-accent"}`}>
              <Clock size={11} /> {formatDuration(remainingMs / 1000)}
            </span>
          )}
        </div>
      </div>
      <ProgressBar value={((index + (isRevealed ? 1 : 0)) / sessionQuestions.length) * 100} tone="accent" label="Session progress" />

      <article className="panel p-5 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <QuestionMeta question={current} />
          <span className="text-[10px] text-faint">{current.sectionId === "general-aptitude" ? "General Aptitude · 15 marks" : "Core DA · 85 marks"}</span>
        </div>
        <div className="mt-4"><QuestionStem question={current} /></div>
        <div className="mt-5"><QuestionInput question={current} response={response} reveal={isRevealed} onChange={(next) => { if (isRevealed) return; setResponses((previous) => ({ ...previous, [key]: next })); }} /></div>

        {current.type === "MSQ" && !isRevealed && (
          <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted"><AlertTriangle size={12} className="mt-0.5 shrink-0 text-[color:var(--amber)]" /> MSQ rule: every correct option and no incorrect option. No partial credit, no negative marking.</p>
        )}

        {isRevealed && result && (
          <div className={`mt-5 rounded-xl border p-4 ${result.isCorrect ? "border-[color:var(--sage)] bg-[var(--sage-soft)]" : "border-[color:var(--danger)] bg-[var(--danger-soft)]"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[12.5px] font-semibold">
                {result.isCorrect ? <CheckCircle2 size={15} className="text-[color:var(--sage)]" /> : <XCircle size={15} className="text-[color:var(--danger)]" />}
                {result.isCorrect ? "Correct" : result.status === "UNATTEMPTED" ? "Unattempted" : "Incorrect"}
              </p>
              <span className="num font-mono text-[11px]">{result.marksAwarded > 0 ? `+${result.marksAwarded}` : result.marksAwarded < 0 ? result.marksAwarded.toFixed(2) : "0"} marks{result.negativeDrag > 0 ? ` · negative drag ${result.negativeDrag.toFixed(2)}` : ""}</span>
            </div>
            <div className="mt-2 text-[12px]"><span className="font-semibold">Answer: </span><MathText className="inline text-[12px]">{answerText(current)}</MathText></div>
            <div className="mt-2 text-[12px] leading-relaxed"><span className="font-semibold">Why: </span><MathText className="inline text-[12px] text-muted">{current.explanationLatex}</MathText></div>
            {current.distractorNotes.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-muted">
                {current.distractorNotes.map((note) => <li key={note}>· {note}</li>)}
              </ul>
            )}
          </div>
        )}

        {!isRevealed && (
          <>
            <div className="mt-5 rounded-xl border bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="eyebrow">Hint ladder · {hintCount}/3 revealed</p>
                <button className="button button-outline button-sm" disabled={hintCount >= 3} onClick={() => setHints((previous) => ({ ...previous, [key]: Math.min(3, hintCount + 1) }))}>
                  <Lightbulb size={12} /> {hintCount === 0 ? "Reveal hint 1 (nudge)" : hintCount === 1 ? "Reveal hint 2 (method)" : hintCount === 2 ? "Reveal hint 3 (full setup)" : "All hints revealed"}
                </button>
              </div>
              {hintCount > 0 && (
                <ol className="mt-3 space-y-2">
                  {current.hintLadder.slice(0, hintCount).map((hint, hintIndex) => (
                    <li key={hintIndex} className="flex gap-2 rounded-lg border bg-surface px-3 py-2 text-[11.5px] leading-relaxed">
                      <span className="badge badge-math h-fit">Tier {hintIndex + 1}</span>
                      <MathText className="min-w-0 flex-1">{hint}</MathText>
                    </li>
                  ))}
                </ol>
              )}
              {hintCount === 0 && <p className="mt-2 text-[10.5px] leading-relaxed text-muted">Try unaided first. Tier 1 is a nudge, tier 2 names the method, tier 3 walks the setup — each revealed hint reduces the mastery credit for this answer (×1.00 → ×0.85 → ×0.70 → ×0.55), not your honesty.</p>}
            </div>

            <div className="mt-4">
              <p className="field-label">Confidence tag <span className="font-normal text-muted">(required before checking)</span></p>
              <div className="grid gap-2 sm:grid-cols-3">
                {CONFIDENCE_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    onClick={() => setConfidence((previous) => ({ ...previous, [key]: option.id }))}
                    aria-pressed={confidence[key] === option.id}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${confidence[key] === option.id ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:border-[var(--line-strong)]"}`}
                  >
                    <span className="block text-[11.5px] font-semibold">{option.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted">{option.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <button className="button button-ghost button-sm" onClick={advance}>{isLast ? "Finish without answering" : "Skip question"} <ArrowRight size={12} /></button>
              <button className="button button-primary" disabled={!hasResponse(current, response) || !confidence[key] || busy} onClick={() => void handleSubmit()}>
                {busy ? <LoaderCircle size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Check answer
              </button>
            </div>
          </>
        )}

        {isRevealed && result && !result.isCorrect && !tagged[key] && (
          <div className="mt-4 rounded-xl border border-[color:var(--danger)] bg-canvas p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[color:var(--danger)]" />
              <div>
                <p className="text-[12.5px] font-semibold">Tag the root cause before moving on</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">A mistake without a cause is just noise. Pick the category that honestly matches what happened — it drives your remediation hint and planner repair block.</p>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {ERROR_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setErrorChoice(category.id)}
                  aria-pressed={errorChoice === category.id}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${errorChoice === category.id ? "border-[var(--danger)] bg-[var(--danger-soft)]" : "bg-surface hover:border-[var(--line-strong)]"}`}
                >
                  <span className="block text-[11px] font-semibold">{category.label}</span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-muted">{category.blurb}</span>
                </button>
              ))}
            </div>
            {errorChoice && (
              <>
                <div className="callout callout-amber mt-3 text-[11.5px] leading-relaxed"><span className="font-semibold">Repair move: </span>{TRAP_HINT[errorChoice]}</div>
                <label className="mt-3 block">
                  <span className="field-label">One-line reflection (optional)</span>
                  <input className="input" value={reflection} onChange={(event) => setReflection(event.target.value)} placeholder="e.g. Forgot Jacobian when changing variables." />
                </label>
              </>
            )}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button className="button button-ghost button-sm" disabled={busy} onClick={() => { void applyErrorTag("CONCEPT_GAP").then((ok) => { if (ok) advance(); }); }}>Skip tagging, log as concept gap</button>
              <button className="button button-danger" disabled={!errorChoice || busy} onClick={() => void handleTagAndSave()}>
                {busy ? <LoaderCircle size={14} className="animate-spin" /> : <Flame size={14} />} Save to Error Vault
              </button>
            </div>
          </div>
        )}

        {isRevealed && isSaved && (result?.isCorrect || tagged[key]) && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <span className="text-[11px] text-muted">Attempt logged · {current.type === "MSQ" ? "exact-subset scoring" : current.type === "NAT" ? "tolerance scoring" : "negative marking applied"}</span>
            <button className="button button-primary" onClick={advance}>{isLast ? "View session summary" : "Next question"} <ArrowRight size={13} /></button>
          </div>
        )}
      </article>

    </div>
  );
}
