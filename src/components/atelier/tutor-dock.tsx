"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Bot, Eraser, LoaderCircle, Send, ShieldCheck, Sparkles, Square, WifiOff, X } from "lucide-react";
import { db } from "@/db/database";
import type { TutorMessage } from "@/db/types";
import { useAppData } from "@/hooks/use-app-data";
import { useUIStore } from "@/hooks/use-ui-store";
import { useNow } from "@/hooks/use-now";
import { isProviderReady, streamTutor } from "@/lib/ai-client";
import { TUTOR_MODES, type TutorNodeContext } from "@/lib/ai-types";
import { nodeMastery } from "@/lib/readiness";
import { localTutorReply } from "@/lib/tutor";
import { safeExamInstant } from "@/lib/dashboard";
import { MathText } from "@/components/ui/math-text";
import { createId } from "@/lib/utils";

const QUICK_PROMPTS: Record<TutorMessage["mode"], string[]> = {
  SOCRATIC: ["Give me a Tier-1 hint, not the answer", "Ask me one diagnostic question on this topic", "What is the first step I should recall?"],
  PROFESSOR: ["Derive the core relation from first principles", "Give me a geometric intuition for this", "Which assumption breaks first in an edge case?"],
  TRAP_HUNTER: ["What traps do examiners set here?", "Stress-test this MSQ-style condition", "Which tempting shortcut is wrong, and why?"],
  DRILLMASTER: ["Quiz me with one rapid recall prompt", "Give me a 3-line summary card", "Name the one formula I must not forget"],
};

const clip = (value: string, max: number) => value.slice(0, max);

export function TutorDock() {
  const data = useAppData();
  const activeNodeId = useUIStore((state) => state.activeNodeId);
  const activeQuestion = useUIStore((state) => state.activeQuestion);
  const setTutorOpen = useUIStore((state) => state.setTutorOpen);
  const { now, ready: clockReady } = useNow(30_000);
  const [mode, setMode] = useState<TutorMessage["mode"]>("SOCRATIC");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamed, setStreamed] = useState("");
  const [error, setError] = useState("");
  const [lastSource, setLastSource] = useState<"provider" | "local" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef("");
  const abortRef = useRef(false);

  const messages = useLiveQuery(async () => {
    const all = await db.tutorMessages.toArray();
    return all
      .filter((message) => (message.nodeId ?? null) === (activeNodeId ?? null))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.role === b.role ? 0 : a.role === "USER" ? -1 : 1));
  }, [activeNodeId]) ?? [];

  const node = activeNodeId ? data?.nodes.find((entry) => entry.id === activeNodeId) : undefined;
  const providerReady = isProviderReady(data?.settings?.providerConfig);
  const daysRemaining = useMemo(() => {
    if (!data?.settings || !clockReady) return undefined;
    const exam = safeExamInstant(data.settings);
    return Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / 86_400_000));
  }, [data?.settings, now, clockReady]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages.length, streamed, sending]);

  const buildNodeContext = (): TutorNodeContext | undefined => node
    ? {
      id: clip(node.id, 120),
      title: clip(node.title, 200),
      description: clip(node.description, 1200),
      examTrapNotes: node.examTrapNotes.slice(0, 12).map((note) => clip(note, 500)),
      sectionId: clip(node.sectionId, 80),
      mastery: nodeMastery(node),
    }
    : undefined;

  async function send(text: string) {
    const prompt = text.trim();
    if (!prompt || sending) return;
    setError("");
    abortRef.current = false;
    setInput("");
    const nodeId = activeNodeId ?? null;
    const stamp = new Date().toISOString();
    const userMessage: TutorMessage = {
      id: createId("msg"), nodeId, role: "USER", mode, content: prompt, createdAt: stamp,
    };
    await db.tutorMessages.put(userMessage);

    const errors = data?.errors ?? [];
    const nodeContext = buildNodeContext();
    const questionContext = activeQuestion
      ? {
        ...activeQuestion,
        stemLatex: clip(activeQuestion.stemLatex, 3000),
        hintLadder: activeQuestion.hintLadder.map((hint) => clip(hint, 800)) as [string, string, string],
        explanationLatex: activeQuestion.explanationLatex ? clip(activeQuestion.explanationLatex, 3000) : undefined,
      }
      : undefined;

    setSending(true);
    streamRef.current = "";
    setStreamed("");
    let reply = "";
    let source: "provider" | "local" = "local";

    try {
      const history = messages
        .slice(-10)
        .map((message) => ({ role: message.role === "USER" ? "USER" as const : "ASSISTANT" as const, content: clip(message.content, 4000) }));
      const { text: fullText, meta } = await streamTutor({
        config: data?.settings?.providerConfig ?? { provider: "NONE" },
        mode,
        message: clip(prompt, 6000),
        history,
        context: {
          node: nodeContext,
          recentErrorTags: Array.from(new Set(errors.slice(-24).map((entry) => entry.category))).slice(0, 30),
          daysRemaining,
          question: questionContext,
        },
      }, (chunk) => {
        if (abortRef.current) return;
        streamRef.current += chunk;
        setStreamed(streamRef.current);
      });
      reply = fullText;
      source = meta.source;
    } catch {
      source = "local";
      reply = localTutorReply(
        nodeContext,
        errors.map((entry) => ({ category: entry.category })),
        mode,
        prompt,
        questionContext,
      );
      setStreamed(reply);
    }

    const assistantMessage: TutorMessage = {
      id: createId("msg"), nodeId, role: "ASSISTANT", mode, content: reply,
      createdAt: new Date().toISOString(),
    };
    await db.tutorMessages.put(assistantMessage);
    setLastSource(source);
    setSending(false);
    setStreamed("");
    streamRef.current = "";
  }

  async function clearThread() {
    await db.tutorMessages.filter((message) => (message.nodeId ?? null) === (activeNodeId ?? null)).delete();
    setStreamed("");
    setError("");
    setLastSource(null);
  }

  function stop() {
    abortRef.current = true;
    if (!sending) return;
    const partial = streamRef.current.trim();
    setSending(false);
    setStreamed("");
    if (partial) {
      void db.tutorMessages.put({
        id: createId("msg"), nodeId: activeNodeId ?? null, role: "ASSISTANT", mode,
        content: `${partial}\n\n_(stopped)_`, createdAt: new Date().toISOString(),
      });
    }
  }

  const activeMode = TUTOR_MODES.find((entry) => entry.id === mode) ?? TUTOR_MODES[0]!;

  return (
    <aside
      className="no-print fixed inset-y-0 right-0 z-40 flex w-[min(390px,100vw)] flex-col border-l bg-surface shadow-2xl lg:sticky lg:top-16 lg:z-20 lg:h-[calc(100vh-64px)] lg:w-[372px] lg:shrink-0 lg:shadow-none"
      aria-label="AI tutor"
    >
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent-soft)] text-accent"><Bot size={16} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold">Socratic Tutor</p>
          <p className="truncate text-[10px] text-muted">{node ? `Context · ${node.title}` : "General GATE DA workspace"}</p>
        </div>
        <button className="icon-button" onClick={clearThread} aria-label="Clear this conversation" title="Clear thread"><Eraser size={15} /></button>
        <button className="icon-button lg:hidden" onClick={() => setTutorOpen(false)} aria-label="Close tutor"><X size={17} /></button>
      </div>

      <div className="border-b px-3 py-2.5">
        <div className="grid grid-cols-2 gap-1" role="tablist" aria-label="Tutor mode">
          {TUTOR_MODES.map((entry) => (
            <button
              key={entry.id}
              role="tab"
              aria-selected={mode === entry.id}
              title={entry.blurb}
              onClick={() => setMode(entry.id)}
              className={`rounded-lg px-2.5 py-2 text-left text-[10.5px] font-semibold leading-tight transition-colors ${mode === entry.id ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:bg-elevated hover:text-ink"}`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted">{activeMode.blurb}</p>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && !sending && (
          <div className="rounded-xl border bg-canvas p-4">
            <p className="eyebrow">No spoilers unless you ask</p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              I can see your current concept{node ? `, ${node.title},` : ""} your error tags and the days left. Ask for a hint, a derivation, or a trap check.
            </p>
            <div className="mt-3 flex flex-col gap-1.5">
              {QUICK_PROMPTS[mode].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => void send(prompt)}
                  className="flex items-start gap-2 rounded-lg border bg-surface px-3 py-2 text-left text-[11px] text-ink transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <Sparkles size={12} className="mt-0.5 shrink-0 text-accent" />
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} className={`flex ${message.role === "USER" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs ${
              message.role === "USER"
                ? "rounded-br-md bg-[var(--ink)] text-[color:var(--canvas)]"
                : "rounded-bl-md border bg-canvas"
            }`}>
              {message.role === "USER"
                ? <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
                : <MathText className="text-xs">{message.content}</MathText>}
              {message.role === "ASSISTANT" && (
                <p className="mt-2 border-t pt-1.5 text-[9px] uppercase tracking-wider text-faint">{message.mode.replace("_", " ").toLowerCase()}</p>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="max-w-[92%] rounded-2xl rounded-bl-md border bg-canvas px-3.5 py-2.5 text-xs">
              {streamed
                ? <MathText className="text-xs">{`${streamed}\n\n▍`}</MathText>
                : <p className="flex items-center gap-2 text-muted"><LoaderCircle size={13} className="animate-spin" /> Thinking through your learner state…</p>}
            </div>
          </div>
        )}

        {error && <p role="alert" className="rounded-lg border border-[color:var(--danger)] bg-[var(--danger-soft)] px-3 py-2 text-[11px] text-[color:var(--danger)]">{error}</p>}
      </div>

      <div className="border-t px-3 pb-3 pt-2.5">
        {lastSource && (
          <p className="mb-2 flex items-center gap-1.5 text-[9.5px] text-faint">
            {lastSource === "provider"
              ? <><ShieldCheck size={11} className="text-sage" /> Answered by your configured AI provider</>
              : <><WifiOff size={11} /> Answered on-device with the local Socratic engine</>}
          </p>
        )}
        <form
          className="rounded-xl border bg-canvas p-2 focus-within:border-[var(--accent)]"
          onSubmit={(event) => { event.preventDefault(); void send(input); }}
        >
          <label htmlFor="tutor-input" className="sr-only">Message the tutor</label>
          <textarea
            id="tutor-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            maxLength={4000}
            placeholder={`Ask as ${activeMode.label}…`}
            className="w-full resize-none bg-transparent px-1.5 py-1 text-xs outline-none placeholder:text-faint"
            disabled={sending}
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="hidden items-center gap-1 text-[9.5px] text-faint sm:flex">
              {providerReady ? "Provider connected" : <>No API key? <Link href="/settings" className="text-accent underline underline-offset-2">Connect a provider</Link></>}
            </span>
            {sending ? (
              <button type="button" className="button button-outline button-sm ml-auto" onClick={stop}>
                <Square size={11} /> Stop
              </button>
            ) : (
              <button type="submit" className="button button-primary button-sm ml-auto" disabled={!input.trim()}>
                <Send size={12} /> Send
              </button>
            )}
          </div>
        </form>
        <p className="mt-2 text-center text-[9px] leading-relaxed text-faint">
          Verify numerical steps. AI answers can be wrong; your notes and progress never leave this browser.
        </p>
      </div>
    </aside>
  );
}
