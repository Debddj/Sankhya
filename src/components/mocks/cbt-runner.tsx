"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Calculator, CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag,
  RotateCcw, ShieldAlert,
} from "lucide-react";
import { db } from "@/db/database";
import type { MockSession, PaletteState, Question, UserResponse, UserSettings } from "@/db/types";
import { useNow } from "@/hooks/use-now";
import { useUIStore } from "@/hooks/use-ui-store";
import { analyzeMock } from "@/lib/mocks";
import { remediateMock } from "@/lib/study-actions";
import { SECTION_TITLE } from "@/lib/presentation";
import { formatDuration } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { ScientificCalculator } from "@/components/practice/calculator";
import { QuestionInput, QuestionMeta, QuestionStem, emptyResponse, hasResponse } from "@/components/practice/question-input";
import { MockAnalyzer } from "./mock-analyzer";

const PALETTE_META: Record<PaletteState, { label: string; button: string; swatch: string }> = {
  NOT_VISITED: {
    label: "Not visited",
    button: "border-[color:var(--line-strong)] bg-surface text-muted hover:border-[color:var(--faint)]",
    swatch: "border border-[color:var(--line-strong)] bg-surface",
  },
  NOT_ANSWERED: {
    label: "Not answered",
    button: "border-[color:var(--danger)] bg-[var(--danger-soft)] text-[color:var(--danger)]",
    swatch: "bg-[var(--danger)]",
  },
  ANSWERED: {
    label: "Answered",
    button: "border-[color:var(--sage)] bg-[var(--sage-soft)] text-[color:var(--sage)]",
    swatch: "bg-[var(--sage)]",
  },
  MARKED_FOR_REVIEW: {
    label: "Marked for review",
    button: "border-[color:var(--systems)] bg-[var(--systems-soft)] text-[color:var(--systems)]",
    swatch: "bg-[var(--systems)]",
  },
  ANSWERED_AND_MARKED_FOR_REVIEW: {
    label: "Answered & marked for review",
    button: "border-[color:var(--systems)] bg-[var(--systems-soft)] text-[color:var(--systems)]",
    swatch: "bg-[var(--systems)] ring-2 ring-[var(--sage)] ring-offset-1 ring-offset-[var(--surface)]",
  },
};

const PALETTE_ORDER: PaletteState[] = [
  "NOT_VISITED", "NOT_ANSWERED", "ANSWERED", "MARKED_FOR_REVIEW", "ANSWERED_AND_MARKED_FOR_REVIEW",
];

function paletteCounts(mock: MockSession): Record<PaletteState, number> {
  const counts: Record<PaletteState, number> = {
    NOT_VISITED: 0, NOT_ANSWERED: 0, ANSWERED: 0, MARKED_FOR_REVIEW: 0, ANSWERED_AND_MARKED_FOR_REVIEW: 0,
  };
  for (const id of mock.questionIds) {
    const state = mock.paletteStates[id] ?? "NOT_VISITED";
    counts[state] += 1;
  }
  return counts;
}

function isMarkedState(state: PaletteState) {
  return state === "MARKED_FOR_REVIEW" || state === "ANSWERED_AND_MARKED_FOR_REVIEW";
}

function NatAnswer({ question, value, readOnly, onChange }: {
  question: Question;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
}) {
  function press(key: string) {
    if (key === "back") { onChange(value.slice(0, -1)); return; }
    if (key === "clear") { onChange(""); return; }
    if (key === "neg") {
      onChange(value.startsWith("-") ? value.slice(1) : `-${value}`);
      return;
    }
    if (key === ".") {
      if (value.includes(".")) return;
      onChange(value === "" || value === "-" ? `${value}0.` : `${value}.`);
      return;
    }
    if (value.replace("-", "").length >= 15) return;
    onChange(value === "0" ? key : `${value}${key}`);
  }

  const keys = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "neg", "0", "."] as const;
  return (
    <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,1fr)_236px]">
      <div>
        <label htmlFor={`cbt-nat-${question.id}`} className="field-label">Numerical Answer Type · no negative marking</label>
        <input
          id={`cbt-nat-${question.id}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          readOnly={readOnly}
          aria-readonly={readOnly}
          onChange={(event) => {
            if (readOnly) return;
            onChange(event.target.value.replace(/[^0-9eE+\-.]/g, ""));
          }}
          placeholder="Enter numeric value"
          className="input num max-w-[280px] font-mono text-lg"
        />
        <p className="field-hint">
          {readOnly
            ? "Mouse-only exam realism is on: enter your answer with the keypad."
            : "Type a value or use the keypad. Use the algebraic calculator for arithmetic."} NAT is scored inside the tolerance window; no negative marking.
        </p>
      </div>
      <div className="rounded-xl border bg-canvas p-2.5" role="group" aria-label="NAT virtual numeric keypad">
        <div className="grid grid-cols-3 gap-1.5">
          {keys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => press(key)}
              className="num rounded-lg border bg-surface py-2 font-mono text-sm font-semibold transition-colors hover:bg-elevated"
              aria-label={key === "neg" ? "Toggle negative sign" : `Enter ${key}`}
            >
              {key === "neg" ? "±" : key}
            </button>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => press("back")} className="rounded-lg border bg-surface py-1.5 text-[11px] font-semibold hover:bg-elevated">⌫ Backspace</button>
          <button type="button" onClick={() => press("clear")} className="rounded-lg border bg-surface py-1.5 text-[11px] font-semibold hover:bg-elevated">Clear</button>
        </div>
      </div>
    </div>
  );
}

export function CbtRunner() {
  const params = useParams();
  const rawId = params?.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { now, ready: clockReady } = useNow(1000);
  const calculatorOpen = useUIStore((state) => state.calculatorOpen);
  const setCalculatorOpen = useUIStore((state) => state.setCalculatorOpen);

  const [mock, setMock] = useState<MockSession | null | undefined>(undefined);
  const [bank, setBank] = useState<Question[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loadError, setLoadError] = useState("");
  const [sectionOverride, setSectionOverride] = useState<{ questionId: string; section: "GA" | "CORE" } | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);

  const enteredRef = useRef<{ questionId: string; at: number }>({ questionId: "", at: 0 });
  const finishingRef = useRef(false);
  const analyzedIdRef = useRef<string | null>(null);

  const questionsById = useMemo(() => new Map(bank.map((question) => [question.id, question])), [bank]);

  const persist = useCallback((next: MockSession) => {
    setMock(next);
    db.mocks.put(next).catch((cause: unknown) => {
      toast(cause instanceof Error ? cause.message : "Could not autosave this mock session in your browser.");
    });
  }, []);

  const withElapsed = useCallback((base: MockSession, stampMs = Date.now()): MockSession => {
    const currentId = base.questionIds[base.currentIndex];
    const entry = enteredRef.current;
    if (!currentId || !entry || entry.questionId !== currentId) return base;
    const delta = Math.max(0, (stampMs - entry.at) / 1000);
    entry.at = stampMs;
    if (delta <= 0) return base;
    const previous = base.questionTimesSec[currentId] ?? 0;
    return {
      ...base,
      questionTimesSec: { ...base.questionTimesSec, [currentId]: Math.round((previous + delta) * 100) / 100 },
    };
  }, []);

  const moveTo = useCallback((base: MockSession, targetIndex: number, stampMs = Date.now()): MockSession => {
    const timed = withElapsed(base, stampMs);
    const bounded = Math.max(0, Math.min(timed.questionIds.length - 1, targetIndex));
    const targetId = timed.questionIds[bounded];
    if (!targetId) return timed;
    const previousState = timed.paletteStates[targetId] ?? "NOT_VISITED";
    const paletteStates = previousState === "NOT_VISITED"
      ? { ...timed.paletteStates, [targetId]: "NOT_ANSWERED" as PaletteState }
      : timed.paletteStates;
    enteredRef.current = { questionId: targetId, at: stampMs };
    return { ...timed, currentIndex: bounded, paletteStates };
  }, [withElapsed]);

  const submitMock = useCallback(async (auto: boolean) => {
    if (!mock || mock.submittedAt || finishingRef.current) return;
    finishingRef.current = true;
    try {
      const stamp = Date.now();
      const timed = withElapsed(mock, stamp);
      const submittedAt = new Date(stamp).toISOString();
      const analysis = analyzeMock({ ...timed, submittedAt }, bank);
      const finalMock: MockSession = {
        ...timed,
        submittedAt,
        rawScore: analysis.rawScore,
        negativeDrag: analysis.negativeDrag,
        sectionBreakdown: analysis.sectionBreakdown,
      };
      enteredRef.current = { questionId: "", at: 0 };
      await db.mocks.put(finalMock);
      // Every attempted mock answer immediately feeds mastery; misses also become Error Vault entries.
      await remediateMock(finalMock, bank).catch(() => 0);
      setMock(finalMock);
      setSubmitOpen(false);
      toast(auto
        ? `Time up · submitted automatically · ${analysis.rawScore}/${analysis.maximumScore} marks`
        : `Mock submitted · ${analysis.rawScore}/${analysis.maximumScore} marks`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not submit this mock. Your answers remain saved locally.");
    } finally {
      finishingRef.current = false;
    }
  }, [mock, bank, withElapsed]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!id) {
        setMock(null);
        setLoadError("No mock session id was provided.");
        return;
      }
      try {
        const [found, questions, storedSettings] = await Promise.all([
          db.mocks.get(id),
          db.questions.toArray(),
          db.settings.get("singleton"),
        ]);
        if (cancelled) return;
        setBank(questions);
        setSettings(storedSettings ?? null);
        if (!found) {
          setMock(null);
          setLoadError("");
          return;
        }
        const currentId = found.questionIds[found.currentIndex] ?? found.questionIds[0] ?? "";
        if (currentId) enteredRef.current = { questionId: currentId, at: Date.now() };
        // Mark the opening question as visited once per loaded session.
        if (!found.submittedAt && currentId && (found.paletteStates[currentId] ?? "NOT_VISITED") === "NOT_VISITED") {
          const opened: MockSession = {
            ...found,
            paletteStates: { ...found.paletteStates, [currentId]: "NOT_ANSWERED" },
          };
          await db.mocks.put(opened);
          if (cancelled) return;
          setMock(opened);
          return;
        }
        setMock(found);
      } catch (cause) {
        if (cancelled) return;
        setLoadError(cause instanceof Error ? cause.message : "Could not open this mock session.");
        setMock(null);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [id]);

  const currentQuestionId = mock && !mock.submittedAt ? mock.questionIds[mock.currentIndex] : undefined;
  const current = currentQuestionId ? questionsById.get(currentQuestionId) : undefined;

  // The palette tab follows the active question, unless the candidate has
  // explicitly browsed to the other section for this question.
  const naturalSection: "GA" | "CORE" = current?.sectionId === "general-aptitude" ? "GA" : "CORE";
  const activeSection: "GA" | "CORE" = sectionOverride && sectionOverride.questionId === current?.id
    ? sectionOverride.section
    : naturalSection;

  function chooseSection(section: "GA" | "CORE") {
    if (!current) return;
    setSectionOverride({ questionId: current.id, section });
  }

  // Strict CBT mode: the countdown cannot be paused; hitting zero submits automatically.
  useEffect(() => {
    if (!clockReady || !mock || mock.submittedAt) return;
    const endMs = new Date(mock.startedAt).getTime() + mock.durationSec * 1000;
    const remainingMs = endMs - Date.now();
    const timer = setTimeout(() => void submitMock(true), Math.max(0, remainingMs));
    return () => clearTimeout(timer);
  }, [clockReady, mock, submitMock]);

  // Clear any stale submission dialog when a mock is submitted.
  useEffect(() => {
    if (mock?.submittedAt && analyzedIdRef.current !== mock.id) {
      analyzedIdRef.current = mock.id;
      setSubmitOpen(false);
      setCalculatorOpen(false);
    }
  }, [mock, setCalculatorOpen]);

  if (mock === undefined) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4">
        <div className="w-full max-w-md space-y-3" aria-busy="true">
          <div className="shimmer h-10 w-2/3" />
          <div className="shimmer h-44" />
          <p className="text-center text-[11.5px] text-muted">Opening your CBT session…</p>
        </div>
      </div>
    );
  }

  if (mock === null) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4">
        <div className="panel max-w-md p-6 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--danger-soft)] text-[color:var(--danger)]"><AlertTriangle size={22} /></span>
          <h1 className="mt-3 font-serif text-2xl">Mock session not found</h1>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            {loadError || "This mock id does not exist in this browser. Sessions are stored locally — start a new mock from the Mock Lab."}
          </p>
          <Link href="/mocks" className="button button-primary mt-4"><ArrowLeft size={14} /> Back to Mock Lab</Link>
        </div>
      </div>
    );
  }

  if (mock.submittedAt) {
    return (
      <div className="min-h-screen bg-canvas">
        <MockAnalyzer mock={mock} questions={bank} />
      </div>
    );
  }

  if (!current) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4">
        <div className="panel max-w-md p-6 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--amber-soft)] text-[color:var(--amber)]"><AlertTriangle size={22} /></span>
          <h1 className="mt-3 font-serif text-2xl">Questions unavailable</h1>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            The curated question bank could not be matched to this mock session. Return to the Mock Lab and start a fresh session.
          </p>
          <Link href="/mocks" className="button button-primary mt-4"><ArrowLeft size={14} /> Back to Mock Lab</Link>
        </div>
      </div>
    );
  }

  const index = mock.currentIndex;
  const total = mock.questionIds.length;
  const currentKey = current.id;
  const response = mock.responses[currentKey] ?? emptyResponse(current);
  const currentState = mock.paletteStates[currentKey] ?? "NOT_ANSWERED";
  const mouseOnly = settings?.mouseOnlyCalc ?? false;
  const deadlineMs = new Date(mock.startedAt).getTime() + mock.durationSec * 1000;
  const remainingSec = clockReady ? Math.max(0, Math.floor((deadlineMs - now.getTime()) / 1000)) : mock.durationSec;
  const counts = paletteCounts(mock);
  const answeredTotal = counts.ANSWERED + counts.ANSWERED_AND_MARKED_FOR_REVIEW;
  const unansweredTotal = counts.NOT_VISITED + counts.NOT_ANSWERED;

  const entries = mock.questionIds.map((questionId, order) => ({
    id: questionId, index: order, question: questionsById.get(questionId),
  }));
  const gaEntries = entries.filter((entry) => entry.question?.sectionId === "general-aptitude");
  const coreEntries = entries.filter((entry) => entry.question && entry.question.sectionId !== "general-aptitude");
  const filteredEntries = activeSection === "GA" ? gaEntries : coreEntries;
  const paletteEntries = filteredEntries.length ? filteredEntries : entries;

  function handleResponseChange(next: UserResponse) {
    if (!mock || !current) return;
    const answered = hasResponse(current, next);
    const marked = isMarkedState(mock.paletteStates[current.id] ?? "NOT_ANSWERED");
    const nextState: PaletteState = answered
      ? (marked ? "ANSWERED_AND_MARKED_FOR_REVIEW" : "ANSWERED")
      : (marked ? "MARKED_FOR_REVIEW" : "NOT_ANSWERED");
    persist({
      ...mock,
      responses: { ...mock.responses, [current.id]: next },
      paletteStates: { ...mock.paletteStates, [current.id]: nextState },
    });
  }

  function handleSaveAndNext() {
    if (!mock || !current) return;
    const stamp = Date.now();
    let next = withElapsed(mock, stamp);
    const state = next.paletteStates[current.id] ?? "NOT_ANSWERED";
    const answered = hasResponse(current, next.responses[current.id]);
    const nextState: PaletteState = isMarkedState(state)
      ? (answered ? "ANSWERED_AND_MARKED_FOR_REVIEW" : "MARKED_FOR_REVIEW")
      : (answered ? "ANSWERED" : "NOT_ANSWERED");
    next = { ...next, paletteStates: { ...next.paletteStates, [current.id]: nextState } };
    if (next.currentIndex + 1 < next.questionIds.length) next = moveTo(next, next.currentIndex + 1, stamp);
    else toast("Last question reached. Revisit flagged items from the palette, then submit.");
    persist(next);
  }

  function handleMarkAndNext() {
    if (!mock || !current) return;
    const stamp = Date.now();
    let next = withElapsed(mock, stamp);
    const answered = hasResponse(current, next.responses[current.id]);
    const nextState: PaletteState = answered ? "ANSWERED_AND_MARKED_FOR_REVIEW" : "MARKED_FOR_REVIEW";
    next = { ...next, paletteStates: { ...next.paletteStates, [current.id]: nextState } };
    if (next.currentIndex + 1 < next.questionIds.length) next = moveTo(next, next.currentIndex + 1, stamp);
    else toast("Marked for review. Last question reached.");
    persist(next);
  }

  function handleClearResponse() {
    if (!mock || !current) return;
    const marked = isMarkedState(mock.paletteStates[current.id] ?? "NOT_ANSWERED");
    persist({
      ...mock,
      responses: { ...mock.responses, [current.id]: emptyResponse(current) },
      paletteStates: { ...mock.paletteStates, [current.id]: marked ? "MARKED_FOR_REVIEW" : "NOT_ANSWERED" },
    });
  }

  function goTo(targetIndex: number) {
    if (!mock || mock.submittedAt) return;
    persist(moveTo(mock, targetIndex));
  }

  async function handleSubmitDialog() {
    await submitMock(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="glass-bar sticky top-0 z-30 border-b">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-2.5 px-4 py-2.5 md:px-6">
          <Link href="/mocks" className="button button-ghost button-sm" aria-label="Leave the CBT session and return to Mock Lab">
            <ArrowLeft size={13} /> Exit
          </Link>
          <div className="min-w-0">
            <p className="truncate font-serif text-[17px] leading-tight">{mock.title}</p>
            <p className="text-[10px] text-muted">
              {mock.mode === "FULL" ? "Full CBT" : mock.mode === "SECTIONAL" ? "Sectional CBT" : "Speed sprint"} · {mock.slotType} window ({mock.slotType === "DA1" ? "09:30–12:30" : "14:30–17:30"} IST) · {total} questions
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {mouseOnly && (
              <span className="badge badge-systems hidden sm:inline-flex" title="Mouse-only exam realism is enabled in Settings">
                <ShieldAlert size={10} /> Mouse-only
              </span>
            )}
            <span
              role="timer"
              aria-label="Time remaining"
              className={`num flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-sm font-semibold ${remainingSec <= 300 ? "border-[color:var(--danger)] bg-[var(--danger-soft)] text-[color:var(--danger)]" : "bg-surface"}`}
            >
              <Clock size={13} /> {formatDuration(remainingSec)}
            </span>
            <button
              className={`button button-sm ${calculatorOpen ? "button-secondary" : "button-outline"}`}
              onClick={() => setCalculatorOpen(!calculatorOpen)}
              aria-pressed={calculatorOpen}
            >
              <Calculator size={13} /> <span className="hidden sm:inline">Calculator</span>
            </button>
            <button className="button button-primary button-sm" onClick={() => setSubmitOpen(true)}>
              <CheckCircle2 size={13} /> Submit
            </button>
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-2 border-t px-4 py-2 md:px-6">
          <div className="seg" role="tablist" aria-label="Exam sections">
            <button
              role="tab"
              aria-selected={activeSection === "GA"}
              data-active={activeSection === "GA"}
              className="seg-item"
              disabled={!gaEntries.length}
              onClick={() => chooseSection("GA")}
            >
              General Aptitude <span className="num text-[10px] opacity-70">{gaEntries.length}</span>
            </button>
            <button
              role="tab"
              aria-selected={activeSection === "CORE"}
              data-active={activeSection === "CORE"}
              className="seg-item"
              disabled={!coreEntries.length}
              onClick={() => chooseSection("CORE")}
            >
              Data Science &amp; AI <span className="num text-[10px] opacity-70">{coreEntries.length}</span>
            </button>
          </div>
          <span className="hidden text-[10.5px] text-muted sm:block">Strict CBT mode · countdown cannot be paused · no hints</span>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1400px] flex-1 gap-4 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_312px]">
        <main className="min-w-0">
          <article className="panel p-5 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="badge badge-accent">Question {index + 1} of {total}</span>
                <span className={`badge ${current.sectionId === "general-aptitude" ? "badge-aptitude" : "badge-math"}`}>{SECTION_TITLE[current.sectionId]}</span>
                {isMarkedState(currentState) && <span className="badge badge-systems"><Flag size={10} /> Marked for review</span>}
              </div>
              <QuestionMeta question={current} />
            </div>

            <div className="mt-4"><QuestionStem question={current} /></div>

            {current.type === "NAT" ? (
              <NatAnswer
                question={current}
                value={response.kind === "NAT" ? response.value : ""}
                readOnly={mouseOnly}
                onChange={(value) => handleResponseChange({ kind: "NAT", value })}
              />
            ) : (
              <QuestionInput question={current} response={response} onChange={handleResponseChange} />
            )}

            {current.type === "MSQ" && (
              <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
                <AlertTriangle size={12} className="mt-0.5 shrink-0 text-[color:var(--amber)]" />
                MSQ: select every correct option and no incorrect option. Exact subset only — no partial credit, no negative marking.
              </p>
            )}
            {current.type === "MCQ" && (
              <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
                MCQ: +{current.marks} mark{current.marks === 1 ? "" : "s"} if correct · −{current.marks === 1 ? "⅓" : "⅔"} mark ({current.marks === 1 ? "−0.33" : "−0.67"}) if wrong · 0 if left blank.
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <div className="flex flex-wrap gap-1.5">
                <button className="button button-outline button-sm" onClick={() => goTo(index - 1)} disabled={index === 0}>
                  <ChevronLeft size={13} /> Previous
                </button>
                <button className="button button-ghost button-sm" onClick={handleClearResponse} disabled={!hasResponse(current, response)}>
                  <RotateCcw size={12} /> Clear response
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button className="button button-outline button-sm" onClick={handleMarkAndNext}>
                  <Flag size={12} /> Mark for review &amp; next
                </button>
                <button className="button button-primary button-sm" onClick={handleSaveAndNext}>
                  Save &amp; next <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </article>

          <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
            Answers autosave in this browser. Unanswered questions score zero; only wrong MCQs attract a negative penalty. When the countdown reaches 00:00 the paper submits automatically.
          </p>
        </main>

        <aside className="lg:sticky lg:top-[124px] lg:h-fit">
          <section className="panel p-4" aria-label="Question palette">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">Question palette</p>
              <span className="num text-[10px] text-muted">{filteredEntries.length} in {activeSection === "GA" ? "GA" : "Core"}</span>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {paletteEntries.map((entry) => {
                const state = mock.paletteStates[entry.id] ?? "NOT_VISITED";
                const isCurrent = entry.index === index;
                const marked = isMarkedState(state);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => goTo(entry.index)}
                    aria-label={`Question ${entry.index + 1}: ${PALETTE_META[state].label}${isCurrent ? " (current)" : ""}`}
                    aria-current={isCurrent ? "true" : undefined}
                    title={PALETTE_META[state].label}
                    className={`num relative flex h-9 items-center justify-center rounded-lg border font-mono text-[11px] font-semibold transition-colors ${PALETTE_META[state].button} ${isCurrent ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]" : ""}`}
                  >
                    {entry.index + 1}
                    {marked && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
                    {state === "ANSWERED_AND_MARKED_FOR_REVIEW" && (
                      <CheckCircle2 size={9} className="absolute bottom-0.5 right-0.5 text-[color:var(--sage)]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 border-t pt-3">
              <p className="eyebrow">Palette legend</p>
              <ul className="mt-2 space-y-1.5">
                {PALETTE_ORDER.map((state) => (
                  <li key={state} className="flex items-center gap-2 text-[10.5px] text-muted">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${PALETTE_META[state].swatch}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">{PALETTE_META[state].label}</span>
                    <span className="num font-mono font-semibold text-ink">{counts[state]}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-3 text-center">
              <div className="rounded-lg bg-[var(--sage-soft)] px-2 py-2">
                <span className="num block font-serif text-xl leading-none text-[color:var(--sage)]">{answeredTotal}</span>
                <span className="mt-1 block text-[9px] uppercase tracking-wider text-muted">Answered</span>
              </div>
              <div className="rounded-lg bg-[var(--danger-soft)] px-2 py-2">
                <span className="num block font-serif text-xl leading-none text-[color:var(--danger)]">{unansweredTotal}</span>
                <span className="mt-1 block text-[9px] uppercase tracking-wider text-muted">Unanswered</span>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 text-[10.5px] text-muted">
              <Clock size={11} />
              <span className="num">{formatDuration(remainingSec)} remaining</span>
              <span className="ml-auto">{Math.round(((index + 1) / total) * 100)}% through paper</span>
            </div>
          </section>
        </aside>
      </div>

      <ScientificCalculator />

      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent title="Submit this mock?" description="Once submitted, answers lock and the forensic analyzer opens. This cannot be undone.">
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Answered", answeredTotal, "text-[color:var(--sage)]"],
              ["Not answered", counts.NOT_ANSWERED, "text-[color:var(--danger)]"],
              ["Not visited", counts.NOT_VISITED, "text-muted"],
              ["Marked", counts.MARKED_FOR_REVIEW + counts.ANSWERED_AND_MARKED_FOR_REVIEW, "text-[color:var(--systems)]"],
            ].map(([label, value, tone]) => (
              <div key={label as string} className="sunken px-3 py-2.5 text-center">
                <span className={`num block font-serif text-2xl leading-none ${tone as string}`}>{value as number}</span>
                <span className="mt-1 block text-[9px] uppercase tracking-wider text-muted">{label as string}</span>
              </div>
            ))}
          </div>
          {unansweredTotal > 0 && (
            <p className="callout callout-amber mt-3 text-[11.5px] leading-relaxed">
              {unansweredTotal} question{unansweredTotal === 1 ? " is" : "s are"} unanswered. Blank questions score 0 with no negative marking — you can go back and attempt them before submitting.
            </p>
          )}
          {counts.ANSWERED_AND_MARKED_FOR_REVIEW + counts.MARKED_FOR_REVIEW > 0 && (
            <p className="mt-2 text-[11px] text-muted">
              {counts.MARKED_FOR_REVIEW + counts.ANSWERED_AND_MARKED_FOR_REVIEW} question{counts.MARKED_FOR_REVIEW + counts.ANSWERED_AND_MARKED_FOR_REVIEW === 1 ? " is" : "s are"} still marked for review. Marked answers are still evaluated on submission.
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            {unansweredTotal > 0 ? (
              <button className="button button-ghost button-sm" onClick={() => setSubmitOpen(false)}>
                <ChevronLeft size={12} /> Return to paper
              </button>
            ) : <span />}
            <button className="button button-primary" onClick={() => void handleSubmitDialog()}>
              <CheckCircle2 size={14} /> Confirm submit
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
