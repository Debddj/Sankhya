"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock, CheckCircle2, Clock, Coffee, Flame, Pause, Play, RotateCcw, Sparkles,
  Square, Target, Timer, Trash2,
} from "lucide-react";
import type { StudyBlock } from "@/db/types";
import { repository } from "@/db/local-repository";
import { useAppData } from "@/hooks/use-app-data";
import { useMountedAt, useNow } from "@/hooks/use-now";
import { EXAM_SLOTS, getCountdown, getExamInstant, isValidExamDate } from "@/lib/exam";
import { KIND_LABEL } from "@/lib/presentation";
import {
  PLAN_PHASES, buildAdaptivePlan, phaseDateRanges, resolvePlanStartDate, summarizePlan, type PlanBlock,
} from "@/lib/planner";
import {
  blockElapsedSec, discardStudyBlock, finishStudyBlock, startFocusBlock, toggleStudyBlock,
} from "@/lib/study-actions";
import { formatDateLabel, formatDuration, formatMinutes, toDateKey, toIstDateKey } from "@/lib/utils";
import { ProgressBar } from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";

type PhaseId = 1 | 2 | 3 | 4;

const PHASE_STYLE: Record<PhaseId, { badge: string; text: string; bar: string }> = {
  1: { badge: "badge badge-math", text: "text-[color:var(--math)]", bar: "bg-[var(--math)]" },
  2: { badge: "badge badge-accent", text: "text-[color:var(--accent)]", bar: "bg-[var(--accent)]" },
  3: { badge: "badge badge-amber", text: "text-[color:var(--amber)]", bar: "bg-[var(--amber)]" },
  4: { badge: "badge badge-sage", text: "text-[color:var(--sage)]", bar: "bg-[var(--sage)]" },
};

const KIND_BADGE: Record<PlanBlock["kind"], string> = {
  LEARN: "badge badge-math",
  REVIEW: "badge badge-accent",
  MOCK: "badge badge-amber",
  REPAIR: "badge badge-danger",
  REST: "badge",
};

const KIND_DOT: Record<PlanBlock["kind"], string> = {
  LEARN: "var(--math)",
  REVIEW: "var(--accent)",
  MOCK: "var(--amber)",
  REPAIR: "var(--danger)",
  REST: "var(--faint)",
};

interface DayGroup {
  date: string;
  phase: PhaseId;
  blocks: PlanBlock[];
  minutes: number;
}

function groupDays(blocks: PlanBlock[]): DayGroup[] {
  const map = new Map<string, DayGroup>();
  for (const block of blocks) {
    const existing = map.get(block.date);
    if (existing) {
      existing.blocks.push(block);
      existing.minutes += block.minutes;
    } else {
      map.set(block.date, { date: block.date, phase: block.phase, blocks: [block], minutes: block.minutes });
    }
  }
  return [...map.values()];
}

function formatStarted(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

export function PlannerView() {
  const data = useAppData();
  const { now, ready } = useNow(1000);
  const mountedAt = useMountedAt();
  const [anchorOverride, setAnchorOverride] = useState<Date | null>(null);
  const anchor = anchorOverride ?? mountedAt;
  const [phaseFilter, setPhaseFilter] = useState<0 | PhaseId>(0);
  const [busy, setBusy] = useState(false);

  const settings = data?.settings;

  // Persist the fixed plan start date once so rebuilding on a later day never resets the phase.
  useEffect(() => {
    if (!settings || !anchor) return;
    if (settings.planStartDate && isValidExamDate(settings.planStartDate)) return;
    repository.saveSettings({ ...settings, planStartDate: toDateKey(anchor) }).catch(() => {
      // Seeding already stores a start date on startup; a failed write here is non-fatal.
    });
  }, [settings, anchor]);

  const plan = useMemo(() => {
    if (!data || !settings || !anchor) return [];
    try {
      return buildAdaptivePlan(data.nodes, data.cards, settings, anchor);
    } catch {
      return [];
    }
  }, [data, settings, anchor]);

  const summary = useMemo(() => summarizePlan(plan), [plan]);
  const ranges = useMemo(() => phaseDateRanges(plan), [plan]);
  const dayGroups = useMemo(() => groupDays(plan), [plan]);
  const nodeTitle = useMemo(
    () => new Map((data?.nodes ?? []).map((node) => [node.id, node.title])),
    [data?.nodes],
  );

  if (!data || !settings || !anchor) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="shimmer h-24 w-full" />
        <div className="shimmer h-36" />
        <div className="shimmer h-64" />
      </div>
    );
  }

  let examInstant: Date;
  try {
    examInstant = getExamInstant(settings);
  } catch {
    examInstant = new Date(anchor);
  }
  const countdown = ready ? getCountdown(examInstant, now) : null;
  const daysRemaining = Math.max(0, Math.ceil((examInstant.getTime() - anchor.getTime()) / 86_400_000));
  const planStartDate = resolvePlanStartDate(settings, anchor);
  const slot = EXAM_SLOTS[settings.examSlot];
  const activeBlock = data.blocks.find((block) => block.status === "RUNNING" || block.status === "PAUSED") ?? null;
  const timerNow = ready ? now : anchor;
  const elapsedSec = activeBlock ? blockElapsedSec(activeBlock, timerNow) : 0;
  const targetSec = activeBlock ? activeBlock.targetMinutes * 60 : 0;
  const elapsedPct = targetSec ? Math.min(100, (elapsedSec / targetSec) * 100) : 0;
  const todayKey = toIstDateKey(anchor);
  const todayCompleted = data.blocks
    .filter((block) => block.status === "COMPLETED" && block.endedAt && toIstDateKey(block.endedAt) === todayKey)
    .sort((a, b) => new Date(b.endedAt ?? 0).getTime() - new Date(a.endedAt ?? 0).getTime());
  const completedSecondsToday = todayCompleted.reduce((sum, block) => sum + block.accumulatedSec, 0);
  const restDays = dayGroups.filter((day) => day.blocks.every((block) => block.kind === "REST")).length;
  const mockDays = dayGroups.filter((day) => day.blocks.some((block) => block.kind === "MOCK")).length;
  const studyDays = dayGroups.length - restDays;
  const currentPhase = (() => {
    const todayPhase = plan[0]?.phase;
    return (todayPhase ?? 1) as PhaseId;
  })();
  const visiblePhases = PLAN_PHASES.filter((phase) => phaseFilter === 0 || phase.phase === phaseFilter);

  async function runBlockAction(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast(success);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not update the focus block.");
    } finally {
      setBusy(false);
    }
  }

  function handleRebalance() {
    const stamp = new Date();
    setAnchorOverride(stamp);
    const rebuilt = settings ? buildAdaptivePlan(data.nodes, data.cards, settings, stamp) : [];
    const nextSummary = summarizePlan(rebuilt);
    toast(`Remaining days rebalanced · ${nextSummary.days} days · ${formatMinutes(nextSummary.totalMinutes)} planned.`);
  }

  return (
    <div className="space-y-6">
      <header className="page-head !mb-0">
        <div>
          <p className="eyebrow">Adaptive countdown planner · 4 phases</p>
          <h1 className="page-title mt-1">Your runway to {settings.examDate}.</h1>
          <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-muted">
            A day-by-day plan shaped by prerequisite order, your current mastery, due FSRS cards and {settings.dailyMinutes} minutes of daily capacity. Rest days and mock days are built in; rebalance whenever life shifts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-accent"><CalendarClock size={11} /> {settings.examSlot} · {slot.label}</span>
          <button type="button" className="button button-primary button-sm" onClick={handleRebalance}>
            <RotateCcw size={13} /> Rebalance remaining days
          </button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Planner summary">
        <div className="stat-card">
          <p className="stat-label">Days to exam</p>
          <p className="stat-value mt-2">{countdown ? countdown.days : daysRemaining}</p>
          <p className="mt-1 text-[11px] text-muted">
            {countdown ? `${countdown.hours}h ${countdown.minutes}m until ${settings.examSlot} start` : `Exam on ${settings.examDate}`}
          </p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Planned study time</p>
          <p className="stat-value mt-2">{formatMinutes(summary.totalMinutes)}</p>
          <p className="mt-1 text-[11px] text-muted">{studyDays} study days · {restDays} buffer / rest days</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Mock days ahead</p>
          <p className="stat-value mt-2">{mockDays}</p>
          <p className="mt-1 text-[11px] text-muted">Full-length CBT conditioning in phase 3</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Focus logged today</p>
          <p className="stat-value mt-2">{formatMinutes(completedSecondsToday / 60)}</p>
          <p className="mt-1 text-[11px] text-muted">
            {todayCompleted.length} completed block{todayCompleted.length === 1 ? "" : "s"} · {settings.dailyMinutes}m daily target
          </p>
        </div>
      </section>

      <section className="panel p-5 md:p-6" aria-label="Focus timer">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Focus block · deep work timer</p>
            <h2 className="section-title mt-0.5">
              {activeBlock ? (activeBlock.status === "RUNNING" ? "Focus block running" : "Focus block paused") : "Start a measured focus block"}
            </h2>
            <p className="mt-1.5 max-w-[60ch] text-[12px] leading-relaxed text-muted">
              {activeBlock
                ? `A ${activeBlock.targetMinutes}-minute ${activeBlock.kind === "POMODORO" ? "Pomodoro" : "Deep Work"} block started at ${formatStarted(activeBlock.startedAt)}. Elapsed time is saved locally even if you pause.`
                : "Choose a 25-minute Pomodoro for drills and reviews or a 90-minute Deep Work block for full-length mocks and derivations. Starting a new block finishes the current one."}
            </p>
          </div>
          {!activeBlock ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="button button-primary button-sm"
                disabled={busy}
                onClick={() => void runBlockAction(async () => { await startFocusBlock("POMODORO"); }, "25-minute Pomodoro started.")}
              >
                <Play size={13} /> Start 25-min Pomodoro
              </button>
              <button
                type="button"
                className="button button-outline button-sm"
                disabled={busy}
                onClick={() => void runBlockAction(async () => { await startFocusBlock("DEEP_WORK"); }, "90-minute Deep Work block started.")}
              >
                <Flame size={13} /> Start 90-min Deep Work
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="button button-outline button-sm"
                disabled={busy}
                onClick={() => void runBlockAction(
                  async () => { await toggleStudyBlock(activeBlock.id); },
                  activeBlock.status === "RUNNING" ? "Focus block paused." : "Focus block resumed.",
                )}
              >
                {activeBlock.status === "RUNNING" ? <Pause size={13} /> : <Play size={13} />}
                {activeBlock.status === "RUNNING" ? "Pause" : "Resume"}
              </button>
              <button
                type="button"
                className="button button-primary button-sm"
                disabled={busy}
                onClick={() => void runBlockAction(
                  async () => { await finishStudyBlock(activeBlock.id); },
                  "Focus block finished and saved to today's log.",
                )}
              >
                <Square size={13} /> Finish
              </button>
              <button
                type="button"
                className="button button-ghost button-sm"
                disabled={busy}
                onClick={() => void runBlockAction(async () => { await discardStudyBlock(activeBlock.id); }, "Focus block discarded.")}
              >
                <Trash2 size={13} /> Discard
              </button>
            </div>
          )}
        </div>

        {activeBlock && (
          <div className="sunken mt-4 p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="eyebrow">{activeBlock.kind === "POMODORO" ? "Pomodoro" : "Deep Work"} · target {activeBlock.targetMinutes} min</p>
                <p className="num mt-1 font-mono text-3xl font-semibold leading-none">
                  {formatDuration(elapsedSec)}
                  <span className="text-base font-normal text-muted"> / {formatDuration(targetSec)}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                {activeBlock.status === "PAUSED" && <span className="badge badge-amber"><Pause size={10} /> Paused</span>}
                {elapsedSec >= targetSec && <span className="badge badge-sage"><CheckCircle2 size={10} /> Target reached — finish when ready</span>}
                <span className="inline-flex items-center gap-1"><Clock size={11} /> {Math.round(elapsedPct)}%</span>
              </div>
            </div>
            <ProgressBar
              className="mt-3"
              value={elapsedPct}
              tone={elapsedSec >= targetSec ? "sage" : activeBlock.status === "PAUSED" ? "amber" : "accent"}
              label="Focus block progress"
            />
          </div>
        )}

        {todayCompleted.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow">Today&apos;s completed focus blocks</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {todayCompleted.slice(0, 8).map((block: StudyBlock) => (
                <li key={block.id} className="flex items-center gap-2 rounded-lg border bg-canvas px-3 py-1.5 text-[11px]">
                  <Timer size={12} className="text-accent" />
                  <span className="font-semibold">{block.kind === "POMODORO" ? "Pomodoro" : "Deep Work"}</span>
                  <span className="num font-mono text-muted">{formatDuration(block.accumulatedSec)}</span>
                  <span className="text-faint">{block.endedAt ? formatStarted(block.endedAt) : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-label="Four-phase timeline">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">The four-phase timeline</p>
            <h2 className="section-title mt-0.5">From foundation to exam-day calm</h2>
          </div>
          <span className="text-[11px] text-muted">
            Plan started {formatDateLabel(planStartDate, { day: "numeric", month: "short", year: "numeric" })} · {daysRemaining} days remaining
          </span>
        </div>

        <div className="mb-3 flex h-2.5 overflow-hidden rounded-full border bg-surface-2" aria-hidden="true">
          {PLAN_PHASES.map((phase) => (
            <div key={phase.phase} className={PHASE_STYLE[phase.phase as PhaseId].bar} style={{ width: `${phase.share * 100}%` }} />
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {PLAN_PHASES.map((phase) => {
            const id = phase.phase as PhaseId;
            const style = PHASE_STYLE[id];
            const range = ranges.get(id);
            const active = id === currentPhase;
            const minutes = summary.byPhase[id] ?? 0;
            return (
              <article
                key={id}
                className={`panel p-4 ${active ? "border-[color:var(--accent)] shadow-[0_0_0_1px_var(--accent)]" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={style.badge}>Phase {id}</span>
                  {active && <span className="badge badge-sage">Current</span>}
                  <span className={`num ml-auto font-mono text-[10px] ${style.text}`}>{Math.round(phase.share * 100)}%</span>
                </div>
                <h3 className="mt-2 font-serif text-lg leading-snug">{phase.name}</h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{phase.description}</p>
                <div className="mt-3 border-t pt-2.5 text-[10.5px] text-muted">
                  <p className="num font-mono">
                    {range ? `${formatDateLabel(range.start)} → ${formatDateLabel(range.end)}` : "No days in this phase"}
                  </p>
                  <p className="mt-1">
                    {range ? `${range.days} day${range.days === 1 ? "" : "s"} · ` : ""}
                    {formatMinutes(minutes)} planned
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="panel p-5 md:p-6" aria-label="Daily study plan">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Daily blocks · {summary.days} days</p>
            <h2 className="section-title mt-0.5">
              {phaseFilter === 0 ? "Full day-by-day sequence" : `Phase ${phaseFilter} days`}
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter days by phase">
            <button
              type="button"
              role="tab"
              aria-selected={phaseFilter === 0}
              data-active={phaseFilter === 0}
              className="chip"
              onClick={() => setPhaseFilter(0)}
            >
              All phases
            </button>
            {PLAN_PHASES.map((phase) => (
              <button
                key={phase.phase}
                type="button"
                role="tab"
                aria-selected={phaseFilter === phase.phase}
                data-active={phaseFilter === phase.phase}
                className="chip"
                onClick={() => setPhaseFilter(phase.phase as PhaseId)}
              >
                Phase {phase.phase}
              </button>
            ))}
          </div>
        </div>

        {plan.length === 0 ? (
          <div className="sunken mt-4 p-6 text-center">
            <Sparkles size={20} className="mx-auto text-accent" />
            <p className="mt-2 font-serif text-xl">Exam day has arrived — or the date is in the past</p>
            <p className="mx-auto mt-1.5 max-w-[54ch] text-[12px] leading-relaxed text-muted">
              The planner builds a forward-looking schedule only when your exam date is in the future. Focus on FSRS reviews, the Error Vault and calm formula recall today.
            </p>
            <Link href="/settings" className="button button-outline button-sm mt-3">Check exam date in Settings</Link>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {visiblePhases.map((phase) => {
              const id = phase.phase as PhaseId;
              const style = PHASE_STYLE[id];
              const days = dayGroups.filter((day) => day.phase === id);
              if (!days.length) return null;
              return (
                <div key={id}>
                  <div className="mb-2.5 flex flex-wrap items-center gap-2">
                    <span className={style.badge}>Phase {id}</span>
                    <h3 className="font-serif text-lg">{phase.name}</h3>
                    <span className="text-[10.5px] text-muted">{days.length} day{days.length === 1 ? "" : "s"}</span>
                  </div>
                  <ol className="space-y-2">
                    {days.map((day) => {
                      const isToday = day.date === todayKey;
                      const isRest = day.blocks.every((block) => block.kind === "REST");
                      return (
                        <li
                          key={day.date}
                          className={`rounded-xl border px-3.5 py-3 ${isToday ? "border-[color:var(--accent)] bg-[var(--accent-soft)]" : isRest ? "bg-canvas" : "bg-surface"}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[12px] font-semibold">{formatDateLabel(day.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                              {isToday && <span className="badge badge-accent">Today</span>}
                              {isRest && <span className="badge"><Coffee size={10} /> Rest &amp; buffer</span>}
                            </div>
                            <span className="num font-mono text-[10.5px] text-muted">{formatMinutes(day.minutes)}</span>
                          </div>
                          {isRest ? (
                            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                              Deliberate rest day — no new material. Optional light formula skim or a 15-minute walk recall.
                            </p>
                          ) : (
                            <ul className="mt-2 grid gap-1.5 md:grid-cols-2">
                              {day.blocks.map((block, order) => (
                                <li
                                  key={`${block.kind}-${block.nodeId ?? "none"}-${order}`}
                                  className="flex flex-wrap items-center gap-2 rounded-lg border bg-canvas px-2.5 py-1.5"
                                >
                                  <span className="dot" style={{ background: KIND_DOT[block.kind] }} />
                                  <span className={KIND_BADGE[block.kind]}>{KIND_LABEL[block.kind] ?? block.kind}</span>
                                  {block.nodeId && (
                                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium" title={nodeTitle.get(block.nodeId) ?? block.nodeId}>
                                      {nodeTitle.get(block.nodeId) ?? block.nodeId}
                                    </span>
                                  )}
                                  {!block.nodeId && block.kind === "MOCK" && (
                                    <span className="flex-1 text-[11px] text-muted">Full-length CBT window</span>
                                  )}
                                  {!block.nodeId && block.kind === "REVIEW" && (
                                    <span className="flex-1 text-[11px] text-muted">FSRS recall queue</span>
                                  )}
                                  <span className="num ml-auto font-mono text-[10px] text-muted">{block.minutes}m</span>
                                  {block.kind === "MOCK" && (
                                    <Link href="/mocks" className="text-[10px] font-semibold text-accent hover:underline">Open Mock Lab →</Link>
                                  )}
                                  {block.kind === "LEARN" && block.nodeId && (
                                    <Link href={`/atelier?node=${encodeURIComponent(block.nodeId)}`} className="text-[10px] font-semibold text-accent hover:underline">Atelier →</Link>
                                  )}
                                  {block.kind === "REPAIR" && block.nodeId && (
                                    <Link href={`/practice?node=${encodeURIComponent(block.nodeId)}`} className="text-[10px] font-semibold text-accent hover:underline">Drill →</Link>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="callout callout-amber">
        <div className="flex items-start gap-2.5">
          <Target size={15} className="mt-0.5 shrink-0 text-[color:var(--amber)]" />
          <p className="text-[11.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">How the planner decides:</span> topics follow prerequisite order, unmastered high-weightage topics come first, due FSRS cards become review blocks, Sundays are protected rest days, and phase 3 inserts a full-length mock every week. Rebalance after every diagnostic, mock or missed week.
          </p>
        </div>
      </section>
    </div>
  );
}
