"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle, CheckCircle2, LoaderCircle, Save, Settings, Sparkles, XCircle,
} from "lucide-react";
import type { Difficulty, ProviderConfig, SyllabusNode } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { generateQuestions, isProviderReady } from "@/lib/ai-client";
import type { GenerateQuestionsResult } from "@/lib/ai-types";
import { saveGeneratedQuestions } from "@/lib/generated-questions";
import { QUESTION_TYPE_LABEL, SECTION_TITLE } from "@/lib/presentation";
import { MathText } from "@/components/ui/math-text";
import { toast } from "@/components/ui/toast";

interface QuestionGeneratorProps {
  providerConfig: ProviderConfig;
  topics: SyllabusNode[];
  defaultNodeId?: string;
}

export function QuestionGenerator({ providerConfig, topics, defaultNodeId }: QuestionGeneratorProps) {
  const initialNodeId = useMemo(() => {
    if (defaultNodeId && topics.some((topic) => topic.id === defaultNodeId)) return defaultNodeId;
    return topics[0]?.id ?? "";
  }, [defaultNodeId, topics]);
  const [nodeId, setNodeId] = useState(initialNodeId);
  const [difficulty, setDifficulty] = useState<Difficulty>("GATE_STANDARD");
  const [count, setCount] = useState(3);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateQuestionsResult | null>(null);
  const [savedCount, setSavedCount] = useState(0);

  const ready = isProviderReady(providerConfig);
  const selectedTopic = topics.find((topic) => topic.id === nodeId) ?? topics[0];

  async function handleGenerate() {
    if (!selectedTopic || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setSavedCount(0);
    try {
      const generated = await generateQuestions({
        config: providerConfig,
        node: {
          id: selectedTopic.id,
          title: selectedTopic.title,
          description: selectedTopic.description,
          examTrapNotes: selectedTopic.examTrapNotes,
          sectionId: selectedTopic.sectionId,
        },
        difficulty,
        count,
      });
      setResult(generated);
      if (generated.questions.length) {
        toast(`Generated ${generated.questions.length} candidate question${generated.questions.length === 1 ? "" : "s"} for review.`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Question generation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!result?.questions.length || saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveGeneratedQuestions(result.questions);
      setSavedCount(saved.length);
      toast(`Saved ${saved.length} generated question${saved.length === 1 ? "" : "s"} to the local bank.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save generated questions.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel p-5" aria-label="AI question generator">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Question studio · AI-assisted expansion</p>
          <h2 className="mt-1 font-serif text-xl">Generate GATE-calibrated practice for a weak topic.</h2>
          <p className="mt-1 max-w-[68ch] text-[11.5px] leading-relaxed text-muted">
            Uses your configured BYOK provider. Candidates are schema-validated on the server, shown for review, and stored locally as
            <span className="font-semibold text-ink"> unverified AI-synthesized</span> questions. Nothing is saved until you approve it.
          </p>
        </div>
        <span className="badge badge-accent"><Sparkles size={11} /> {ready ? "Provider ready" : "Provider not configured"}</span>
      </div>

      {!ready ? (
        <div className="callout callout-amber mt-4 flex flex-wrap items-center justify-between gap-3 text-[11.5px] leading-relaxed">
          <span className="flex items-start gap-2">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            Connect a provider in Settings to generate new questions. Curated practice stays available fully offline.
          </span>
          <Link href="/settings" className="button button-outline button-sm"><Settings size={12} /> Open settings</Link>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block xl:col-span-2">
              <span className="field-label">Target micro-topic</span>
              <select className="select" value={nodeId} onChange={(event) => setNodeId(event.target.value)}>
                {SYLLABUS_SECTIONS.map((section) => {
                  const sectionTopics = topics.filter((topic) => topic.sectionId === section.id);
                  if (!sectionTopics.length) return null;
                  return (
                    <optgroup key={section.id} label={section.shortTitle}>
                      {sectionTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
                    </optgroup>
                  );
                })}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Difficulty</span>
              <select className="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
                <option value="FOUNDATIONAL">Foundational</option>
                <option value="GATE_STANDARD">GATE standard</option>
                <option value="IITM_BOSS">IITM boss</option>
              </select>
            </label>
            <label className="block">
              <span className="field-label">How many</span>
              <select className="select" value={count} onChange={(event) => setCount(Number(event.target.value))}>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} question{value === 1 ? "" : "s"}</option>)}
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-[11px] text-muted">
              {selectedTopic
                ? `Topic: ${selectedTopic.title} · ${SECTION_TITLE[selectedTopic.sectionId]}`
                : "Select a topic to begin."}
            </p>
            <button className="button button-primary" onClick={() => void handleGenerate()} disabled={!selectedTopic || busy}>
              {busy ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {busy ? "Generating…" : "Generate questions"}
            </button>
          </div>

          {error && (
            <div className="callout mt-4 flex items-start gap-2 border-[color:var(--danger)] text-[11.5px] leading-relaxed" role="alert">
              <XCircle size={14} className="mt-0.5 shrink-0 text-[color:var(--danger)]" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold">
                  {result.questions.length} validated candidate{result.questions.length === 1 ? "" : "s"}
                  {result.rejected.length ? ` · ${result.rejected.length} rejected` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button className="button button-outline button-sm" onClick={() => setResult(null)} disabled={saving}>Discard</button>
                  <button
                    className="button button-primary button-sm"
                    onClick={() => void handleSave()}
                    disabled={!result.questions.length || saving || savedCount > 0}
                  >
                    {saving ? <LoaderCircle size={13} className="animate-spin" /> : savedCount > 0 ? <CheckCircle2 size={13} /> : <Save size={13} />}
                    {savedCount > 0 ? `Saved ${savedCount}` : "Save all to question bank"}
                  </button>
                </div>
              </div>

              {result.rejected.length > 0 && (
                <ul className="sunken space-y-1 px-4 py-3 text-[11px] leading-relaxed text-muted">
                  {result.rejected.map((reason) => <li key={reason}>· {reason}</li>)}
                </ul>
              )}

              {result.questions.map((question) => {
                const answers = Array.isArray(question.correctAnswer) ? question.correctAnswer : [question.correctAnswer];
                return (
                  <article key={question.id} className="sunken space-y-3 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge badge-accent">{QUESTION_TYPE_LABEL[question.type]}</span>
                      <span className="badge">{question.marks} mark{question.marks === 1 ? "" : "s"}</span>
                      <span className="badge badge-math">AI-synthesized · unverified</span>
                      <span className="text-[10px] text-faint">{SECTION_TITLE[question.sectionId]}</span>
                    </div>
                    <MathText className="text-[12.5px]">{question.stemLatex}</MathText>
                    {question.options.length > 0 && (
                      <ul className="grid gap-1.5 sm:grid-cols-2">
                        {question.options.map((option) => (
                          <li key={option.id} className={`rounded-md border px-2.5 py-2 text-[11.5px] ${answers.includes(option.id) ? "border-[color:var(--sage)] bg-[var(--sage-soft)]" : "bg-surface"}`}>
                            <span className="font-mono font-semibold">{option.id.toUpperCase()}.</span>{" "}
                            <MathText className="inline text-[11.5px]">{option.textLatex}</MathText>
                          </li>
                        ))}
                      </ul>
                    )}
                    {question.type === "NAT" && (
                      <p className="text-[11.5px]"><span className="font-semibold">Answer:</span> {String(question.correctAnswer)}
                        {question.natTolerance ? ` (tolerance ${question.natTolerance[0]} to ${question.natTolerance[1]})` : ""}
                      </p>
                    )}
                    <p className="text-[11.5px] leading-relaxed"><span className="font-semibold">Why:</span>{" "}
                      <MathText className="inline text-[11.5px] text-muted">{question.explanationLatex}</MathText>
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
