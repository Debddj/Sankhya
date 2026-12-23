import { NextResponse } from "next/server";
import { tutorRequestSchema } from "@/lib/ai-schemas";
import { buildSystemPrompt, generateWithProvider, isProviderReady } from "@/lib/ai-provider";
import { rejectUntrustedRequest } from "@/lib/api-guard";
import { localTutorReply } from "@/lib/tutor";
import type { TutorContext } from "@/lib/ai-types";

export const runtime = "nodejs";

function asciiHeader(value: string) {
  return value.replace(/[^\x20-\x7E]/g, " ").slice(0, 240);
}

export async function POST(request: Request) {
  const blocked = rejectUntrustedRequest(request);
  if (blocked) return blocked;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = tutorRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid tutor request.", issues: parsed.error.issues.slice(0, 6).map((issue) => issue.message) },
      { status: 400 },
    );
  }
  const { config, mode, message, history, context } = parsed.data;

  const localAnswer = () => localTutorReply(
    context.node,
    (context.recentErrorTags ?? []).map((category) => ({ category })),
    mode,
    message,
    context.question,
  );

  if (!isProviderReady(config)) {
    return new Response(localAnswer(), {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8", "x-tutor-source": "local", "cache-control": "no-store" },
    });
  }

  try {
    const system = buildSystemPrompt(mode, context as TutorContext);
    const messages = [
      ...history.map((item) => ({
        role: item.role === "USER" ? "user" as const : "assistant" as const,
        content: item.content,
      })),
      { role: "user" as const, content: message },
    ];
    const result = await generateWithProvider(config, system, messages);
    return new Response(result.text, {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8", "x-tutor-source": "provider", "cache-control": "no-store" },
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : "Provider request failed.";
    return new Response(localAnswer(), {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "x-tutor-source": "local",
        "x-tutor-fallback": asciiHeader(reason),
        "cache-control": "no-store",
      },
    });
  }
}
