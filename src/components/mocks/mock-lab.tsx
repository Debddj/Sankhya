"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight, BarChart3, CheckCircle2, Clock, FileText, Flame, Gauge,
  Layers, LoaderCircle, Play, ShieldAlert, Sparkles, Target, TimerReset, Trash2, XCircle, Zap,
} from "lucide-react";
import { db } from "@/db/database";
import type { MockSession, Question } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { useAppData } from "@/hooks/use-app-data";
import { useNow } from "@/hooks/use-now";
import { EXAM_PATTERN } from "@/lib/exam";
import {
  analyzeMock, buildFullMock, buildSectionalMock, createMock, FULL_MOCK_PATTERN,
  quadrantSummary, type MockAnalysis,
} from "@/lib/mocks";
import { remediateMock } from "@/lib/study-actions";
import { fullMockBlueprint, sectionalMockBlueprint, sprintMockBlueprint } from "@/lib/mocks";
import { SECTION_COLOR, SECTION_TITLE } from "@/lib/presentation";
import { formatDateLabel, formatDuration, formatMinutes } from "@/lib/utils";
import { MathText } from "@/components/ui/math-text";
import { ProgressBar } from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";

const MODE_META: Record<MockSession["mode"], { label: string; tone: string; icon: typeof TimerReset }> = {
  FULL: { label: "Full CBT", tone: "badge-accent", icon: TimerReset },
  SECTIONAL: { label: "Sectional", tone: "badge-math", icon: Layers },
  SPRINT: { label: "Sprint", tone: "badge-amber", icon: Zap },
};

function formatWhen(iso: string) {
  return `${formatDateLabel(iso.slice(0, 10), { day: "numeric", month: "short", year: "numeric" })} · ${new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
}

function answeredCount(mock: MockSession) {
  return Object.values(mock.paletteStates).filter((state) => state === "ANSWERED" || state === "ANSWERED_AND_MARKED_FOR_REVIEW").length;
}

function MockResultCard({ mock, questions, onDelete }: { mock: MockSession; questions: Question[]; onDelete: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const analysis = useMemo(() => analyzeMock(mock, questions), [mock, questions]);
  const quadrants = useMemo(() => quadrantSummary(mock, analysis), [mock, analysis]);
  const meta = MODE_META[mock.mode];
  const usedSec = mock.submittedAt ? Math.max(0, (new Date(mock.submittedAt).getTime() - new Date(mock.startedAt).getTime()) / 1000) : 0;
  const pct = analysis.maximumScore ? Math.round((Math.max(0, analysis.rawScore) / analysis.maximumScore) * 1000) / 10 : 0;
  const targets = analysis.results.filter((result) => result.status !== "CORRECT");
  const sectionRows = SYLLABUS_SECTIONS
    .map((section) => ({ section, data: analysis.sectionBreakdown[section.id] }))
    .filter((row): row is { section: (typeof SYLLABUS_SECTIONS)[number]; data: { score: number; maximum: number } } => !!row.data && row.data.maximum > 0);

  async function handleRemediate() {
    if (busy) return;
    setBusy(true);
    try {
      const created = await remediateMock(mock, questions);
      toast(created > 0
        ? `${created} attempted answer${created === 1 ? "" : "s"} synced to mastery and the Error Vault.`
        : "Every attempt from this mock is already synced.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not create remediation entries.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="panel overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`badge ${meta.tone}`}><meta.icon size={11} /> {meta.label}</span>
            <span className="badge">{mock.slotType} window</span>
            <span className="badge badge-sage"><CheckCircle2 size={10} /> Submitted</span>
          </div>
          <h3 className="mt-2 font-serif text-xl leading-tight">{mock.title}</h3>
          <p className="mt-0.5 text-[10.5px] text-muted">{formatWhen(mock.submittedAt ?? mock.startedAt)} · {mock.questionIds.length} questions · {formatDuration(usedSec)} of {formatMinutes(mock.durationSec / 60)} used</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <p className="num font-serif text-3xl leading-none">{analysis.rawScore}<span className="text-base text-muted">/{analysis.maximumScore}</span></p>
            <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted">{pct}% of mock marks</p>
          </div>
        </div>
      </div>

      <div className="grid gap-2.5 px-5 py-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="sunken px-3 py-2.5">
          <span className="eyebrow">Accuracy</span>
          <p className="num mt-1 font-serif text-2xl leading-none">{analysis.accuracy}%</p>
          <p className="mt-1 text-[10px] text-muted">{analysis.correct} correct of {analysis.attempted} attempted</p>
        </div>
        <div className="sunken px-3 py-2.5">
          <span className="eyebrow">Negative drag</span>
          <p className="num mt-1 font-serif text-2xl leading-none text-[color:var(--danger)]">−{analysis.negativeDrag.toFixed(2)}</p>
          <p className="mt-1 text-[10px] text-muted">Marks lost to wrong MCQs</p>
        </div>
        <div className="sunken px-3 py-2.5">
          <span className="eyebrow">Attempted</span>
          <p className="num mt-1 font-serif text-2xl leading-none">{analysis.attempted}<span className="text-sm text-muted">/{analysis.results.length}</span></p>
          <p className="mt-1 text-[10px] text-muted">{analysis.results.length - analysis.attempted} left blank</p>
        </div>
        <div className="sunken px-3 py-2.5">
          <span className="eyebrow">Fast &amp; correct</span>
          <p className="num mt-1 font-serif text-2xl leading-none text-[color:var(--sage)]">{quadrants.fastCorrect}</p>
          <p className="mt-1 text-[10px] text-muted">≤ {quadrants.thresholdSec}s per question pace</p>
        </div>
        <div className="sunken px-3 py-2.5">
          <span className="eyebrow">Marks to recover</span>
          <p className="num mt-1 font-serif text-2xl leading-none text-[color:var(--amber)]">{targets.reduce((sum, result) => sum + result.question.marks, 0)}</p>
          <p className="mt-1 text-[10px] text-muted">{targets.length} question{targets.length === 1 ? "" : "s"} in remediation queue</p>
        </div>
      </div>

      <div className="grid gap-4 border-t px-5 py-4 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="eyebrow">Section scorecard</p>
          <div className="mt-2.5 space-y-2">
            {sectionRows.map(({ section, data }) => (
              <div key={section.id} className="flex items-center gap-2.5">
                <span className="dot" style={{ background: SECTION_COLOR[section.accent] }} />
                <span className="w-[128px] shrink-0 truncate text-[11px]">{section.shortTitle}</span>
                <ProgressBar value={data.maximum ? (Math.max(0, data.score) / data.maximum) * 100 : 0} tone={data.score / data.maximum >= 0.7 ? "sage" : data.score / data.maximum >= 0.4 ? "amber" : "danger"} />
                <span className="num w-[72px] shrink-0 text-right font-mono text-[10.5px] text-muted">{data.score.toFixed(2)} / {data.maximum}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow">Pace quadrants</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Fast & right", quadrants.fastCorrect, "text-[color:var(--sage)]"],
              ["Slow & right", quadrants.slowCorrect, "text-[color:var(--math)]"],
              ["Fast & wrong", quadrants.fastWrong, "text-[color:var(--amber)]"],
              ["Slow & wrong", quadrants.slowWrong, "text-[color:var(--danger)]"],
            ].map(([label, value, tone]) => (
              <div key={label as string} className="rounded-lg border bg-canvas px-2.5 py-2 text-center">
                <span className={`num block font-mono text-base font-semibold ${tone as string}`}>{value as number}</span>
                <span className="mt-0.5 block text-[9px] uppercase tracking-wider text-muted">{label}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            {quadrants.unattempted} unattempted. Fast-wrong means careless speed; slow-wrong points to concept gaps; slow-right is accurate but expensive — drill for tempo.
          </p>
        </div>
      </div>

      {targets.length > 0 && (
        <div className="border-t px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Remediation targets</p>
              <p className="mt-0.5 text-[11px] text-muted">New submissions sync automatically. Use this to sync an older mock&apos;s attempted answers to mastery and the Error Vault.</p>
            </div>
            <button className="button button-primary button-sm" onClick={() => void handleRemediate()} disabled={busy}>
              {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Flame size={13} />} Sync to mastery &amp; Error Vault
            </button>
          </div>
          <ul className="mt-3 space-y-1.5">
            {targets.slice(0, 5).map((target) => (
              <li key={target.question.id} className="flex items-start gap-2 rounded-lg border bg-canvas px-3 py-2">
                {target.status === "UNATTEMPTED" ? <Clock size={13} className="mt-0.5 shrink-0 text-muted" /> : <XCircle size={13} className="mt-0.5 shrink-0 text-[color:var(--danger)]" />}
                <div className="min-w-0 flex-1">
                  <MathText className="line-clamp-1 text-[11.5px]">{target.question.stemLatex}</MathText>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {SECTION_TITLE[target.question.sectionId]} · {target.question.type} · {target.question.marks}m · {target.status === "UNATTEMPTED" ? "unattempted" : `lost ${(target.question.marks - target.marksAwarded).toFixed(2)}m`}
                  </p>
                </div>
                <Link href={`/practice?start=${encodeURIComponent(target.question.id)}&node=${encodeURIComponent(target.question.nodeIds[0] ?? "")}`} className="button button-ghost button-sm shrink-0">Drill <ArrowRight size={11} /></Link>
              </li>
            ))}
            {targets.length > 5 && <li className="pl-5 text-[10.5px] text-muted">+ {targets.length - 5} more in the mask analysis below</li>}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
        <button className="button button-outline button-sm" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
          <BarChart3 size={13} /> {expanded ? "Hide question-by-question review" : "Question-by-question review"}
        </button>
        <div className="flex items-center gap-1.5">
          <Link href={`/mocks/${mock.id}`} className="button button-ghost button-sm">Open result view</Link>
          <button className="button button-ghost button-sm text-[color:var(--danger)]" onClick={() => onDelete(mock.id)} aria-label={`Delete ${mock.title}`}>
            <Trash2 size={13} /> Delete
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t bg-canvas px-5 py-4">
          <QuestionReviewList analysis={analysis} mock={mock} />
        </div>
      )}
    </article>
  );
}

export function QuestionReviewList({ analysis, mock }: { analysis: MockAnalysis; mock: MockSession }) {
  return (
    <ol className="space-y-2">
      {analysis.results.map((result, index) => (
        <li key={result.question.id} className="rounded-xl border bg-surface p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="badge">Q{index + 1}</span>
              <span className="badge badge-math">{result.question.type} · {result.question.marks}m</span>
              <span className="badge">{SECTION_TITLE[result.question.sectionId]}</span>
            </span>
            <span className={`badge ${result.status === "CORRECT" ? "badge-sage" : result.status === "UNATTEMPTED" ? "" : "badge-danger"}`}>
              {result.status === "CORRECT" ? <CheckCircle2 size={10} /> : result.status === "UNATTEMPTED" ? <Clock size={10} /> : <XCircle size={10} />}
              {result.status === "CORRECT" ? `Correct · +${result.marksAwarded}` : result.status === "UNATTEMPTED" ? "Unattempted · 0" : `Wrong · ${result.marksAwarded.toFixed(2)}`}
              {result.negativeDrag > 0 ? ` · drag ${result.negativeDrag.toFixed(2)}` : ""} · {Math.round(mock.questionTimesSec[result.question.id] ?? 0)}s
            </span>
          </div>
          <MathText className="mt-2 text-[12.5px] leading-relaxed">{result.question.stemLatex}</MathText>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1"><FileText size={11} /> Answer: <MathText className="inline">{result.question.type === "NAT" ? String(result.question.correctAnswer) : (Array.isArray(result.question.correctAnswer) ? result.question.correctAnswer : [result.question.correctAnswer]).map((id) => id.toUpperCase()).join(", ")}</MathText></span>
            {result.question.natTolerance && <span>Tolerance [{result.question.natTolerance[0]}, {result.question.natTolerance[1]}]</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function MockLab() {
  const data = useAppData();
  const router = useRouter();
  const { now, ready: clockReady } = useNow(30_000);
  const [sectionId, setSectionId] = useState<string>("probability-statistics");
  const [sectionMinutes, setSectionMinutes] = useState(30);
  const [slotType, setSlotType] = useState<MockSession["slotType"]>("DA1");
  const [starting, setStarting] = useState<string | null>(null);

  const mocks = data?.mocks ?? [];
  const questions = data?.questions ?? [];
  const bankReady = !!data && questions.length > 0;

  let fullMockIssue: string | null = null;
  if (bankReady) {
    try { buildFullMock(questions); } catch (cause) { fullMockIssue = cause instanceof Error ? cause.message : "The curated bank cannot form a full mock yet."; }
  }

  async function launch(kind: "FULL" | "SECTIONAL" | "SPRINT") {
    if (!bankReady || starting) return;
    setStarting(kind);
    try {
      let mock: MockSession;
      if (kind === "FULL") {
        const blueprint = fullMockBlueprint(questions);
        mock = createMock(blueprint.title, blueprint.mode, blueprint.questions, blueprint.durationMinutes, slotType);
      } else if (kind === "SECTIONAL") {
        const section = SYLLABUS_SECTIONS.find((entry) => entry.id === sectionId) ?? SYLLABUS_SECTIONS[0]!;
        buildSectionalMock(questions, section.id);
        const blueprint = sectionalMockBlueprint(questions, section.id, section.shortTitle, sectionMinutes);
        mock = createMock(`${blueprint.title} · ${sectionMinutes} min`, blueprint.mode, blueprint.questions, blueprint.durationMinutes, slotType);
      } else {
        const blueprint = sprintMockBlueprint(questions);
        mock = createMock(blueprint.title, blueprint.mode, blueprint.questions, blueprint.durationMinutes, slotType);
      }
      await db.mocks.put(mock);
      router.push(`/mocks/${mock.id}`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not assemble this mock.");
      setStarting(null);
    }
  }

  async function handleDelete(id: string) {
    await db.mocks.delete(id);
    toast("Mock session deleted from this browser.");
  }

  if (!data) return <div className="space-y-4" aria-busy="true"><div className="shimmer h-36" /><div className="shimmer h-64" /><div className="shimmer h-48" /></div>;

  const inProgress = mocks.filter((mock) => !mock.submittedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const submitted = mocks.filter((mock) => !!mock.submittedAt).sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""));
  const selectedSection = SYLLABUS_SECTIONS.find((section) => section.id === sectionId) ?? SYLLABUS_SECTIONS[0]!;
  const sectionalCount = questions.filter((question) => question.sectionId === selectedSection.id).length;
  const sprintCount = Math.min(10, questions.length);

  return (
    <div className="space-y-7">
      <header className="page-head">
        <div>
          <p className="eyebrow">CBT Mock Lab · exam-mode conditioning</p>
          <h1 className="page-title mt-1">Practice like it&apos;s exam morning.</h1>
          <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-muted">
            Distraction-free CBT mode: no hints, no tutor, no sidebar. A live countdown, question palette, mark-for-review, and a post-mock breakdown of pace, negative drag and section ROI.
          </p>
        </div>
        <span className="badge badge-accent"><TimerReset size={11} /> {slotType} window · {slotType === "DA1" ? "09:30–12:30" : "14:30–17:30"} IST</span>
      </header>

      <section className="panel p-5" aria-label="Exam pattern reference">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Official GATE 2027 DA pattern</p>
            <h2 className="section-title mt-0.5">{EXAM_PATTERN.questions} questions · {EXAM_PATTERN.marks} marks · {EXAM_PATTERN.durationMinutes} minutes</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button className={`chip ${slotType === "DA1" ? "is-active" : ""}`} data-active={slotType === "DA1"} onClick={() => setSlotType("DA1")}>DA1 · 09:30–12:30</button>
            <button className={`chip ${slotType === "DA2" ? "is-active" : ""}`} data-active={slotType === "DA2"} onClick={() => setSlotType("DA2")}>DA2 · 14:30–17:30</button>
          </div>
        </div>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sunken px-3.5 py-3">
            <span className="eyebrow">General Aptitude</span>
            <p className="num mt-1 font-serif text-xl leading-none">{EXAM_PATTERN.generalAptitude.questions} Q · {EXAM_PATTERN.generalAptitude.marks} marks</p>
            <p className="mt-1 text-[10.5px] text-muted">5 × 1-mark + 5 × 2-mark</p>
          </div>
          <div className="sunken px-3.5 py-3">
            <span className="eyebrow">Core Data Science &amp; AI</span>
            <p className="num mt-1 font-serif text-xl leading-none">{EXAM_PATTERN.coreDa.questions} Q · {EXAM_PATTERN.coreDa.marks} marks</p>
            <p className="mt-1 text-[10.5px] text-muted">25 × 1-mark + 30 × 2-mark</p>
          </div>
          <div className="sunken px-3.5 py-3">
            <span className="eyebrow">MCQ · negative marking</span>
            <p className="num mt-1 font-serif text-xl leading-none">−1/3 · −2/3</p>
            <p className="mt-1 text-[10.5px] text-muted">Wrong 1-mark = −0.33 · wrong 2-mark = −0.67</p>
          </div>
          <div className="sunken px-3.5 py-3">
            <span className="eyebrow">MSQ &amp; NAT</span>
            <p className="num mt-1 font-serif text-xl leading-none">No negative</p>
            <p className="mt-1 text-[10.5px] text-muted">MSQ exact subset only · NAT within tolerance window</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="launch-heading">
        <div className="mb-3">
          <p className="eyebrow">Launch a session</p>
          <h2 id="launch-heading" className="section-title mt-0.5">Three ways to sit the test</h2>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <article className="panel flex flex-col gap-4 border-t-[3px] border-t-[var(--accent)] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="badge badge-accent"><TimerReset size={11} /> Full CBT</span>
                <h3 className="mt-2 font-serif text-2xl leading-tight">Full-length mock</h3>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--accent-soft)] text-accent"><Target size={18} /></span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">The complete {FULL_MOCK_PATTERN.questions}-question, {FULL_MOCK_PATTERN.marks}-mark paper in {FULL_MOCK_PATTERN.durationMinutes} minutes: GA 5×1 + 5×2 and Core 25×1 + 30×2 from the curated bank.</p>
            <div className="sunken grid grid-cols-3 gap-2 px-3 py-2.5 text-center">
              <div><span className="num block font-mono text-sm font-semibold">{FULL_MOCK_PATTERN.questions}</span><span className="text-[9px] uppercase tracking-wider text-muted">Questions</span></div>
              <div><span className="num block font-mono text-sm font-semibold">{FULL_MOCK_PATTERN.marks}</span><span className="text-[9px] uppercase tracking-wider text-muted">Marks</span></div>
              <div><span className="num block font-mono text-sm font-semibold">{FULL_MOCK_PATTERN.durationMinutes}m</span><span className="text-[9px] uppercase tracking-wider text-muted">Duration</span></div>
            </div>
            {fullMockIssue && <p className="callout callout-amber text-[11px] leading-relaxed">{fullMockIssue} Try a sectional or sprint mock meanwhile.</p>}
            <button className="button button-primary mt-auto" onClick={() => void launch("FULL")} disabled={!bankReady || !!fullMockIssue || starting !== null}>
              {starting === "FULL" ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />} Start full mock
            </button>
          </article>

          <article className="panel flex flex-col gap-4 border-t-[3px] border-t-[var(--math)] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="badge badge-math"><Layers size={11} /> Sectional</span>
                <h3 className="mt-2 font-serif text-2xl leading-tight">Focused sectional</h3>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--math-soft)] text-[color:var(--math)]"><Gauge size={18} /></span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">One section against the clock. Good for evening conditioning without the fatigue of a 3-hour paper.</p>
            <div className="space-y-2.5">
              <label className="block">
                <span className="field-label">Section</span>
                <select className="select" value={sectionId} onChange={(event) => setSectionId(event.target.value)}>
                  {SYLLABUS_SECTIONS.map((section) => (
                    <option key={section.id} value={section.id}>{typeof section.number === "number" ? `Section ${section.number}` : "GA"} · {section.shortTitle}</option>
                  ))}
                </select>
              </label>
              <div>
                <span className="field-label">Clock</span>
                <div className="flex flex-wrap gap-1.5">
                  {[15, 30, 45].map((minutes) => (
                    <button key={minutes} className={`chip ${sectionMinutes === minutes ? "is-active" : ""}`} data-active={sectionMinutes === minutes} onClick={() => setSectionMinutes(minutes)}>{minutes} min</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 border-t pt-4">
              <span className="text-[10.5px] text-muted">{sectionalCount} curated question{sectionalCount === 1 ? "" : "s"} · {selectedSection.shortTitle}</span>
              <button className="button button-secondary" onClick={() => void launch("SECTIONAL")} disabled={!bankReady || starting !== null}>
                {starting === "SECTIONAL" ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />} Start sectional
              </button>
            </div>
          </article>

          <article className="panel flex flex-col gap-4 border-t-[3px] border-t-[var(--amber)] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="badge badge-amber"><Zap size={11} /> Sprint</span>
                <h3 className="mt-2 font-serif text-2xl leading-tight">10-question speed sprint</h3>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--amber-soft)] text-[color:var(--amber)]"><Flame size={18} /></span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">A 15-minute cross-section sprint: 10 curated questions spanning every section to test switching cost and exam tempo.</p>
            <div className="sunken grid grid-cols-3 gap-2 px-3 py-2.5 text-center">
              <div><span className="num block font-mono text-sm font-semibold">{sprintCount}</span><span className="text-[9px] uppercase tracking-wider text-muted">Questions</span></div>
              <div><span className="num block font-mono text-sm font-semibold">15</span><span className="text-[9px] uppercase tracking-wider text-muted">Minutes</span></div>
              <div><span className="num block font-mono text-sm font-semibold">All 8</span><span className="text-[9px] uppercase tracking-wider text-muted">Sections</span></div>
            </div>
            <button className="button button-outline mt-auto" onClick={() => void launch("SPRINT")} disabled={!bankReady || starting !== null}>
              {starting === "SPRINT" ? <LoaderCircle size={14} className="animate-spin" /> : <Zap size={14} />} Start sprint
            </button>
          </article>
        </div>
      </section>

      {inProgress.length > 0 && (
        <section aria-labelledby="inprogress-heading">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <p className="eyebrow">In progress · timer keeps running</p>
              <h2 id="inprogress-heading" className="section-title mt-0.5">Resume an open CBT session</h2>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {inProgress.map((mock) => {
              const meta = MODE_META[mock.mode];
              const answered = answeredCount(mock);
              const remaining = Math.max(0, mock.durationSec - Math.floor(((clockReady ? now.getTime() : new Date().getTime()) - new Date(mock.startedAt).getTime()) / 1000));
              return (
                <article key={mock.id} className="panel flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`badge ${meta.tone}`}><meta.icon size={11} /> {meta.label}</span>
                        <span className="badge">{mock.slotType}</span>
                        <span className={`badge ${remaining > 0 ? "badge-amber" : "badge-danger"}`}><Clock size={10} /> {remaining > 0 ? `${formatDuration(remaining)} left` : "Time elapsed"}</span>
                      </div>
                      <h3 className="mt-2 font-serif text-lg leading-tight">{mock.title}</h3>
                      <p className="mt-0.5 text-[10.5px] text-muted">Started {formatWhen(mock.startedAt)} · {answered}/{mock.questionIds.length} answered</p>
                    </div>
                  </div>
                  <ProgressBar value={(answered / Math.max(1, mock.questionIds.length)) * 100} tone="accent" label="Questions answered" />
                  <div className="flex items-center justify-between gap-2">
                    <button className="button button-ghost button-sm text-[color:var(--danger)]" onClick={() => void handleDelete(mock.id)}><Trash2 size={12} /> Discard</button>
                    <Link href={`/mocks/${mock.id}`} className="button button-primary button-sm"><Play size={12} /> Resume CBT</Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="history-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Mock history · score, pace &amp; remediation</p>
            <h2 id="history-heading" className="section-title mt-0.5">{submitted.length ? `${submitted.length} submitted mock${submitted.length === 1 ? "" : "s"}` : "No submitted mocks yet"}</h2>
          </div>
          {submitted.length > 0 && (
            <span className="badge badge-sage"><Sparkles size={11} /> Avg {Math.round(submitted.reduce((sum, mock) => sum + (analyzeMock(mock, questions).accuracy), 0) / submitted.length)}% accuracy</span>
          )}
        </div>

        {submitted.length === 0 ? (
          <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--accent-soft)] text-accent"><TimerReset size={22} /></span>
            <h3 className="font-serif text-2xl">Your first mock sets the baseline.</h3>
            <p className="max-w-[52ch] text-[12px] leading-relaxed text-muted">
              After a mock is submitted you get raw score, negative drag, section scorecard, pace quadrants (fast/slow × right/wrong), a per-question review, and one-click remediation into the Error Vault and FSRS deck.
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <Link href="/diagnostic" className="button button-outline button-sm"><Target size={12} /> Not ready? Run the 20-min diagnostic</Link>
              <Link href="/planner" className="button button-ghost button-sm">See planner <ArrowRight size={12} /></Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {submitted.map((mock) => <MockResultCard key={mock.id} mock={mock} questions={questions} onDelete={(id) => void handleDelete(id)} />)}
          </div>
        )}
      </section>

      <section className="callout callout-amber flex items-start gap-2.5 text-[11.5px] leading-relaxed">
        <ShieldAlert size={15} className="mt-0.5 shrink-0 text-[color:var(--amber)]" />
        <p><span className="font-semibold text-ink">Honest assessment:</span> the curated bank questions are GATE-calibrated practice items — none claim to be verified previous-year questions. Treat mock scores as pace and calibration signals, not predicted GATE marks. A full mock requires at least 5 GA 1-mark, 5 GA 2-mark, 25 core 1-mark and 30 core 2-mark curated questions; the bank currently meets this pattern.</p>
      </section>
    </div>
  );
}
