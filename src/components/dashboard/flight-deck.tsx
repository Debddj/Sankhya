"use client";
import Link from "next/link";
import { useMemo } from "react";
import {
  AlertTriangle, ArrowRight, Brain, CalendarClock, CheckCircle2, Coffee, Flame, Pause, Play,
  Sparkles, Square, Target, Timer, Trash2, TrendingUp,
} from "lucide-react";
import { useAppData } from "@/hooks/use-app-data";
import { useNow } from "@/hooks/use-now";
import { getCountdown, getExamInstant, EXAM_SLOTS } from "@/lib/exam";
import { calculateReadiness, MASTERY_STATE_LABEL, masteryState, topicNodes } from "@/lib/readiness";
import { atRiskCards } from "@/lib/fsrs";
import { buildMissionQueue, safeExamInstant, sectionRoiMatrix } from "@/lib/dashboard";
import { blockElapsedSec, discardStudyBlock, finishStudyBlock, startFocusBlock, toggleStudyBlock } from "@/lib/study-actions";
import { formatDateLabel, formatDuration, formatMinutes, toIstDateKey } from "@/lib/utils";
import { KIND_LABEL, SECTION_COLOR } from "@/lib/presentation";
import { ProgressBar, Ring } from "@/components/ui/progress";

const TONE_BORDER: Record<string, string> = {
  danger: "border-l-[color:var(--danger)]",
  amber: "border-l-[color:var(--amber)]",
  accent: "border-l-[color:var(--accent)]",
  math: "border-l-[color:var(--math)]",
  sage: "border-l-[color:var(--sage)]",
};

const TONE_TEXT: Record<string, string> = {
  danger: "text-[color:var(--danger)]",
  amber: "text-[color:var(--amber)]",
  accent: "text-accent",
  math: "text-[color:var(--math)]",
  sage: "text-[color:var(--sage)]",
};

function readinessBand(score: number | null) {
  if (score === null) return { label: "Not calibrated", blurb: "Run the 20-minute diagnostic or self-rating map to estimate readiness.", tone: "muted" as const };
  if (score >= 85) return { label: "Exam ready", blurb: "Sustain recall and pacing; protect against decay with FSRS.", tone: "sage" as const };
  if (score >= 70) return { label: "Strong", blurb: "Close the remaining high-weightage gaps and condition with mocks.", tone: "accent" as const };
  if (score >= 45) return { label: "Building", blurb: "Prioritise the mission queue below and keep practice daily.", tone: "amber" as const };
  return { label: "Foundation phase", blurb: "Start with intuition-first lessons and guided drills on weak topics.", tone: "danger" as const };
}

function greeting(now: Date) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function FlightDeck() {
  const data = useAppData();
  const { now, ready: clockReady } = useNow(1000);

  const view = useMemo(() => {
    if (!data?.settings) return null;
    const settings = data.settings;
    let examInstant: Date;
    try { examInstant = getExamInstant(settings); } catch { examInstant = now; }
    const countdown = clockReady ? getCountdown(examInstant, now) : null;
    const readiness = calculateReadiness(data.nodes);
    const missions = buildMissionQueue({
      nodes: data.nodes, cards: data.cards, errors: data.errors, attempts: data.attempts,
      mocks: data.mocks, questions: data.questions, settings, now: clockReady ? now : examInstant,
    });
    const roi = sectionRoiMatrix({ nodes: data.nodes, cards: data.cards, mocks: data.mocks, questions: data.questions, now: clockReady ? now : examInstant });
    const atRisk = clockReady ? atRiskCards(data.cards, now, safeExamInstant(settings)).slice(0, 5) : [];
    const activeBlock = data.blocks.find((block) => block.status === "RUNNING" || block.status === "PAUSED") ?? null;
    const todayKey = toIstDateKey(clockReady ? now : examInstant);
    const todayBlocks = data.blocks.filter((block) => toIstDateKey(block.endedAt ?? block.startedAt) === todayKey && block.status === "COMPLETED");
    const todaySeconds = todayBlocks.reduce((sum, block) => sum + block.accumulatedSec, 0);
    const topics = topicNodes(data.nodes);
    const studied = topics.filter((node) => masteryState(node) !== "UNSTARTED").length;
    const mastered = topics.filter((node) => masteryState(node) === "MASTERED").length;
    return { settings, examInstant, countdown, readiness, missions, roi, atRisk, activeBlock, todayBlocks, todaySeconds, studied, mastered, topics };
  }, [data, now, clockReady]);

  if (!data || !view) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="shimmer h-44 w-full" />
        <div className="grid gap-4 md:grid-cols-2"><div className="shimmer h-32" /><div className="shimmer h-32" /></div>
        <div className="shimmer h-56" />
      </div>
    );
  }

  const { settings, countdown, readiness, missions, roi, atRisk, activeBlock, todayBlocks, todaySeconds, studied, mastered, topics } = view;
  const band = readinessBand(readiness.score);
  const slot = EXAM_SLOTS[settings.examSlot];
  const elapsed = activeBlock ? blockElapsedSec(activeBlock, clockReady ? now : new Date()) : 0;
  const targetSec = activeBlock ? activeBlock.targetMinutes * 60 : 0;

  return (
    <div className="space-y-7">
      <section className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="panel relative overflow-hidden p-6 md:p-7">
          <div className="paper-grid pointer-events-none absolute inset-0 opacity-[0.35]" aria-hidden="true" />
          <div className="relative">
            <p className="eyebrow">Flight Deck · GATE 2027 Data Science &amp; AI</p>
            <h1 className="mt-2 text-[clamp(30px,4vw,46px)] leading-[1.04]">
              {clockReady ? greeting(now) : "Welcome back"}.<br />
              <span className="italic text-muted">Stay deliberate.</span>
            </h1>
            <p className="mt-3 max-w-[58ch] text-[13px] leading-relaxed text-muted">
              One calm sequence at a time. Your missions are ordered by marks-per-hour ROI, memory decay, and the {settings.dailyMinutes}-minute rhythm you set.
            </p>

            <div className="mt-6 grid max-w-[440px] grid-cols-4 gap-2" aria-label="Countdown to exam">
              {[
                ["Days", countdown?.days ?? 0],
                ["Hours", countdown?.hours ?? 0],
                ["Minutes", countdown?.minutes ?? 0],
                ["Seconds", countdown?.seconds ?? 0],
              ].map(([label, value]) => (
                <div key={label as string} className="sunken px-3 py-3 text-center">
                  <span className="num block font-serif text-3xl leading-none">{clockReady ? String(value).padStart(2, "0") : "--"}</span>
                  <span className="mt-1.5 block text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
              <CalendarClock size={13} className="text-accent" />
              <span className="font-medium text-ink">{formatDateLabel(settings.examDate, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</span>
              <span>·</span>
              <span>{settings.examSlot} window {slot.label}</span>
              {countdown?.isPast && <span className="badge badge-amber">Exam window reached</span>}
              <Link href="/settings" className="ml-1 text-accent underline underline-offset-2">Edit in Settings</Link>
            </p>
          </div>
        </div>

        <div className="panel flex flex-col justify-between gap-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">Projected readiness</p>
              <p className="mt-2 font-serif text-2xl">{band.label}</p>
              <p className="mt-1.5 max-w-[34ch] text-[11px] leading-relaxed text-muted">{band.blurb}</p>
            </div>
            <Ring value={readiness.score ?? 0} size={78} stroke={6} tone={band.tone} label="Projected readiness out of 100">
              <span className="flex flex-col items-center leading-none">
                <span className="text-base font-semibold">{readiness.score === null ? "—" : Math.round(readiness.score)}</span>
                <span className="text-[8px] text-muted">/100</span>
              </span>
            </Ring>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="sunken px-3 py-2.5">
              <span className="num block text-lg font-semibold">{studied}<span className="text-xs font-normal text-muted">/{topics.length}</span></span>
              <span className="text-[9.5px] uppercase tracking-wider text-muted">Touched topics</span>
            </div>
            <div className="sunken px-3 py-2.5">
              <span className="num block text-lg font-semibold">{mastered}</span>
              <span className="text-[9.5px] uppercase tracking-wider text-muted">Mastered ≥85</span>
            </div>
            <div className="sunken px-3 py-2.5">
              <span className="num block text-lg font-semibold">{data.cards.length}</span>
              <span className="text-[9.5px] uppercase tracking-wider text-muted">Memory cards</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/diagnostic" className="button button-primary button-sm">
              <Target size={13} /> {readiness.assessed === 0 ? "Run diagnostic calibration" : "Recalibrate baseline"}
            </Link>
            <span className="text-[10px] text-faint">Estimate from mastery evidence, FSRS retention &amp; mock accuracy.</span>
          </div>
        </div>
      </section>

      {atRisk.length > 0 && (
        <section className="callout callout-amber" aria-label="At risk of forgetting">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle size={17} className="mt-0.5 shrink-0 text-[color:var(--amber)]" />
              <div>
                <p className="text-[12px] font-semibold">At risk of forgetting before {formatDateLabel(settings.examDate, { day: "numeric", month: "short" })}</p>
                <p className="mt-0.5 text-[11px] text-muted">Predicted retrievability on exam day drops below 85% for these memories.</p>
              </div>
            </div>
            <Link href="/review?tab=deck" className="button button-outline button-sm">Review deck <ArrowRight size={12} /></Link>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {atRisk.map(({ card, projected }) => {
              const node = data.nodes.find((entry) => entry.id === card.nodeId);
              return (
                <Link key={card.id} href="/review?tab=deck" className="flex items-center justify-between gap-3 rounded-lg border bg-surface px-3 py-2 text-[11px] transition-colors hover:border-[var(--amber)]">
                  <span className="min-w-0 truncate">{node?.title ?? card.cardType.toLowerCase()}</span>
                  <span className="num shrink-0 font-mono text-[11px] text-[color:var(--amber)]">{Math.round(projected * 100)}%</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="mission-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Today&apos;s adaptive mission queue</p>
            <h2 id="mission-heading" className="section-title mt-0.5">The next right things</h2>
          </div>
          <span className="text-[10.5px] text-muted">Ordered by expected marks gained per minute</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {missions.map((mission, index) => (
            <Link
              key={mission.id}
              href={mission.href}
              className={`panel animate-rise group flex flex-col gap-3 border-l-[3px] p-4 transition-transform hover:-translate-y-0.5 ${TONE_BORDER[mission.tone]}`}
              style={{ animationDelay: `${index * 45}ms` }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${TONE_TEXT[mission.tone]}`}>
                  <Flame size={12} /> {KIND_LABEL[mission.kind] ?? mission.kind}
                </span>
                <span className="badge"><Timer size={10} /> {mission.minutes} min</span>
              </div>
              <div>
                <p className="font-serif text-[19px] leading-tight">{mission.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{mission.subtitle}</p>
              </div>
              <span className="mt-auto flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                Open workspace <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]" aria-label="Section mastery and ROI">
        <div className="panel overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b px-5 py-4">
            <div>
              <p className="eyebrow">Section mastery &amp; ROI matrix</p>
              <h2 className="section-title mt-0.5">Where the marks are</h2>
            </div>
            <Link href="/syllabus" className="button button-ghost button-sm">Open DAG <ArrowRight size={12} /></Link>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Mastery</th>
                  <th>Retention</th>
                  <th>Mock acc.</th>
                  <th>Next leverage topic</th>
                </tr>
              </thead>
              <tbody>
                {roi.map((section) => (
                  <tr key={section.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span className="dot" style={{ background: SECTION_COLOR[section.accent] }} />
                        <div className="min-w-0">
                          <p className="num text-[10px] font-mono text-faint">{typeof section.number === "number" ? String(section.number).padStart(2, "0") : "GA"}</p>
                          <p className="max-w-[140px] truncate text-[12px] font-medium">{section.shortTitle}</p>
                        </div>
                      </div>
                    </td>
                    <td className="min-w-[120px]">
                      {section.mastery === null ? <span className="text-faint">—</span> : (
                        <div className="flex items-center gap-2">
                          <ProgressBar value={section.mastery} tone={section.mastery >= 85 ? "sage" : section.mastery >= 50 ? "accent" : "amber"} className="w-16" />
                          <span className="num text-[11px] font-medium">{section.mastery}%</span>
                        </div>
                      )}
                    </td>
                    <td className="num text-[11px]">{section.retention === null ? <span className="text-faint">—</span> : `${section.retention}%`}</td>
                    <td className="num text-[11px]">{section.mockAccuracy === null ? <span className="text-faint">—</span> : `${section.mockAccuracy}%`}</td>
                    <td>
                      {section.nextTopic ? (
                        <Link href={`/atelier?node=${encodeURIComponent(section.nextTopic.id)}`} className="group inline-flex max-w-[190px] items-center gap-1.5 text-[11px] text-accent">
                          <span className="truncate">{section.nextTopic.title}</span>
                          <span className="num shrink-0 text-[10px] text-muted">{section.nextTopic.mastery}%</span>
                          <ArrowRight size={11} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      ) : <span className="badge badge-sage"><CheckCircle2 size={10} /> Mastered</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-5">
          <div className="panel p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Daily study rhythm</p>
                <h2 className="section-title mt-0.5">Focus timer</h2>
              </div>
              <span className="badge"><Coffee size={11} /> {formatMinutes(todaySeconds / 60)} / {formatMinutes(settings.dailyMinutes)}</span>
            </div>
            <ProgressBar value={Math.min(100, (todaySeconds / 60 / settings.dailyMinutes) * 100)} className="mt-3" tone="accent" label="Today's focus progress" />
            <p className="mt-1.5 text-[10.5px] text-muted">{todayBlocks.length} completed session{todayBlocks.length === 1 ? "" : "s"} today · {formatMinutes(todaySeconds / 60)} logged</p>

            {activeBlock ? (
              <div className="sunken mt-4 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[11px] font-semibold">
                    <span className="dot bg-accent" style={{ background: "var(--accent)" }} />
                    {activeBlock.kind === "POMODORO" ? "Pomodoro" : "Deep work"} · {activeBlock.targetMinutes} min
                  </span>
                  <span className="badge badge-accent">{activeBlock.status === "RUNNING" ? "Focusing" : "Paused"}</span>
                </div>
                <p className="num mt-3 font-serif text-4xl leading-none">{formatDuration(elapsed)}</p>
                <ProgressBar value={Math.min(100, (elapsed / Math.max(1, targetSec)) * 100)} className="mt-3" tone="accent" />
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button className="button button-outline button-sm" onClick={() => void toggleStudyBlock(activeBlock.id)}>
                    {activeBlock.status === "RUNNING" ? <><Pause size={12} /> Pause</> : <><Play size={12} /> Resume</>}
                  </button>
                  <button className="button button-primary button-sm" onClick={() => void finishStudyBlock(activeBlock.id)}>
                    <Square size={11} /> Finish
                  </button>
                  <button className="button button-ghost button-sm" onClick={() => void discardStudyBlock(activeBlock.id)} aria-label="Discard session">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="button button-primary button-sm" onClick={() => void startFocusBlock("POMODORO")}>
                  <Play size={12} /> Start Pomodoro · 25m
                </button>
                <button className="button button-outline button-sm" onClick={() => void startFocusBlock("DEEP_WORK")}>
                  <Brain size={12} /> Deep work · 90m
                </button>
              </div>
            )}
            <p className="mt-3 text-[10px] leading-relaxed text-faint">Completed sessions are logged automatically. Rest days are protected in the planner.</p>
          </div>

          <div className="panel p-5">
            <p className="eyebrow">Memory state</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="num font-serif text-3xl">{data.cards.length}</span>
              <span className="text-[11px] text-muted">cards in your FSRS deck</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/review?tab=deck" className="button button-secondary button-sm"><Sparkles size={12} /> Open FSRS deck</Link>
              <Link href="/review?tab=errors" className="button button-outline button-sm">Error Vault · {data.errors.filter((entry) => !entry.resolved).length} open</Link>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {(["FRAGILE", "LEARNING", "STRONG"] as const).map((state) => (
                <div key={state} className="sunken px-2 py-2">
                  <span className="num block text-base font-semibold">{data.nodes.filter((node) => node.kind === "topic" && masteryState(node) === state).length}</span>
                  <span className="text-[9px] uppercase tracking-wider text-muted">{MASTERY_STATE_LABEL[state]}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[10px] text-muted"><TrendingUp size={11} /> {mastered} of {topics.length} topics mastered</p>
          </div>
        </div>
      </section>
    </div>
  );
}
