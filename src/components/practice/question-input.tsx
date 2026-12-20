"use client";
import { CheckCircle2, Circle, Square } from "lucide-react";
import type { Question, UserResponse } from "@/db/types";
import { MathText } from "@/components/ui/math-text";
import { provenanceLabel } from "@/lib/practice";

export function emptyResponse(question: Question): UserResponse {
  if (question.type === "MCQ") return { kind: "MCQ", optionId: null };
  if (question.type === "MSQ") return { kind: "MSQ", optionIds: [] };
  return { kind: "NAT", value: "" };
}

export function hasResponse(question: Question, response?: UserResponse) {
  if (!response) return false;
  if (question.type === "MCQ") return response.kind === "MCQ" && !!response.optionId;
  if (question.type === "MSQ") return response.kind === "MSQ" && response.optionIds.length > 0;
  return response.kind === "NAT" && response.value.trim().length > 0;
}

export function QuestionMeta({ question }: { question: Question }) {
  const tone = question.source === "VERIFIED_PYQ" ? "badge-sage" : question.source === "AI_SYNTHESIZED" ? "badge-amber" : "badge-accent";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="badge badge-math">{question.type} · {question.marks} mark{question.marks === 1 ? "" : "s"}</span>
      <span className="badge">{question.difficulty.replace("_", " ").toLowerCase()}</span>
      <span className={`badge ${tone}`}>{provenanceLabel(question)}</span>
    </div>
  );
}

export function QuestionStem({ question }: { question: Question }) {
  return (
    <div className="min-w-0">
      <MathText className="text-[14px] leading-relaxed">{question.stemLatex}</MathText>
      {question.codeBlock && (
        <div className="mt-3">
          <p className="eyebrow mb-1.5">{question.codeBlock.language}</p>
          <pre className="code-block"><code>{question.codeBlock.code}</code></pre>
        </div>
      )}
    </div>
  );
}

interface QuestionInputProps {
  question: Question;
  response?: UserResponse;
  onChange: (response: UserResponse) => void;
  reveal?: boolean;
  disabled?: boolean;
}

export function QuestionInput({ question, response, onChange, reveal = false, disabled = false }: QuestionInputProps) {
  if (question.type === "NAT") {
    const value = response?.kind === "NAT" ? response.value : "";
    return (
      <div className="mt-5">
        <label htmlFor={`nat-${question.id}`} className="field-label">Numerical Answer Type · no negative marking</label>
        <input
          id={`nat-${question.id}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          disabled={disabled || reveal}
          onChange={(event) => onChange({ kind: "NAT", value: event.target.value.replace(/[^0-9eE+\-.]/g, "") })}
          placeholder="Enter numeric value"
          className="input num max-w-[260px] font-mono text-base"
        />
        <p className="field-hint">Use a decimal value inside the tolerance window; no negative marking for NAT.</p>
      </div>
    );
  }

  const answerIds = new Set((Array.isArray(question.correctAnswer) ? question.correctAnswer : [question.correctAnswer]).map(String));
  const selectedIds = question.type === "MCQ"
    ? (response?.kind === "MCQ" && response.optionId ? [response.optionId] : [])
    : (response?.kind === "MSQ" ? response.optionIds : []);

  function toggle(optionId: string) {
    if (question.type === "MCQ") {
      onChange({ kind: "MCQ", optionId });
      return;
    }
    const next = selectedIds.includes(optionId) ? selectedIds.filter((id) => id !== optionId) : [...selectedIds, optionId];
    onChange({ kind: "MSQ", optionIds: next });
  }

  return (
    <div className="mt-5 space-y-2" role={question.type === "MCQ" ? "radiogroup" : "group"} aria-label="Answer options">
      {question.type === "MSQ" && (
        <p className="text-[11px] text-muted">MSQ · select all that apply · exact subset, no partial credit, no negative marking.</p>
      )}
      {question.options.map((option) => {
        const selected = selectedIds.includes(option.id);
        const isCorrectOption = answerIds.has(option.id);
        let state: "correct" | "wrong" | undefined;
        if (reveal) {
          if (selected && isCorrectOption) state = "correct";
          else if (selected && !isCorrectOption) state = "wrong";
          else if (!selected && isCorrectOption) state = "correct";
        }
        return (
          <button
            key={option.id}
            type="button"
            role={question.type === "MCQ" ? "radio" : "checkbox"}
            aria-checked={selected}
            disabled={disabled || reveal}
            data-selected={selected}
            data-state={state}
            onClick={() => toggle(option.id)}
            className="option-card"
          >
            <span className="option-id">{option.id.toUpperCase()}</span>
            <MathText className="min-w-0 flex-1 text-[13px] leading-relaxed">{option.textLatex}</MathText>
            <span className="mt-0.5 shrink-0 text-muted">
              {question.type === "MCQ"
                ? selected ? <CheckCircle2 size={16} /> : <Circle size={16} />
                : selected ? <CheckCircle2 size={16} /> : <Square size={16} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
