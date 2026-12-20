"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowRight, BookOpen, Bot, Brain, CheckCircle2, Circle, FlaskConical, Lightbulb, NotebookPen,
  Pin, PinOff, Plus, Save, ShieldAlert, Sparkles, Target, Trash2,
} from "lucide-react";
import { db } from "@/db/database";
import { MASTERY_LAYER_NAMES, type StudyNote, type SyllabusNode } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { useAppData } from "@/hooks/use-app-data";
import { useUIStore } from "@/hooks/use-ui-store";
import { buildLesson } from "@/lib/lesson";
import { nextRecommendedNode, nodeMastery, topicNodes } from "@/lib/readiness";
import { markLayerStudied, recordFeynmanCheck, saveNote, deleteFormula, toggleFormulaPin, upsertFormula } from "@/lib/study-actions";
import { SECTION_TITLE } from "@/lib/presentation";
import { clamp, createId } from "@/lib/utils";
import { MathText } from "@/components/ui/math-text";
import { ProgressBar } from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SectionLab } from "@/components/labs/section-lab";

type AtelierTab = "intuition" | "rigor" | "traps" | "feynman" | "lab" | "practice";

const TABS: Array<{ id: AtelierTab; label: string; icon: typeof Lightbulb }> = [
  { id: "intuition", label: "Intuition first", icon: Lightbulb },
  { id: "rigor", label: "First-principles rigor", icon: BookOpen },
  { id: "traps", label: "GATE traps", icon: ShieldAlert },
  { id: "feynman", label: "Feynman check", icon: Brain },
  { id: "lab", label: "Visual lab", icon: FlaskConical },
  { id: "practice", label: "Socratic practice", icon: Target },
];

const LAYER_TAB: Record<number, AtelierTab> = { 1: "intuition", 2: "rigor", 3: "practice", 4: "traps", 5: "feynman" };

function feynmanFeedback(text: string) {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const hasMechanism = /\b(because|since|due to|therefore|so that|leads to|forces|shrinks|reduces|increases|cancels)\b/i.test(trimmed);
  const hasCondition = /\b(if|when|requires|assumes?|condition|unless|provided|independent|only when)\b/i.test(trimmed);
  const hasContrast = /\b(unlike|whereas|while|instead|but|not the same|rather than|contrast)\b/i.test(trimmed);
  const score = Math.round(clamp(35 + Math.min(30, words) + (hasMechanism ? 12 : 0) + (hasCondition ? 12 : 0) + (hasContrast ? 11 : 0)));
  return { words, hasMechanism, hasCondition, hasContrast, score };
}

export function ConceptAtelier() {
  const data = useAppData();
  const searchParams = useSearchParams();
  const activeNodeId = useUIStore((state) => state.activeNodeId);
  const setActiveNodeId = useUIStore((state) => state.setActiveNodeId);
  const setActiveQuestion = useUIStore((state) => state.setActiveQuestion);
  const setTutorOpen = useUIStore((state) => state.setTutorOpen);
  const [tab, setTab] = useState<AtelierTab>("intuition");
  const [noteDraftState, setNoteDraftState] = useState<{ key: string; value: string } | null>(null);
  const [feynmanDraft, setFeynmanDraft] = useState<{ nodeId: string; text: string } | null>(null);
  const [feedback, setFeedback] = useState<{ nodeId: string; result: ReturnType<typeof feynmanFeedback> } | null>(null);
  const [formulaDialog, setFormulaDialog] = useState(false);
  const [formulaTitle, setFormulaTitle] = useState("");
  const [formulaLatex, setFormulaLatex] = useState("");
  const [formulaNote, setFormulaNote] = useState("");

  const nodes = useMemo(() => data?.nodes ?? [], [data?.nodes]);
  const topics = useMemo(() => topicNodes(nodes), [nodes]);
  const queryNodeId = searchParams.get("node");

  const node = useMemo<SyllabusNode | null>(() => {
    const candidates = [queryNodeId, activeNodeId];
    for (const candidate of candidates) {
      if (!candidate) continue;
      const found = topics.find((entry) => entry.id === candidate);
      if (found) return found;
    }
    return nextRecommendedNode(nodes) ?? topics[0] ?? null;
  }, [queryNodeId, activeNodeId, topics, nodes]);

  useEffect(() => {
    if (!node) return;
    if (activeNodeId !== node.id) setActiveNodeId(node.id);
    setActiveQuestion(null);
  }, [node, activeNodeId, setActiveNodeId, setActiveQuestion]);

  const notes = useLiveQuery<StudyNote[]>(
    async () => (node ? db.notes.where("nodeId").equals(node.id).toArray() : []),
    [node?.id],
  ) ?? [];
  const savedNote = notes.find((entry) => entry.id === `note_${node?.id}`);
  const savedFeynman = notes.find((entry) => entry.id === `feynman_${node?.id}`);

  const noteKey = node ? `${node.id}:${savedNote?.updatedAt ?? "draft"}` : "none";
  const noteDraft = noteDraftState?.key === noteKey ? noteDraftState.value : (savedNote?.content ?? "");
  const feynmanText = node && feynmanDraft?.nodeId === node.id ? feynmanDraft.text : "";
  const feynmanResult = node && feedback?.nodeId === node.id ? feedback.result : null;

  const linkedFormulas = useMemo(() => {
    if (!data || !node) return [];
    const direct = data.formulas.filter((formula) => formula.nodeId === node.id);
    const section = data.formulas.filter((formula) => formula.sectionId === node.sectionId && formula.nodeId !== node.id);
    return [...direct, ...section];
  }, [data, node]);

  const moduleNode = node?.parentId ? nodes.find((entry) => entry.id === node.parentId) : undefined;
  const lesson = useMemo(
    () => (node ? buildLesson(node, { moduleNode, formulas: data?.formulas ?? [] }) : null),
    [node, moduleNode, data?.formulas],
  );
  const linkedQuestions = useMemo(
    () => (data && node ? data.questions.filter((question) => question.nodeIds.includes(node.id)) : []),
    [data, node],
  );

  if (!data || !node || !lesson) return <div className="shimmer h-96" aria-busy="true" />;

  const mastery = nodeMastery(node);
  const tutorOpen = useUIStore.getState().tutorOpen;

  async function handleMarkLayer(layer: 1 | 2 | 3 | 4 | 5) {
    if (!node) return;
    await markLayerStudied(node.id, layer);
    toast(`Layer ${layer} marked studied`);
  }

  async function handleSaveNote() {
    if (!node) return;
    await saveNote(node.id, noteDraft);
    toast("Lesson note saved");
  }

  async function handleFeynman() {
    if (!node) return;
    const trimmed = feynmanText.trim();
    if (!trimmed) {
      toast("Write a short explanation before submitting");
      return;
    }
    const result = feynmanFeedback(trimmed);
    try {
      await recordFeynmanCheck(node.id, trimmed);
      setFeedback({ nodeId: node.id, result });
      setFeynmanDraft(null);
      toast("Feynman check saved");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save the Feynman check");
    }
  }

  async function handleSaveFormula() {
    if (!node) return;
    if (!formulaTitle.trim() || !formulaLatex.trim()) {
      toast("Give the formula a title and a KaTeX expression");
      return;
    }
    await upsertFormula({
      id: createId("formula"), nodeId: node.id, sectionId: node.sectionId,
      title: formulaTitle.trim(), formulaLatex: formulaLatex.trim(), note: formulaNote.trim(),
    });
    setFormulaDialog(false);
    setFormulaTitle("");
    setFormulaLatex("");
    setFormulaNote("");
    toast("Formula pinned to your sheet");
  }

  return (
    <div className="space-y-5">
      <header className="panel p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{SECTION_TITLE[node.sectionId]} · Concept Atelier</p>
            <h1 className="mt-1 text-[clamp(26px,3.4vw,38px)] leading-[1.08]">{node.title}</h1>
            <p className="mt-2 max-w-[70ch] text-[12.5px] leading-relaxed text-muted">{node.sourceText.slice(0, 260)}{node.sourceText.length > 260 ? "…" : ""}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="badge badge-accent">{mastery}% mastery</span>
              <span className="badge">{node.weightageTier.toLowerCase()} weightage</span>
              <span className="badge">{node.estimatedMinutes} min</span>
              {node.isPoissonCrossTag && <span className="badge badge-amber">Cross-tagged: discrete Poisson</span>}
            </div>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto">
            <select
              className="select !w-full sm:!w-[280px]"
              value={node.id}
              onChange={(event) => setActiveNodeId(event.target.value)}
              aria-label="Choose a micro-topic"
            >
              {SYLLABUS_SECTIONS.map((section) => (
                <optgroup key={section.id} label={`${section.number === "GA" ? "GA" : `Section ${section.number}`} · ${section.title}`}>
                  {topics.filter((topic) => topic.sectionId === section.id).map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.title}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5">
              <button
                className={`button button-sm ${tutorOpen ? "button-secondary" : "button-outline"}`}
                onClick={() => { setActiveNodeId(node.id); setTutorOpen(true); }}
              >
                <Bot size={13} /> Ask Socratic tutor
              </button>
              <Link href={`/practice?node=${encodeURIComponent(node.id)}&mode=UNTIMED`} className="button button-primary button-sm">
                <Target size={13} /> Drill this topic <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-5">
          {node.masteryLayers.map((layer) => {
            const complete = layer.status === "COMPLETE";
            return (
              <button
                key={layer.layer}
                onClick={() => setTab(LAYER_TAB[layer.layer] ?? "intuition")}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${complete ? "border-[color:var(--sage)] bg-[var(--sage-soft)]" : "bg-canvas hover:border-[var(--accent)]"}`}
                aria-label={`Layer ${layer.layer}: ${MASTERY_LAYER_NAMES[layer.layer - 1]}`}
              >
                {complete ? <CheckCircle2 size={15} className="shrink-0 text-[color:var(--sage)]" /> : <Circle size={15} className="shrink-0 text-faint" />}
                <span className="min-w-0">
                  <span className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">Layer {layer.layer}</span>
                  <span className="block truncate text-[11px] font-medium">{MASTERY_LAYER_NAMES[layer.layer - 1]}</span>
                </span>
                <span className="num ml-auto text-[10px] text-muted">{layer.score === null ? "—" : `${layer.score}%`}</span>
              </button>
            );
          })}
        </div>
        <ProgressBar value={mastery} tone={mastery >= 85 ? "sage" : mastery >= 50 ? "accent" : "amber"} className="mt-3" label="Topic mastery" />
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="panel min-w-0 overflow-hidden">
          <div className="flex gap-1 overflow-x-auto border-b px-3 pt-2" role="tablist" aria-label="Lesson layers">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                data-active={tab === id}
                onClick={() => setTab(id)}
                className="tab-underline"
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

          <div className="p-5 md:p-6">
            {tab === "intuition" && (
              <div className="animate-fade space-y-4">
                <p className="eyebrow">Layer 1 · Intuition before notation</p>
                <MathText className="max-w-[72ch] text-[14.5px] leading-[1.8]">{lesson.intuition}</MathText>
                <div className="callout callout-intuition">
                  <p className="text-[11.5px] font-semibold">Mental model checkpoint</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    Before moving to rigor, state in one sentence what question {node.title} answers and one situation where the naive shortcut fails.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="button button-primary button-sm" onClick={() => void handleMarkLayer(1)}>
                    <CheckCircle2 size={13} /> Mark intuition studied
                  </button>
                  <button className="button button-outline button-sm" onClick={() => setTab("rigor")}>Continue to rigor <ArrowRight size={12} /></button>
                </div>
              </div>
            )}

            {tab === "rigor" && (
              <div className="animate-fade space-y-4">
                <p className="eyebrow">Layer 2 · First-principles rigor</p>
                <MathText className="max-w-[72ch] text-[14px] leading-[1.8]">{lesson.rigor}</MathText>
                <div className="flex flex-wrap gap-2">
                  <button className="button button-primary button-sm" onClick={() => void handleMarkLayer(2)}>
                    <CheckCircle2 size={13} /> Mark rigor studied
                  </button>
                  <button className="button button-outline button-sm" onClick={() => setFormulaDialog(true)}><Plus size={13} /> Add formula to topic</button>
                </div>
              </div>
            )}

            {tab === "traps" && (
              <div className="animate-fade space-y-4">
                <p className="eyebrow">Layer 4 · GATE trap callouts</p>
                <div className="space-y-2.5">
                  {lesson.traps.map((trap) => (
                    <div key={trap} className="callout callout-trap text-[12.5px] leading-relaxed">{trap}</div>
                  ))}
                </div>
                {node.examTrapNotes.length > 0 && (
                  <div>
                    <p className="eyebrow mb-2">Exam trap notes</p>
                    <ul className="space-y-1.5 text-[12px] leading-relaxed text-muted">
                      {node.examTrapNotes.map((note) => <li key={note}>· {note}</li>)}
                    </ul>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button className="button button-primary button-sm" onClick={() => void handleMarkLayer(4)}><CheckCircle2 size={13} /> Mark traps reviewed</button>
                  <Link href={`/practice?node=${encodeURIComponent(node.id)}&mode=TRAP_HUNTER`} className="button button-outline button-sm"><ShieldAlert size={13} /> Open Trap Hunter</Link>
                </div>
              </div>
            )}

            {tab === "feynman" && (
              <div className="animate-fade space-y-4">
                <p className="eyebrow">Layer 5 · Feynman check</p>
                <div className="callout callout-amber">
                  <p className="text-[12px] font-semibold">Explain it simply</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{lesson.feynmanPrompt}</p>
                </div>
                {savedFeynman && (
                  <div className="rounded-xl border bg-canvas p-4">
                    <p className="eyebrow">Your latest saved explanation</p>
                    <MathText className="mt-2 text-[12.5px]">{savedFeynman.content}</MathText>
                  </div>
                )}
                <label className="block">
                  <span className="field-label">Write your explanation (2–3 sentences)</span>
                  <textarea
                    className="textarea"
                    rows={4}
                    value={feynmanText}
                    onChange={(event) => setFeynmanDraft({ nodeId: node.id, text: event.target.value })}
                    placeholder="Explain why… without copying the definition."
                  />
                  <span className="field-hint">A useful Feynman answer names the mechanism, a condition, and one contrast or boundary case.</span>
                </label>
                {feynmanResult && (
                  <div className="rounded-xl border bg-canvas p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold">Feedback on your explanation</p>
                      <span className="badge badge-accent">Completeness {feynmanResult.score}%</span>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      {[
                        ["Mechanism / why", feynmanResult.hasMechanism],
                        ["Condition / boundary", feynmanResult.hasCondition],
                        ["Contrast / edge case", feynmanResult.hasContrast],
                      ].map(([label, ok]) => (
                        <div key={label as string} className={`rounded-lg border px-3 py-2 text-[11px] ${ok ? "border-[color:var(--sage)] bg-[var(--sage-soft)]" : "border-[color:var(--amber)] bg-[var(--amber-soft)]"}`}>
                          {ok ? "✓" : "△"} {label}
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-muted">
                      {feynmanResult.words} words. {feynmanResult.hasMechanism && feynmanResult.hasCondition
                        ? "Strong: you named both the cause and the condition it depends on."
                        : "Add a sentence that states what must hold for the claim to be true, and one place the naive intuition fails."}
                    </p>
                  </div>
                )}
                <button className="button button-primary button-sm" onClick={() => void handleFeynman()}><Brain size={13} /> Submit Feynman check</button>
              </div>
            )}

            {tab === "lab" && (
              <div className="animate-fade space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="eyebrow">Interactive visual lab</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">A section-specific sandbox for {SECTION_TITLE[node.sectionId]}. All computation runs in your browser.</p>
                  </div>
                  <Link href="/labs" className="button button-ghost button-sm">All 7 labs <ArrowRight size={12} /></Link>
                </div>
                <SectionLab sectionId={node.sectionId} />
              </div>
            )}

            {tab === "practice" && (
              <div className="animate-fade space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="eyebrow">Layer 3 · Socratic guided practice</p>
                    <h3 className="mt-1 font-serif text-xl">{linkedQuestions.length} linked question{linkedQuestions.length === 1 ? "" : "s"} in the curated bank</h3>
                  </div>
                  <Link href={`/practice?node=${encodeURIComponent(node.id)}&mode=UNTIMED`} className="button button-primary button-sm"><Target size={13} /> Start guided session</Link>
                </div>
                {linkedQuestions.length === 0 ? (
                  <p className="callout text-[12px] text-muted">
                    No curated question is linked to this micro-topic yet. Start a session from the <Link href={`/practice?section=${encodeURIComponent(node.sectionId)}`} className="text-accent underline underline-offset-2">section-wide practice arena</Link>, or generate GATE-calibrated items in Settings with your own AI provider.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {linkedQuestions.map((question) => (
                      <Link
                        key={question.id}
                        href={`/practice?node=${encodeURIComponent(node.id)}&start=${encodeURIComponent(question.id)}`}
                        className="block rounded-xl border bg-canvas p-4 transition-colors hover:border-[var(--accent)]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                          <span className="badge badge-math">{question.type} · {question.marks}m</span>
                          <span className="badge">{question.difficulty.replace("_", " ").toLowerCase()}</span>
                          <span className="badge">{question.source === "AI_SYNTHESIZED" ? "AI-synthesized · unverified" : "Curated seed"}</span>
                        </div>
                        <MathText className="mt-2 text-[12.5px]">{question.stemLatex}</MathText>
                      </Link>
                    ))}
                  </div>
                )}
                <div className="callout callout-intuition text-[11.5px] leading-relaxed text-muted">
                  <Sparkles size={13} className="mr-1.5 inline text-accent" />
                  Inside practice, unlock hints one tier at a time, tag your confidence before submitting, and log the root-cause error category after any miss.
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="panel p-4">
            <p className="eyebrow">Lesson notebook</p>
            <label className="mt-2 block">
              <span className="sr-only">Private note for {node.title}</span>
              <textarea
                className="textarea min-h-[120px] text-[12px]"
                value={noteDraft}
                onChange={(event) => setNoteDraftState({ key: noteKey, value: event.target.value })}
                placeholder="Your own words, examples, open questions…"
              />
            </label>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10px] text-faint">{savedNote ? `Saved ${new Date(savedNote.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "Not saved yet"}</span>
              <button className="button button-primary button-sm" onClick={() => void handleSaveNote()}><Save size={12} /> Save note</button>
            </div>
          </section>

          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Pinned formulas</p>
              <button className="icon-button !h-7 !w-7" onClick={() => setFormulaDialog(true)} aria-label="Add formula"><Plus size={14} /></button>
            </div>
            <div className="mt-2 space-y-2">
              {linkedFormulas.slice(0, 6).map((formula) => (
                <div key={formula.id} className="rounded-lg border bg-canvas p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11.5px] font-semibold">{formula.title}</p>
                    <button
                      className="icon-button !h-6 !w-6"
                      onClick={() => void toggleFormulaPin(formula.id)}
                      aria-label={formula.pinned ? `Unpin ${formula.title}` : `Pin ${formula.title}`}
                      title={formula.pinned ? "Pinned — click to unpin" : "Pin to formula sheet"}
                    >
                      {formula.pinned ? <Pin size={12} className="text-accent" /> : <PinOff size={12} />}
                    </button>
                  </div>
                  <MathText className="mt-1 text-[12px]">{`$$${formula.formulaLatex}$$`}</MathText>
                  {formula.note && <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{formula.note}</p>}
                  {formula.id.startsWith("formula_") && (
                    <button className="mt-1 inline-flex items-center gap-1 text-[10px] text-faint hover:text-[color:var(--danger)]" onClick={() => void deleteFormula(formula.id)}>
                      <Trash2 size={10} /> Remove custom formula
                    </button>
                  )}
                </div>
              ))}
              {!linkedFormulas.length && <p className="text-[11px] text-muted">No formula seeded for this topic yet. Add your own with KaTeX.</p>}
            </div>
            <Link href="/review?tab=formulas" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <NotebookPen size={12} /> Open Formula Bank <ArrowRight size={11} />
            </Link>
          </section>

          <section className="panel p-4">
            <p className="eyebrow">Prerequisites</p>
            {node.prereqIds.length === 0 ? (
              <p className="mt-2 text-[11.5px] text-muted">Entry topic — no prerequisite gate.</p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {node.prereqIds.map((id) => {
                  const prerequisite = nodes.find((entry) => entry.id === id);
                  if (!prerequisite) return null;
                  const value = nodeMastery(prerequisite);
                  return (
                    <button key={id} onClick={() => setActiveNodeId(id)} className="flex w-full items-center justify-between gap-2 rounded-lg border bg-canvas px-2.5 py-2 text-left text-[11px] transition-colors hover:border-[var(--accent)]">
                      <span className="truncate">{prerequisite.title}</span>
                      <span className="num font-mono text-[10px] text-muted">{value}%</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>

      <Dialog open={formulaDialog} onOpenChange={setFormulaDialog}>
        <DialogContent title="Add a formula" description="Stored locally and pinned to your formula sheet. Use KaTeX without surrounding $ delimiters.">
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="field-label">Title</span>
              <input className="input" value={formulaTitle} onChange={(event) => setFormulaTitle(event.target.value)} placeholder="e.g. Poisson PMF" />
            </label>
            <label className="block">
              <span className="field-label">KaTeX expression</span>
              <textarea className="textarea font-mono text-[12px]" rows={3} value={formulaLatex} onChange={(event) => setFormulaLatex(event.target.value)} placeholder="P(X=k)=\frac{\lambda^k e^{-\lambda}}{k!}" />
            </label>
            <label className="block">
              <span className="field-label">When to use it / trap note</span>
              <input className="input" value={formulaNote} onChange={(event) => setFormulaNote(event.target.value)} placeholder="Only for rare independent arrivals over a fixed interval." />
            </label>
            {formulaLatex.trim() && (
              <div className="sunken p-3">
                <p className="eyebrow mb-1">Live preview</p>
                <MathText className="text-[13px]">{`$$${formulaLatex}$$`}</MathText>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button className="button button-ghost button-sm" onClick={() => setFormulaDialog(false)}>Cancel</button>
              <button className="button button-primary button-sm" onClick={() => void handleSaveFormula()}><Plus size={13} /> Pin formula</button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
