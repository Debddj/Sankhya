import type { GenerateQuestionsPayload, GenerateQuestionsResult, TutorRequestPayload, TutorResponseMeta } from "./ai-types";

export { isProviderReady } from "./ai-provider";

export async function streamTutor(request: TutorRequestPayload, onChunk: (chunk: string) => void): Promise<{ text: string; meta: TutorResponseMeta }> {
  const response = await fetch("/api/tutor", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail || `Tutor request failed (${response.status}).`);
  }
  const meta: TutorResponseMeta = {
    source: response.headers.get("x-tutor-source") === "provider" ? "provider" : "local",
    fallbackReason: response.headers.get("x-tutor-fallback") ?? undefined,
  };
  if (!response.body) {
    const text = await response.text();
    onChunk(text);
    return { text, meta };
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (chunk) { full += chunk; onChunk(chunk); }
  }
  return { text: full, meta };
}

export async function generateQuestions(request: GenerateQuestionsPayload): Promise<GenerateQuestionsResult> {
  const response = await fetch("/api/generate", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  });
  const payload = await response.json().catch(() => ({} as { error?: string; questions?: GenerateQuestionsResult["questions"]; rejected?: string[] }));
  if (!response.ok) throw new Error(payload.error || `Question generation failed (${response.status}).`);
  return { questions: payload.questions ?? [], rejected: payload.rejected ?? [] };
}
