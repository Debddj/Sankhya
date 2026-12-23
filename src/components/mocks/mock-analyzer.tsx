"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Clock, Flame, LoaderCircle, ShieldAlert, Sparkles,
  Target, XCircle,
} from "lucide-react";
import type { MockSession, Question, QuestionType, UserResponse } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { analyzeMock, quadrantSummary, type MockAnalysis } from "@/lib/mocks";
import { answerText } from "@/lib/practice";
import { remediateMock } from "@/lib/study-actions";
import { QUESTION_TYPE_LABEL, SECTION_COLOR, SECTION_TITLE } from "@/lib/presentation";
import { formatDuration } from "@/lib/utils";
import { MathText } from "@/components/ui/math-text";
import { ProgressBar } from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";

const MODE_LABEL: Record<MockSession["mode"], string> = {
  FULL: "Full-length CBT",
  SECTIONAL: "Sectional CBT",
  SPRINT: "10-question speed sprint",
};

const SLOT_LABEL = { DA1: "DA1 · 09:30–12:30 IST", DA2: "DA2 · 14:30–17:30 IST" } as const;

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function describeResponse(question: Question, response?: UserResponse) {
  if (!response) return "Not answered";
  if (response.kind === "MCQ") {
    if (!response.optionId) return "Not answered";
    const option = question.options.find((entry) => entry.id === response.optionId);
    return option ? `${response.optionId.toUpperCase()}. ${option.textLatex}` : response.optionId.toUpperCase();
  }
  if (response.kind === "MSQ") {
    if (!response.optionIds.length) return "Not answered";
    return [...response.optionIds].sort().map((id) => id.toUpperCase()).join(", ");
  }
  return response.value.trim() || "Not answered";
}

interface ScatterPoint {
  id: string;
  order: number;
  time: number;
  marks: number;
  color: string;
  label: string;
  quadrant: string;
  tooltip: string;
  x: number;
  y: number;
}

function buildScatter(mock: MockSession, analysis: MockAnalysis, thresholdSec: number) {
  const width = 640;
  const height = 252;
  const margin = { left: 48, right: 18, top: 20, bottom: 38 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const attempted = analysis.results
    .map((result, order) => ({ result, order }))
    .filter(({ result }) => result.status !== "UNATTEMPTED");
  if (!attempted.length) return null;

  const times = attempted.map(({ result }) => Math.max(0, mock.questionTimesSec[result.question.id] ?? 0));
  const marks = attempted.map(({ result }) => result.marksAwarded);
  const xMax = Math.max(30, Math.ceil((Math.max(thresholdSec * 1.8, ...times) || 30) / 10) * 10);
  const rawMin = Math.min(0, ...marks);
  const yMin = rawMin < 0 ? rawMin - 0.5 : 0;
  const yMax = Math.max(2, ...marks) + 0.5;

  const xScale = (time: number) => margin.left + (Math.min(xMax, Math.max(0, time)) / xMax) * innerWidth;
  const yScale = (value: number) => margin.top + ((yMax - value) / (yMax - yMin)) * innerHeight;

  const points: ScatterPoint[] = attempted.map(({ result, order }) => {
    const time = Math.max(0, mock.questionTimesSec[result.question.id] ?? 0);
    const value = result.marksAwarded;
    const fast = time <= thresholdSec;
    const quadrant = result.isCorrect
      ? fast ? "Fast & correct" : "Slow & correct"
      : fast ? "Fast & wrong" : "Slow & wrong";
    const color = result.isCorrect
      ? fast ? "var(--sage)" : "var(--math)"
      : fast ? "var(--amber)" : "var(--danger)";
    return {
      id: result.question.id,
      order,
      time,
      marks: value,
      color,
      label: `${SECTION_TITLE[result.question.sectionId]} · ${result.question.type} · ${result.question.marks}m`,
      quadrant,
      tooltip: `Q${order + 1} · ${quadrant} · ${Math.round(time)}s · ${value > 0 ? "+" : ""}${value.toFixed(2)} marks`,
      x: xScale(time),
      y: yScale(value),
    };
  });

  const xTicks = [0, xMax / 2, xMax];
  const yTicks: number[] = [];
  for (let tick = Math.floor(yMin); tick <= Math.ceil(yMax); tick++) yTicks.push(tick);

  return { width, height, margin, innerWidth, innerHeight, points, xTicks, yTicks, xMax, yMin, yMax, xScale, yScale };
}

function ScatterPlot({ mock, analysis, quadrants }: { mock: MockSession; analysis: MockAnalysis; quadrants: ReturnType<typeof quadrantSummary> }) {
  const scatter = useMemo(() => buildScatter(mock, analysis, quadrants.thresholdSec), [mock, analysis, quadrants.thresholdSec]);
  if (!scatter) {
    return (
      <div className="sunken grid min-h-[180px] place-items-center px-4 py-8 text-center text-[11.5px] text-muted">
        No attempted questions to plot. Unattempted items are excluded from the time × outcome scatter.
      </div>
    );
  }
  const { width, height, margin, points, xTicks, yTicks, xScale, yScale, yMin, yMax, xMax } = scatter;
  const thresholdX = xScale(quadrants.thresholdSec);
  const zeroY = yScale(0);
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`Time versus outcome scatter for ${points.length} attempted questions. Pace threshold ${quadrants.thresholdSec} seconds per question.`}>
        <title>Time × outcome quadrant scatter</title>
        <desc>{`${quadrants.fastCorrect} fast and correct, ${quadrants.slowCorrect} slow and correct, ${quadrants.fastWrong} fast and wrong, ${quadrants.slowWrong} slow and wrong. Vertical line marks the ${quadrants.thresholdSec} second pace threshold.`}</desc>

        {xTicks.map((tick) => (
          <g key={`x-${tick}`}>
            <line x1={xScale(tick)} x2={xScale(tick)} y1={margin.top} y2={height - margin.bottom} stroke="var(--line)" strokeWidth="1" />
            <text x={xScale(tick)} y={height - margin.bottom + 15} textAnchor="middle" fontSize="9.5" fill="var(--muted)" fontFamily="var(--font-jetbrains), monospace">{Math.round(tick)}s</text>
          </g>
        ))}
        {yTicks.filter((tick) => tick >= yMin && tick <= yMax).map((tick) => (
          <g key={`y-${tick}`}>
            <line x1={margin.left} x2={width - margin.right} y1={yScale(tick)} y2={yScale(tick)} stroke={tick === 0 ? "var(--line-strong)" : "var(--line)"} strokeWidth="1" strokeDasharray={tick === 0 ? "3 3" : undefined} />
            <text x={margin.left - 8} y={yScale(tick) + 3} textAnchor="end" fontSize="9.5" fill="var(--muted)" fontFamily="var(--font-jetbrains), monospace">{tick > 0 ? `+${tick}` : tick}</text>
          </g>
        ))}

        <line x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} stroke="var(--line-strong)" strokeWidth="1" />
        <line x1={margin.left} x2={width - margin.right} y1={height - margin.bottom} y2={height - margin.bottom} stroke="var(--line-strong)" strokeWidth="1" />

        <line x1={thresholdX} x2={thresholdX} y1={margin.top} y2={height - margin.bottom} stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="5 4" />
        <text x={Math.min(thresholdX + 5, width - margin.right - 86)} y={margin.top + 9} fontSize="9" fill="var(--accent)" fontFamily="var(--font-jetbrains), monospace">pace {quadrants.thresholdSec}s</text>
        {yMin < 0 && <text x={width - margin.right} y={zeroY - 4} textAnchor="end" fontSize="8.5" fill="var(--faint)">0 marks</text>}
        <text x={width - margin.right} y={height - 4} textAnchor="end" fontSize="9" fill="var(--muted)">Time spent on question (s) → max {Math.round(xMax)}s</text>
        <text x={margin.left - 34} y={margin.top - 9} fontSize="9" fill="var(--muted)">Marks</text>

        {points.map((point) => (
          <g key={point.id}>
            <circle cx={point.x} cy={point.y} r={6} fill={point.color} fillOpacity={0.88} stroke="var(--surface)" strokeWidth="1.6">
              <title>{point.tooltip}</title>
            </circle>
            <text x={point.x} y={point.y - 9} textAnchor="middle" fontSize="8" fill="var(--muted)" fontFamily="var(--font-jetbrains), monospace">{point.order + 1}</text>
          </g>
        ))}
      </svg>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[10.5px] text-muted">
        {[
          ["var(--sage)", "Fast & correct", quadrants.fastCorrect],
          ["var(--math)", "Slow & correct", quadrants.slowCorrect],
          ["var(--amber)", "Fast & wrong", quadrants.fastWrong],
          ["var(--danger)", "Slow & wrong", quadrants.slowWrong],
        ].map(([color, label, count]) => (
          <span key={label as string} className="inline-flex items-center gap-1.5">
            <span className="dot" style={{ background: color as string }} />
            {label as string} <span className="num font-mono font-semibold text-ink">{count as number}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <Clock size={11} /> {quadrants.unattempted} unattempted
        </span>
      </div>
    </div>
  );
}

export function MockAnalyzer({ mock, questions }: { mock: MockSession; questions: Question[] }) {
  const analysis = useMemo(() => analyzeMock(mock, questions), [mock, questions]);
  const quadrants = useMemo(() => quadrantSummary(mock, analysis), [mock, analysis]);
  const [busy, setBusy] = useState(false);
  const [remediated, setRemediated] = useState<number | null>(null);

  const usedSec = mock.submittedAt
    ? Math.max(0, Math.round((new Date(mock.submittedAt).getTime() - new Date(mock.startedAt).getTime()) / 1000))
    : 0;
  const pct = analysis.maximumScore ? Math.round((Math.max(0, analysis.rawScore) / analysis.maximumScore) * 1000) / 10 : 0;
  const questionsById = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);
  const questionNumber = (questionId: string) => mock.questionIds.indexOf(questionId) + 1;
  const misses = analysis.results.filter((result) => result.status !== "CORRECT");
  const unanswered = analysis.results.length - analysis.attempted;
  const sectionRows = SYLLABUS_SECTIONS
    .map((section) => ({ section, data: analysis.sectionBreakdown[section.id] }))
    .filter((row): row is { section: (typeof SYLLABUS_SECTIONS)[number]; data: { score: number; maximum: number } } => !!row.data && row.data.maximum > 0);
  const typeKeys: QuestionType[] = ["MCQ", "MSQ", "NAT"];

  async function handleRemediate() {
    if (busy) return;
    setBusy(true);
    try {
      const created = await remediateMock(mock, questions);
      setRemediated(created);
      toast(created > 0
        ? `${created} attempted answer${created === 1 ? "" : "s"} synced to mastery and the Error Vault.`
        : "Every attempt from this mock is already synced.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not build the remediation sprint.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-5 md:px-7 md:py-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/mocks" className="button button-ghost button-sm"><ArrowLeft size={13} /> Mock Lab</Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="badge badge-sage"><CheckCircle2 size={10} /> Submitted</span>
          {mock.submittedAt && <span className="badge"><Clock size={10} /> {formatWhen(mock.submittedAt)}</span>}
        </div>
      </div>

      <header className="page-head !mb-0">
        <div>
          <p className="eyebrow">Post-mock forensic analyzer</p>
          <h1 className="page-title mt-1">{mock.title}</h1>
          <p className="mt-2 max-w-[70ch] text-[13px] leading-relaxed text-muted">
            Score, negative-marking drag, attempt efficiency by question type, time × outcome quadrants, a section heatmap and a remediation queue built from every miss. Every attempted answer feeds mastery; misses are tagged in the Error Vault on submit.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="badge badge-accent"><Target size={11} /> {MODE_LABEL[mock.mode]}</span>
          <span className="badge">{SLOT_LABEL[mock.slotType]}</span>
          <span className="badge">{mock.questionIds.length} questions · {analysis.maximumScore} marks</span>
          <span className="badge"><Clock size={10} /> {formatDuration(usedSec)} used of {formatDuration(mock.durationSec)}</span>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Headline scorecard">
        <div className="stat-card">
          <p className="stat-label">Raw score</p>
          <p className="stat-value mt-2">{analysis.rawScore}<span className="text-base text-muted"> / {analysis.maximumScore}</span></p>
          <p className="mt-1 text-[11px] text-muted">{pct}% of mock marks · {analysis.correct} of {analysis.results.length} correct</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Accuracy</p>
          <p className="stat-value mt-2">{analysis.accuracy}%</p>
          <p className="mt-1 text-[11px] text-muted">{analysis.correct} correct of {analysis.attempted} attempted</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Negative-marking drag</p>
          <p className="stat-value mt-2 text-[color:var(--danger)]">−{analysis.negativeDrag.toFixed(2)}</p>
          <p className="mt-1 text-[11px] text-muted">Marks lost solely to wrong MCQ penalties</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Attempt rate</p>
          <p className="stat-value mt-2">{analysis.results.length ? Math.round((analysis.attempted / analysis.results.length) * 100) : 0}%</p>
          <p className="mt-1 text-[11px] text-muted">{analysis.attempted} attempted · {unanswered} left blank</p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1fr_1.1fr]" aria-label="Question type and remediation">
        <div className="panel p-5">
          <p className="eyebrow">Attempt &amp; accuracy by question type</p>
          <div className="mt-3 space-y-3">
            {typeKeys.map((type) => {
              const bucket = analysis.byType[type];
              const attemptRate = bucket.total ? Math.round((bucket.attempted / bucket.total) * 100) : 0;
              const accuracy = bucket.attempted ? Math.round((bucket.correct / bucket.attempted) * 100) : 0;
              return (
                <div key={type} className="sunken px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold">{QUESTION_TYPE_LABEL[type]}</span>
                    <span className="num font-mono text-[10.5px] text-muted">{bucket.attempted}/{bucket.total} attempted · {bucket.correct} correct</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <ProgressBar value={attemptRate} tone={type === "MCQ" ? "math" : type === "MSQ" ? "accent" : "sage"} label={`${QUESTION_TYPE_LABEL[type]} attempt rate`} />
                    <span className="num w-[108px] shrink-0 text-right font-mono text-[10px] text-muted">{attemptRate}% attempt · {accuracy}% acc</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 rounded-xl border bg-canvas p-3.5">
            <p className="flex items-center gap-2 text-[12px] font-semibold"><Flame size={13} className="text-[color:var(--amber)]" /> Remediation sync</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {misses.length
                ? `${misses.length} miss${misses.length === 1 ? "" : "es"} (${analysis.results.filter((result) => result.status === "INCORRECT").length} wrong, ${unanswered} blank). New submissions sync automatically; use this button to sync older mocks. Unattempted questions are never counted.`
                : "No misses on this mock. Every attempted question was correct."}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className="button button-primary button-sm" disabled={busy || remediated !== null} onClick={() => void handleRemediate()}>
                {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {remediated !== null ? `Synced${remediated ? ` · ${remediated} added` : ""}` : "Sync answers to mastery & Error Vault"}
              </button>
              <Link href="/review?tab=errors" className="button button-outline button-sm"><AlertTriangle size={12} /> Error Vault</Link>
              <Link href="/review?tab=deck" className="button button-ghost button-sm">FSRS deck</Link>
            </div>
          </div>
        </div>

        <div className="panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow">Time × outcome quadrants</p>
            <span className="badge badge-accent">Threshold {quadrants.thresholdSec}s / question</span>
          </div>
          <div className="mt-4">
            <ScatterPlot mock={mock} analysis={analysis} quadrants={quadrants} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Sweet spot", "Fast & correct", quadrants.fastCorrect, "text-[color:var(--sage)]"],
              ["Speed gap", "Slow & correct", quadrants.slowCorrect, "text-[color:var(--math)]"],
              ["Silly / trap zone", "Fast & wrong", quadrants.fastWrong, "text-[color:var(--amber)]"],
              ["Time sink", "Slow & wrong", quadrants.slowWrong, "text-[color:var(--danger)]"],
            ].map(([tag, label, value, tone]) => (
              <div key={tag as string} className="rounded-lg border bg-canvas px-3 py-2.5 text-center">
                <span className={`num block font-serif text-2xl leading-none ${tone as string}`}>{value as number}</span>
                <span className="mt-1 block text-[10px] font-semibold">{label as string}</span>
                <span className="block text-[9px] uppercase tracking-wider text-muted">{tag as string}</span>
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[10.5px] leading-relaxed text-muted">
            Fast &amp; wrong signals careless speed or trap susceptibility; slow &amp; wrong points to concept gaps; slow &amp; right is accurate but expensive — drill tempo on those topics.
          </p>
        </div>
      </section>

      <section className="panel p-5" aria-label="Section-wise score heatmap">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Section-wise score heatmap</p>
            <h2 className="section-title mt-0.5">Where the marks came from</h2>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] text-muted">
            <span className="badge badge-sage">≥ 70%</span>
            <span className="badge badge-amber">40–69%</span>
            <span className="badge badge-danger">&lt; 40%</span>
          </div>
        </div>
        {sectionRows.length === 0 ? (
          <p className="mt-3 text-[11.5px] text-muted">No section data recorded for this mock.</p>
        ) : (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {sectionRows.map(({ section, data }) => {
              const rawPct = data.maximum ? (Math.max(0, data.score) / data.maximum) * 100 : 0;
              const tone = rawPct >= 70 ? "sage" : rawPct >= 40 ? "amber" : "danger";
              const background = tone === "sage" ? "var(--sage-soft)" : tone === "amber" ? "var(--amber-soft)" : "var(--danger-soft)";
              const color = tone === "sage" ? "var(--sage)" : tone === "amber" ? "var(--amber)" : "var(--danger)";
              return (
                <div key={section.id} className="rounded-xl border p-3.5" style={{ background, borderColor: "var(--line)" }}>
                  <div className="flex items-center gap-2">
                    <span className="dot" style={{ background: SECTION_COLOR[section.accent] }} />
                    <span className="truncate text-[11px] font-semibold">{section.shortTitle}</span>
                    <span className="num ml-auto font-mono text-[10px] text-muted">{Math.round(rawPct)}%</span>
                  </div>
                  <p className="num mt-2 font-serif text-2xl leading-none" style={{ color }}>{data.score.toFixed(2)}<span className="text-sm text-muted"> / {data.maximum}</span></p>
                  <div className="mt-2.5"><ProgressBar value={rawPct} tone={tone} label={`${section.shortTitle} score`} /></div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-start gap-2.5 rounded-xl border border-l-[3px] border-[color:var(--line)] border-l-[color:var(--amber)] bg-[var(--amber-soft)] px-4 py-3 text-[11.5px] leading-relaxed">
        <ShieldAlert size={15} className="mt-0.5 shrink-0 text-[color:var(--amber)]" />
        <p><span className="font-semibold">Honest calibration:</span> this mock was assembled from curated GATE-calibrated practice items unless explicitly marked as verified PYQs. Use the score, pace quadrants and section heatmap to direct your next study block — not as a predicted GATE rank.</p>
      </section>

      <section aria-labelledby="review-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Question-by-question forensics</p>
            <h2 id="review-heading" className="section-title mt-0.5">{analysis.results.length} questions reviewed</h2>
          </div>
          <span className="text-[11px] text-muted">Your answer · correct answer · explanation · time · marks</span>
        </div>
        <ol className="space-y-2.5">
          {analysis.results.map((result, order) => {
            const question = result.question;
            const timeSec = Math.round(mock.questionTimesSec[question.id] ?? 0);
            const statusBadge = result.status === "CORRECT"
              ? <span className="badge badge-sage"><CheckCircle2 size={10} /> Correct · +{result.marksAwarded}</span>
              : result.status === "UNATTEMPTED"
                ? <span className="badge"><Clock size={10} /> Unattempted · 0</span>
                : <span className="badge badge-danger"><XCircle size={10} /> Wrong · {result.marksAwarded.toFixed(2)}{result.negativeDrag > 0 ? ` · drag −${result.negativeDrag.toFixed(2)}` : ""}</span>;
            return (
              <li key={question.id} className="panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="badge badge-accent">Q{order + 1}</span>
                    <span className="badge badge-math">{question.type} · {question.marks}m</span>
                    <span className="badge">{SECTION_TITLE[question.sectionId]}</span>
                    {questionNumber(question.id) !== order + 1 && <span className="badge">Paper Q{questionNumber(question.id)}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {statusBadge}
                    <span className="badge"><Clock size={10} /> {timeSec}s</span>
                  </div>
                </div>
                <div className="mt-3"><MathText className="text-[13px] leading-relaxed">{question.stemLatex}</MathText></div>
                {question.codeBlock && (
                  <pre className="code-block mt-2.5"><code>{question.codeBlock.code}</code></pre>
                )}
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className={`rounded-lg border px-3 py-2 text-[11.5px] leading-relaxed ${result.isCorrect ? "bg-[var(--sage-soft)]" : "bg-canvas"}`}>
                    <span className="eyebrow block">Your answer</span>
                    <div className="mt-1"><MathText className="text-[11.5px]">{describeResponse(question, result.response)}</MathText></div>
                  </div>
                  <div className="rounded-lg border bg-canvas px-3 py-2 text-[11.5px] leading-relaxed">
                    <span className="eyebrow block">Correct answer</span>
                    <div className="mt-1"><MathText className="text-[11.5px]">{answerText(question)}</MathText></div>
                    {question.natTolerance && (
                      <p className="mt-1 text-[10px] text-muted">Accepted window: [{question.natTolerance[0]}, {question.natTolerance[1]}]</p>
                    )}
                  </div>
                </div>
                <div className="mt-2.5 rounded-lg border bg-canvas px-3 py-2 text-[11.5px] leading-relaxed">
                  <span className="eyebrow block">Worked explanation</span>
                  <div className="mt-1"><MathText className="text-[11.5px] text-muted">{question.explanationLatex}</MathText></div>
                </div>
                {question.distractorNotes.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[10.5px] leading-relaxed text-muted">
                    {question.distractorNotes.map((note) => <li key={note}>· {note}</li>)}
                  </ul>
                )}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-muted">
                    {questionsById.has(question.id) ? `Verification: ${question.verificationStatus.replace(/_/g, " ").toLowerCase()}` : "Curated practice item"}
                  </span>
                  {result.status !== "CORRECT" && (
                    <Link href={`/practice?start=${encodeURIComponent(question.id)}`} className="button button-ghost button-sm">
                      Drill this question <Sparkles size={11} />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
