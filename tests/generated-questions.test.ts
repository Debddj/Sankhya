import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as generatePost } from "@/app/api/generate/route";
import { db, tableNames } from "@/db/database";
import type { Question } from "@/db/types";
import { deleteGeneratedQuestion, saveGeneratedQuestions } from "@/lib/generated-questions";

function aiQuestion(id: string): Question {
  return {
    id,
    nodeIds: ["bayes-theorem"],
    sectionId: "probability-statistics",
    type: "MCQ",
    marks: 1,
    difficulty: "GATE_STANDARD",
    source: "AI_SYNTHESIZED",
    stemLatex: "What is $P(A\\mid B)$ when $P(A\\cap B)=0.2$ and $P(B)=0.4$?",
    options: [
      { id: "a", textLatex: "0.5", distractorNote: "Correct ratio." },
      { id: "b", textLatex: "0.8", distractorNote: "Wrong ratio." },
      { id: "c", textLatex: "0.2", distractorNote: "Joint confused with conditional." },
      { id: "d", textLatex: "0.1", distractorNote: "Arithmetic slip." },
    ],
    correctAnswer: "a",
    hintLadder: ["Condition on B.", "Divide joint by P(B).", "Compute 0.2 / 0.4."],
    explanationLatex: "$P(A\\mid B)=0.2/0.4=0.5$.",
    distractorNotes: ["0.8 is the union only if disjoint; here it is not the conditional."],
    verificationStatus: "UNVERIFIED",
  };
}

function rawCandidate(index: number, answer = "a") {
  return {
    type: "MCQ",
    marks: 1,
    stemLatex: `Generated question ${index}: find $P(A\\mid B)$ when $P(A\\cap B)=0.2$ and $P(B)=0.4$.`,
    options: [
      { id: "a", textLatex: "0.5", distractorNote: "Correct." },
      { id: "b", textLatex: "0.8", distractorNote: "Wrong." },
      { id: "c", textLatex: "0.2", distractorNote: "Wrong." },
      { id: "d", textLatex: "0.1", distractorNote: "Wrong." },
    ],
    correctAnswer: answer,
    hintLadder: ["Condition on B.", "Divide joint by P(B).", "Compute 0.2 / 0.4."],
    explanationLatex: "$P(A\\mid B)=0.2/0.4=0.5$.",
    distractorNotes: [],
  };
}

beforeEach(async () => {
  await db.transaction("rw", tableNames.map((name) => db.table(name)), async () => {
    for (const name of tableNames) await db.table(name).clear();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AI-generated question persistence", () => {
  it("saves validated AI questions and only deletes generated ones", async () => {
    const saved = await saveGeneratedQuestions([aiQuestion("ai_saved_1")]);
    expect(saved).toHaveLength(1);
    expect((await db.questions.get("ai_saved_1"))?.source).toBe("AI_SYNTHESIZED");
    expect((await db.questions.get("ai_saved_1"))?.verificationStatus).toBe("UNVERIFIED");

    const curated: Question = { ...aiQuestion("curated_keep"), id: "curated_keep", source: "CURATED_SEED", verificationStatus: "MANUALLY_REVIEWED" };
    await db.questions.put(curated);
    await deleteGeneratedQuestion("ai_saved_1");
    await deleteGeneratedQuestion("curated_keep");
    expect(await db.questions.get("ai_saved_1")).toBeUndefined();
    expect(await db.questions.get("curated_keep")).toBeDefined();
  });

  it("rejects unlabelled, invalid, duplicate, or empty batches without partial writes", async () => {
    await expect(saveGeneratedQuestions([])).rejects.toThrow(/no generated questions/i);
    await expect(saveGeneratedQuestions([{ ...aiQuestion("ai_bad_label"), source: "CURATED_SEED" }])).rejects.toThrow(/AI-synthesized/i);
    await expect(saveGeneratedQuestions([{ ...aiQuestion("ai_bad"), correctAnswer: "z" }])).rejects.toThrow(/failed validation/i);
    await expect(saveGeneratedQuestions([aiQuestion("ai_batch"), aiQuestion("ai_batch")])).rejects.toThrow(/duplicate/i);
    expect(await db.questions.count()).toBe(0);
  });
});

describe("POST /api/generate", () => {
  it("returns validated candidates, reports rejected rows, and enforces count", async () => {
    const modelOutput = [
      rawCandidate(1, "a"),
      rawCandidate(2, "z"),
      rawCandidate(3, "a"),
      { type: "MCQ", marks: 1 },
    ];
    const fetchStub = vi.fn(async () => new Response(JSON.stringify({
      message: { content: JSON.stringify(modelOutput) },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchStub);

    const response = await generatePost(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        config: { provider: "OLLAMA", endpoint: "http://localhost:11434", model: "llama3.1" },
        node: { id: "bayes-theorem", title: "Bayes' theorem", description: "Reverse conditioning.", examTrapNotes: ["Base rate neglect."], sectionId: "probability-statistics" },
        difficulty: "GATE_STANDARD",
        count: 2,
      }),
    }));

    expect(response.status).toBe(200);
    const payload = await response.json() as { questions: Question[]; rejected: string[] };
    expect(payload.questions).toHaveLength(2);
    expect(payload.rejected).toHaveLength(2);
    expect(payload.rejected.some((reason) => /unknown answer option/i.test(reason))).toBe(true);
    expect(payload.rejected.some((reason) => /invalid shape/i.test(reason))).toBe(true);
    for (const question of payload.questions) {
      expect(question.source).toBe("AI_SYNTHESIZED");
      expect(question.verificationStatus).toBe("UNVERIFIED");
      expect(question.nodeIds).toEqual(["bayes-theorem"]);
      expect(question.difficulty).toBe("GATE_STANDARD");
    }
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it("fails closed when every generated candidate is rejected", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      message: { content: JSON.stringify([rawCandidate(1, "z")]) },
    }), { status: 200, headers: { "content-type": "application/json" } })));

    const response = await generatePost(new Request("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        config: { provider: "OLLAMA", endpoint: "http://localhost:11434" },
        node: { id: "bayes-theorem", title: "Bayes' theorem", description: "Reverse conditioning.", examTrapNotes: [] },
        difficulty: "FOUNDATIONAL",
        count: 2,
      }),
    }));
    expect(response.status).toBe(502);
    const payload = await response.json() as { error: string; rejected?: string[] };
    expect(payload.error).toMatch(/failed strict schema validation/i);
    expect(payload.rejected?.length).toBeGreaterThan(0);
  });
});
