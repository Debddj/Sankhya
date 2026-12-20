"use client";
import { useMemo, useState } from "react";
import {
  AlertTriangle, Clock, Eye, Layers, Plus, ShieldAlert, Sparkles, Trash2,
} from "lucide-react";
import type { FSRSCard, SyllabusNode } from "@/db/types";
import {
  atRiskCards, dueCards, formatInterval, previewIntervals, projectedRetrievability,
  type ReviewRating,
} from "@/lib/fsrs";
import { addFsrsCard, deleteFsrsCard, rateFsrsCard } from "@/lib/study-actions";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { MathText } from "@/components/ui/math-text";
import { ProgressBar } from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";

const CARD_TYPE_LABEL: Record<FSRSCard["cardType"], string> = {
  FORMULA: "Formula",
  THEOREM: "Theorem",
  EDGE_CASE: "Edge case",
  MISSED_QUESTION: "Missed question",
};

const RATING_META: Array<{ id: ReviewRating; label: string; tone: string; blurb: string }> = [
  { id: "AGAIN", label: "Again", tone: "border-[color:var(--danger)] text-[color:var(--danger)] hover:bg-[var(--danger-soft)]", blurb: "Lapsed — reset recall" },
  { id: "HARD", label: "Hard", tone: "border-[color:var(--amber)] text-[color:var(--amber)] hover:bg-[var(--amber-soft)]", blurb: "Recalled with effort" },
  { id: "GOOD", label: "Good", tone: "border-[color:var(--sage)] text-[color:var(--sage)] hover:bg-[var(--sage-soft)]", blurb: "Solid recall" },
  { id: "EASY", label: "Easy", tone: "border-[color:var(--math)] text-[color:var(--math)] hover:bg-[var(--math-soft)]", blurb: "Instant, effortless" },
];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function FsrsDeck({ cards, nodes, now, examInstant }: {
  cards: FSRSCard[];
  nodes: SyllabusNode[];
  now: Date;
  examInstant: Date | null;
}) {
  const [revealedCardId, setRevealedCardId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [nodeId, setNodeId] = useState("");
  const [cardType, setCardType] = useState<FSRSCard["cardType"]>("FORMULA");

  const topics = useMemo(() => nodes.filter((node) => node.kind === "topic").sort((a, b) => a.order - b.order), [nodes]);
  const nodeTitle = useMemo(() => new Map(nodes.map((node) => [node.id, node.title])), [nodes]);
  const due = useMemo(() => dueCards(cards, now), [cards, now]);
  const active = due[0] ?? null;
  const revealed = active !== null && revealedCardId === active.id;
  const examKnown = !!examInstant && examInstant.getTime() > now.getTime();
  const atRisk = useMemo(
    () => (examInstant ? atRiskCards(cards, now, examInstant) : []),
    [cards, now, examInstant],
  );
  const upcoming = useMemo(
    () => cards
      .filter((card) => new Date(card.dueDate).getTime() > now.getTime())
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
    [cards, now],
  );
  const intervals = useMemo(
    () => (active ? previewIntervals(active, now, examInstant ?? undefined) : null),
    [active, now, examInstant],
  );
  const retentionNow = cards.length
    ? Math.round((cards.reduce((sum, card) => sum + (examInstant
      ? projectedRetrievability(card, now, examInstant)
      : 1), 0) / cards.length) * 100)
    : null;
  const avgStability = cards.length
    ? (cards.reduce((sum, card) => sum + card.stability, 0) / cards.length).toFixed(1)
    : "—";

  async function handleRate(rating: ReviewRating) {
    if (!active || busy) return;
    setBusy(true);
    try {
      const updated = await rateFsrsCard(active.id, rating);
      setRevealedCardId(null);
      const label = RATING_META.find((entry) => entry.id === rating)?.label ?? rating;
      toast(`${label} · next review ${formatInterval(updated.scheduledDays)}${examKnown ? " (capped at exam day)" : ""}`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save this review rating.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(cardId: string) {
    try {
      await deleteFsrsCard(cardId);
      toast("Card removed from the FSRS deck.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not delete this card.");
    }
  }

  function openAdd() {
    setFront("");
    setBack("");
    setNodeId(topics[0]?.id ?? "");
    setCardType("FORMULA");
    setAddOpen(true);
  }

  async function handleAdd() {
    if (!nodeId) {
      toast("Pick a syllabus topic to anchor this card.");
      return;
    }
    if (!front.trim() || !back.trim()) {
      toast("Write both the front prompt and the back answer.");
      return;
    }
    try {
      await addFsrsCard({ nodeId, frontLatex: front.trim(), backLatex: back.trim(), cardType });
      setAddOpen(false);
      toast("Card added to this browser's FSRS deck.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not add this card.");
    }
  }

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="FSRS deck summary">
        <div className="stat-card">
          <p className="stat-label">Due today</p>
          <p className="stat-value mt-2">{due.length}</p>
          <p className="mt-1 text-[11px] text-muted">cards ready for active recall</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">At risk on exam day</p>
          <p className={`stat-value mt-2 ${atRisk.length ? "text-[color:var(--amber)]" : ""}`}>{examKnown ? atRisk.length : "—"}</p>
          <p className="mt-1 text-[11px] text-muted">
            {examKnown ? "predicted recall below 85% on exam day" : "set a future exam date in Settings"}
          </p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Deck size</p>
          <p className="stat-value mt-2">{cards.length}</p>
          <p className="mt-1 text-[11px] text-muted">average stability {avgStability} days</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Projected exam retention</p>
          <p className="stat-value mt-2">{retentionNow === null ? "—" : `${retentionNow}%`}</p>
          <p className="mt-1 text-[11px] text-muted">FSRS power-law forgetting curve</p>
        </div>
      </section>

      <section className="panel p-5 md:p-6" aria-label="Active recall review session">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Daily FSRS review</p>
            <h2 className="section-title mt-0.5">{active ? `${due.length} card${due.length === 1 ? "" : "s"} due` : "Caught up for now"}</h2>
          </div>
          <button type="button" className="button button-primary button-sm" onClick={openAdd}>
            <Plus size={13} /> Add card
          </button>
        </div>

        {active ? (
          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="badge badge-accent">{CARD_TYPE_LABEL[active.cardType]}</span>
              <span className="badge">{nodeTitle.get(active.nodeId) ?? active.nodeId}</span>
              <span className="badge">Rep {active.reps} · Stability {active.stability.toFixed(1)}d</span>
              {active.lastReview && <span className="badge"><Clock size={10} /> Last {formatDate(active.lastReview)}</span>}
            </div>
            <div className="sunken min-h-[150px] p-5 md:p-6">
              <p className="eyebrow">Prompt</p>
              <MathText className="mt-2 text-[14px] leading-relaxed">{active.frontLatex}</MathText>
              {revealed && (
                <div className="animate-fade mt-5 border-t pt-4">
                  <p className="eyebrow">Answer</p>
                  <MathText className="mt-2 text-[14px] leading-relaxed">{active.backLatex}</MathText>
                </div>
              )}
              {!revealed && (
                <p className="mt-4 text-[11px] leading-relaxed text-muted">
                  Retrieve the answer from memory first, then reveal to grade honestly.
                </p>
              )}
            </div>

            {!revealed ? (
              <div className="mt-3 flex justify-end">
                <button type="button" className="button button-primary" onClick={() => setRevealedCardId(active.id)}>
                  <Eye size={14} /> Show answer
                </button>
              </div>
            ) : (
              <div className="mt-3">
                <p className="eyebrow">How well did you recall it?</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {RATING_META.map((rating) => (
                    <button
                      key={rating.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRate(rating.id)}
                      className={`rounded-xl border bg-surface px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${rating.tone}`}
                    >
                      <span className="num block font-mono text-[11px] font-semibold">
                        {rating.label} · {formatInterval(intervals?.[rating.id] ?? 0)}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-muted">{rating.blurb}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                  Intervals are capped at the exam window (Feb 14, 2027 by default) so no card is scheduled after exam day.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="sunken mt-4 p-6 text-center">
            <Sparkles size={20} className="mx-auto text-accent" />
            <p className="mt-2 font-serif text-xl">{cards.length ? "No cards due right now" : "Your deck is empty"}</p>
            <p className="mx-auto mt-1.5 max-w-[56ch] text-[12px] leading-relaxed text-muted">
              {cards.length
                ? "Come back when the next review is due, or add a formula/theorem card for a topic you want to lock in before Feb 14, 2027."
                : "Bring mistakes in from the Practice Arena, build a remediation sprint from a mock, or add your first formula card now."}
            </p>
            <button type="button" className="button button-primary button-sm mt-4" onClick={openAdd}>
              <Plus size={13} /> Add your first card
            </button>
          </div>
        )}
      </section>

      {examKnown && atRisk.length > 0 && (
        <section className="panel p-5" aria-label="At-risk cards before exam day">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Predicted to decay before exam day</p>
              <h2 className="section-title mt-0.5">Rescue these {atRisk.length} card{atRisk.length === 1 ? "" : "s"}</h2>
            </div>
            <span className="badge badge-amber"><ShieldAlert size={10} /> Below 85% projected recall</span>
          </div>
          <ul className="mt-3 grid gap-2.5 md:grid-cols-2">
            {atRisk.slice(0, 8).map(({ card, projected }) => (
              <li key={card.id} className="flex items-start gap-3 rounded-xl border bg-canvas px-3.5 py-3">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[color:var(--amber)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-semibold">{nodeTitle.get(card.nodeId) ?? card.nodeId}</p>
                  <p className="mt-0.5 text-[10px] text-muted">{CARD_TYPE_LABEL[card.cardType]} · due {formatDate(card.dueDate)}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <ProgressBar value={Math.round(projected * 100)} tone={projected < 0.6 ? "danger" : "amber"} label="Projected exam-day recall" className="max-w-[150px]" />
                    <span className="num text-[10px] text-muted">{Math.round(projected * 100)}% on exam day</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel p-5" aria-label="All FSRS cards">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Deck manager</p>
            <h2 className="section-title mt-0.5">{cards.length} card{cards.length === 1 ? "" : "s"} in rotation</h2>
          </div>
          <span className="text-[11px] text-muted">{due.length} due · {upcoming.length} scheduled ahead</span>
        </div>
        {cards.length === 0 ? (
          <p className="mt-3 text-[12px] text-muted">No cards yet. Missed practice questions and tagged errors create cards automatically.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {[...cards].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()).map((card) => {
              const overdue = new Date(card.dueDate).getTime() <= now.getTime();
              const projected = examInstant ? projectedRetrievability(card, now, examInstant) : null;
              return (
                <li key={card.id} className="flex flex-wrap items-start gap-3 rounded-xl border bg-canvas px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="badge">{CARD_TYPE_LABEL[card.cardType]}</span>
                      <span className="badge badge-math">{nodeTitle.get(card.nodeId) ?? card.nodeId}</span>
                      <span className={`badge ${overdue ? "badge-danger" : "badge-sage"}`}>
                        <Clock size={10} /> {overdue ? "Due now" : `Due ${formatDate(card.dueDate)}`}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-muted">{card.frontLatex.replace(/[$*#`]/g, "").slice(0, 170)}</p>
                    <p className="num mt-1 font-mono text-[10px] text-faint">
                      reps {card.reps} · lapses {card.lapses} · S {card.stability.toFixed(1)}d · D {card.difficulty.toFixed(1)}
                      {projected !== null ? ` · exam-day recall ${Math.round(projected * 100)}%` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Delete FSRS card"
                    title="Delete card"
                    onClick={() => void handleDelete(card.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent title="Add a recall card" description="Stored locally in this browser and scheduled with FSRS, clamped to exam day.">
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="field-label">Syllabus topic</span>
              <select className="select mt-1.5" value={nodeId} onChange={(event) => setNodeId(event.target.value)}>
                {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Card type</span>
              <select className="select mt-1.5" value={cardType} onChange={(event) => setCardType(event.target.value as FSRSCard["cardType"])}>
                {(Object.keys(CARD_TYPE_LABEL) as FSRSCard["cardType"][]).map((type) => (
                  <option key={type} value={type}>{CARD_TYPE_LABEL[type]}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Front — prompt (Markdown + LaTeX)</span>
              <textarea
                rows={3}
                className="textarea mt-1.5"
                value={front}
                onChange={(event) => setFront(event.target.value)}
                placeholder="State the bias–variance decomposition of expected squared error."
              />
            </label>
            <label className="block">
              <span className="field-label">Back — answer (Markdown + LaTeX)</span>
              <textarea
                rows={3}
                className="textarea mt-1.5"
                value={back}
                onChange={(event) => setBack(event.target.value)}
                placeholder="$\\text{MSE} = \\text{Bias}^2 + \\text{Variance} + \\sigma^2$"
              />
            </label>
            <div className="flex justify-end gap-2 border-t pt-4">
              <button type="button" className="button button-ghost button-sm" onClick={() => setAddOpen(false)}>Cancel</button>
              <button type="button" className="button button-primary button-sm" onClick={() => void handleAdd()}>
                <Layers size={13} /> Add to deck
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
