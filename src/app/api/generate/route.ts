import { NextResponse } from "next/server";
import type { SectionId } from "@/db/types";
import { generatedQuestionSchema, generateRequestSchema, extractJson, toGeneratedQuestionArray } from "@/lib/ai-schemas";
import { buildQuestionGenerationPrompt, generateWithProvider, isProviderReady } from "@/lib/ai-provider";
import { questionSchema } from "@/db/schemas";
import { rejectUntrustedRequest } from "@/lib/api-guard";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { shuffleDeterministic } from "@/lib/utils";

export const runtime = "nodejs";

const SECTION_IDS = new Set(SYLLABUS_SECTIONS.map((section) => section.id));

export async function POST(request: Request) {
  const blocked = rejectUntrustedRequest(request);
  if (blocked) return blocked;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = generateRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid generation request." }, { status: 400 });
  }
  const { config, node, difficulty, count } = parsed.data;

  if (!isProviderReady(config)) {
    return NextResponse.json(
      { error: "No AI provider is configured. Add a BYOK provider in Settings, or keep practising with the curated bank." },
      { status: 400 },
    );
  }

  const sectionId: SectionId = node.sectionId && SECTION_IDS.has(node.sectionId as SectionId) ? (node.sectionId as SectionId) : "probability-statistics";
  const fallbackSection = SYLLABUS_SECTIONS.find((section) => section.id === sectionId) ?? SYLLABUS_SECTIONS[0]!;

  try {
    const { system, user } = buildQuestionGenerationPrompt(
      { id: node.id, title: node.title, description: node.description, examTrapNotes: node.examTrapNotes, sectionId: fallbackSection.id },
      difficulty,
      count,
    );
    const result = await generateWithProvider(config, system, [{ role: "user", content: user }]);
    const json = extractJson(result.text);
    const rawItems = toGeneratedQuestionArray(json).slice(0, 8);
    if (!rawItems.length) throw new Error("The model returned no questions.");

    const accepted = [];
    const rejected: string[] = [];
    for (const [index, raw] of rawItems.entries()) {
      const generated = generatedQuestionSchema.safeParse(raw);
      if (!generated.success) {
        rejected.push(`Question ${index + 1}: invalid shape.`);
        continue;
      }
      const item = generated.data;
      const candidate = {
        id: `ai_${Date.now().toString(36)}_${index}_${Math.floor(Math.random() * 1e6).toString(36)}`,
        nodeIds: [node.id],
        sectionId,
        type: item.type,
        marks: item.marks,
        difficulty,
        source: "AI_SYNTHESIZED" as const,
        stemLatex: item.stemLatex,
        options: item.type === "NAT" ? [] : item.options.map((option) => ({
          id: option.id.slice(0, 2).toLowerCase(),
          textLatex: option.textLatex,
          distractorNote: option.distractorNote,
        })),
        correctAnswer: item.correctAnswer,
        natTolerance: item.natTolerance,
        hintLadder: item.hintLadder,
        explanationLatex: item.explanationLatex,
        distractorNotes: item.distractorNotes,
        verificationStatus: "UNVERIFIED" as const,
      };
      const validated = questionSchema.safeParse(candidate);
      if (!validated.success) {
        rejected.push(`Question ${index + 1}: ${validated.error.issues[0]?.message ?? "failed validation"}.`);
        continue;
      }
      accepted.push(validated.data as typeof candidate);
    }

    if (!accepted.length) {
      return NextResponse.json(
        { error: "The model's questions failed strict schema validation. Nothing was saved.", rejected: rejected.slice(0, 5) },
        { status: 502 },
      );
    }
    const limited = shuffleDeterministic(accepted, 5).slice(0, count);
    return NextResponse.json({ questions: limited, rejected: rejected.slice(0, 5) });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Question generation failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
