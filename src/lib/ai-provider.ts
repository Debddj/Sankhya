import type { AIProvider, ProviderConfig, TutorMessage } from "@/db/types";
import type { TutorContext, TutorNodeContext } from "./ai-types";
import { isAllowedProviderEndpoint } from "./provider-endpoints";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export class ProviderNotConfiguredError extends Error {
  constructor(public provider: string) {
    super(`The ${provider} provider is not configured.`);
    this.name = "ProviderNotConfiguredError";
  }
}

export function isProviderReady(config: ProviderConfig | undefined) {
  if (!config || config.provider === "NONE") return false;
  if (config.provider === "OLLAMA") return !!config.endpoint?.trim();
  return !!config.apiKey?.trim();
}

const MODE_INSTRUCTIONS: Record<TutorMessage["mode"], string> = {
  SOCRATIC: "You are a Socratic GATE DA coach. Ask one crisp diagnostic question at a time. Give only the Tier-1 conceptual hint first. Never reveal the final answer or complete solution unless the student explicitly asks for the worked walkthrough.",
  PROFESSOR: "You are a first-principles professor for GATE DA. Give concise intuition, a clean derivation sketch in KaTeX, explicit assumptions, and one boundary condition. Keep it scannable.",
  TRAP_HUNTER: "You are the GATE Trap Hunter. Interrogate subtle conditions in MSQ/MCQ/NAT questions: quantifiers, strict inequalities, rounding, mutability, nulls, normal forms. Point out the tempting shortcut and why it fails.",
  DRILLMASTER: "You are a rapid revision drillmaster. Respond with short active-recall prompts, crisp definitions, and compact summary cards suitable for the final stretch.",
};

export function buildSystemPrompt(mode: TutorMessage["mode"], context: TutorContext) {
  const state = {
    currentNode: context.node ? { title: context.node.title, description: context.node.description, trapNotes: context.node.examTrapNotes, mastery: context.node.mastery } : null,
    recentErrorTags: context.recentErrorTags ?? [],
    daysRemaining: context.daysRemaining ?? null,
    activeQuestion: context.question ? { type: context.question.type, marks: context.question.marks, stem: context.question.stemLatex, hintTier1: context.question.hintLadder[0] } : null,
  };
  return [
    "You are Sankhya's AI tutor for the GATE 2027 Data Science & AI (DA) examination, local-first study workspace.",
    MODE_INSTRUCTIONS[mode],
    "Formatting: use Markdown with inline $...$ and display $$...$$ KaTeX. Never leave raw LaTeX delimiters unexplained.",
    "Anti-hallucination guardrails: never invent citations or fake official GATE exam labels; if a question is synthetic, say it is GATE-calibrated synthetic practice. If a numerical result depends on computation, show the exact steps. Keep responses under 350 words unless explicitly asked for a full derivation.",
    `Learner state JSON: ${JSON.stringify(state)}`,
  ].join("\n\n");
}

function normalizeEndpoint(provider: AIProvider, endpoint: string | undefined, fallback: string) {
  const value = endpoint?.trim();
  if (!value) return fallback;
  if (!/^https?:\/\//i.test(value)) throw new Error("Endpoint URLs must start with http:// or https://");
  if (!isAllowedProviderEndpoint(provider, value)) {
    throw new Error(
      provider === "OLLAMA"
        ? "Ollama endpoints must point to localhost."
        : `Custom endpoints are not allowed for ${provider}. Use the official API host.`,
    );
  }
  return value.replace(/\/+$/, "");
}

interface ProviderResponse { text: string; provider: string }

export async function generateWithProvider(config: ProviderConfig | undefined, system: string, messages: ChatMessage[]): Promise<ProviderResponse> {
  if (!config || !isProviderReady(config)) throw new ProviderNotConfiguredError(config?.provider ?? "NONE");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  try {
    if (config.provider === "OPENAI") {
      const base = normalizeEndpoint("OPENAI", config.endpoint, "https://api.openai.com/v1");
      const url = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
      const response = await fetch(url, {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey ?? ""}` },
        body: JSON.stringify({
          model: config.model?.trim() || "gpt-4o-mini",
          messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
          temperature: 0.4,
        }),
      });
      if (!response.ok) throw new Error(`OpenAI returned HTTP ${response.status}. Check the model name and API key.`);
      const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error("OpenAI returned an empty response.");
      return { text, provider: "OPENAI" };
    }

    if (config.provider === "ANTHROPIC") {
      const base = normalizeEndpoint("ANTHROPIC", config.endpoint, "https://api.anthropic.com");
      const url = base.endsWith("/v1/messages") ? base : `${base}/v1/messages`;
      const response = await fetch(url, {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json", "x-api-key": config.apiKey ?? "", "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model: config.model?.trim() || "claude-3-5-haiku-latest",
          max_tokens: 1200, system,
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!response.ok) throw new Error(`Anthropic returned HTTP ${response.status}. Check the model name and API key.`);
      const data = await response.json() as { content?: Array<{ type?: string; text?: string }> };
      const text = (data.content ?? []).filter((block) => block.type === "text" && block.text).map((block) => block.text).join("\n").trim();
      if (!text) throw new Error("Anthropic returned an empty response.");
      return { text, provider: "ANTHROPIC" };
    }

    if (config.provider === "GEMINI") {
      const base = normalizeEndpoint("GEMINI", config.endpoint, "https://generativelanguage.googleapis.com/v1beta");
      const model = config.model?.trim() || "gemini-2.0-flash";
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey ?? "")}`;
      const response = await fetch(url, {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: { temperature: 0.4 },
        }),
      });
      if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}. Check the model name and API key.`);
      const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      const text = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
      if (!text) throw new Error("Gemini returned an empty response.");
      return { text, provider: "GEMINI" };
    }

    const base = normalizeEndpoint("OLLAMA", config.endpoint, "http://localhost:11434");
    const url = base.endsWith("/api/chat") ? base : `${base}/api/chat`;
    const response = await fetch(url, {
      method: "POST", signal: controller.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: config.model?.trim() || "llama3.1", stream: false,
        messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
      }),
    });
    if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}. Is the local server running?`);
    const data = await response.json() as { message?: { content?: string } };
    const text = data.message?.content?.trim();
    if (!text) throw new Error("Ollama returned an empty response.");
    return { text, provider: "OLLAMA" };
  } catch (error) {
    if (error instanceof ProviderNotConfiguredError) throw error;
    if (error instanceof Error && error.name === "AbortError") throw new Error("The AI provider timed out after 45 seconds.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function buildQuestionGenerationPrompt(node: TutorNodeContext, difficulty: string, count: number) {
  const system = [
    "You write original, exam-grade GATE 2027 Data Science & AI practice questions.",
    "Return ONLY a JSON array — no prose, no code fences.",
    "Each element must be a complete Question object with this exact shape:",
    `{"id":"ai_1","nodeIds":["${node.id}"],"sectionId":"${node.sectionId ?? ""}","type":"MCQ|MSQ|NAT","marks":1|2,"difficulty":"${difficulty}","source":"AI_SYNTHESIZED","stemLatex":"...","options":[{"id":"a","textLatex":"...","distractorNote":"..."}],"correctAnswer":"a" or ["a","c"] or "numeric string","natTolerance":[min,max] (NAT only),"hintLadder":["cue","nudge","partial step"],"explanationLatex":"...","distractorNotes":["..."],"verificationStatus":"UNVERIFIED"}`,
    "Rules: NAT has no options and needs natTolerance with numeric correctAnswer. MCQ correctAnswer is one option id. MSQ correctAnswer is an array of ids. All math in KaTeX. No yearMeta field. Never claim official PYQ provenance.",
    "Make each stem unambiguous, solvable without a calculator beyond basic arithmetic, and include exactly one correct answer set.",
  ].join("\n");
  const user = `Topic: ${node.title}\nSyllabus description: ${node.description}\nKnown GATE traps: ${node.examTrapNotes.join("; ") || "none recorded"}\nDifficulty: ${difficulty}\nWrite ${count} question${count === 1 ? "" : "s"} as a JSON array.`;
  return { system, user };
}
