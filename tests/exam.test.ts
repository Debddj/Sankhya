import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXAM_DATE,
  EXAM_PATTERN,
  EXAM_SLOTS,
  getCountdown,
  getExamInstant,
  isValidExamDate,
  scoreDiagnostic,
  scoreQuestion,
} from "@/lib/exam";
import { seed } from "@/data/questions/helpers";

const mcq1 = seed({
  id: "t-mcq-1",
  node: "bayes-theorem",
  section: "probability-statistics",
  type: "MCQ",
  marks: 1,
  stem: "1-mark MCQ",
  choices: ["A", "B", "C", "D"],
  answer: "b",
  hints: ["h1", "h2", "h3"],
  explanation: "exp",
});

const mcq2 = seed({
  id: "t-mcq-2",
  node: "bayes-theorem",
  section: "probability-statistics",
  type: "MCQ",
  marks: 2,
  stem: "2-mark MCQ",
  choices: ["A", "B", "C", "D"],
  answer: "c",
  hints: ["h1", "h2", "h3"],
  explanation: "exp",
});

const msq2 = seed({
  id: "t-msq-2",
  node: "svd",
  section: "linear-algebra",
  type: "MSQ",
  marks: 2,
  stem: "2-mark MSQ",
  choices: ["A", "B", "C", "D"],
  answer: ["a", "d"],
  hints: ["h1", "h2", "h3"],
  explanation: "exp",
});

const nat2 = seed({
  id: "t-nat-2",
  node: "taylor-series",
  section: "calculus-optimization",
  type: "NAT",
  marks: 2,
  stem: "2-mark NAT",
  answer: "3.14",
  tolerance: [3.13, 3.15],
  hints: ["h1", "h2", "h3"],
  explanation: "exp",
});

describe("exam facts and date helpers", () => {
  it("exposes GATE 2027 DA constants", () => {
    expect(DEFAULT_EXAM_DATE).toBe("2027-02-14");
    expect(EXAM_SLOTS.DA1.label).toBe("09:30–12:30 IST");
    expect(EXAM_SLOTS.DA2.label).toBe("14:30–17:30 IST");
    expect(EXAM_PATTERN.questions).toBe(65);
    expect(EXAM_PATTERN.marks).toBe(100);
    expect(EXAM_PATTERN.durationMinutes).toBe(180);
    expect(EXAM_PATTERN.generalAptitude).toEqual({ questions: 10, marks: 15 });
    expect(EXAM_PATTERN.coreDa).toEqual({ questions: 55, marks: 85 });
  });

  it("computes IST exam instants for DA1 and DA2", () => {
    const da1 = getExamInstant({ examDate: "2027-02-14", examSlot: "DA1" });
    const da2 = getExamInstant({ examDate: "2027-02-14", examSlot: "DA2" });
    expect(da1.toISOString()).toBe("2027-02-14T04:00:00.000Z");
    expect(da2.toISOString()).toBe("2027-02-14T09:00:00.000Z");
  });

  it("validates calendar dates strictly", () => {
    expect(isValidExamDate("2027-02-14")).toBe(true);
    expect(isValidExamDate("2028-02-29")).toBe(true);
    expect(isValidExamDate("2027-02-29")).toBe(false);
    expect(isValidExamDate("2027-13-01")).toBe(false);
    expect(isValidExamDate("14-02-2027")).toBe(false);
    expect(isValidExamDate("not-a-date")).toBe(false);
  });

  it("computes countdown parts for future and past dates", () => {
    const target = new Date("2027-02-14T04:00:00.000Z");
    const future = getCountdown(target, new Date("2027-02-12T02:58:55.000Z"));
    expect(future.isPast).toBe(false);
    expect(future.days).toBe(2);
    expect(future.hours).toBe(1);
    expect(future.minutes).toBe(1);
    expect(future.seconds).toBe(5);

    const past = getCountdown(target, new Date("2027-02-15T00:00:00.000Z"));
    expect(past.isPast).toBe(true);
    expect(past.days).toBe(0);
    expect(past.hours).toBe(0);
    expect(past.minutes).toBe(0);
    expect(past.seconds).toBe(0);
  });
});

describe("scoreQuestion", () => {
  it("treats missing or empty responses as UNATTEMPTED with zero drag", () => {
    expect(scoreQuestion(mcq1)).toEqual({ status: "UNATTEMPTED", isCorrect: false, marksAwarded: 0, negativeDrag: 0 });
    expect(scoreQuestion(mcq1, { kind: "MCQ", optionId: null }).status).toBe("UNATTEMPTED");
    expect(scoreQuestion(msq2, { kind: "MSQ", optionIds: [] }).status).toBe("UNATTEMPTED");
    expect(scoreQuestion(nat2, { kind: "NAT", value: "   " }).status).toBe("UNATTEMPTED");
    expect(scoreQuestion(mcq1, { kind: "NAT", value: "1" }).status).toBe("UNATTEMPTED");
  });

  it("scores 1-mark and 2-mark MCQ with -1/3 and -2/3 negative marking", () => {
    const correct1 = String(mcq1.correctAnswer);
    const wrongOption1 = mcq1.options.find((option) => option.id !== correct1)!.id;
    expect(scoreQuestion(mcq1, { kind: "MCQ", optionId: correct1 })).toEqual({
      status: "CORRECT", isCorrect: true, marksAwarded: 1, negativeDrag: 0,
    });
    const wrong1 = scoreQuestion(mcq1, { kind: "MCQ", optionId: wrongOption1 });
    expect(wrong1.status).toBe("INCORRECT");
    expect(wrong1.marksAwarded).toBeCloseTo(-1 / 3, 10);
    expect(wrong1.negativeDrag).toBeCloseTo(1 / 3, 10);

    const correct2 = String(mcq2.correctAnswer);
    const wrongOption2 = mcq2.options.find((option) => option.id !== correct2)!.id;
    const wrong2 = scoreQuestion(mcq2, { kind: "MCQ", optionId: wrongOption2 });
    expect(wrong2.marksAwarded).toBeCloseTo(-2 / 3, 10);
    expect(wrong2.negativeDrag).toBeCloseTo(2 / 3, 10);
  });

  it("scores MSQ by exact subset with no partial credit or negative marking", () => {
    const correctMsq = (msq2.correctAnswer as string[]).slice().sort();
    const partialMsq = correctMsq.slice(0, 1);
    const extraOption = msq2.options.find((option) => !correctMsq.includes(option.id))!.id;
    expect(scoreQuestion(msq2, { kind: "MSQ", optionIds: correctMsq.slice().reverse() })).toEqual({
      status: "CORRECT", isCorrect: true, marksAwarded: 2, negativeDrag: 0,
    });
    expect(scoreQuestion(msq2, { kind: "MSQ", optionIds: partialMsq })).toEqual({
      status: "INCORRECT", isCorrect: false, marksAwarded: 0, negativeDrag: 0,
    });
    expect(scoreQuestion(msq2, { kind: "MSQ", optionIds: [...correctMsq, extraOption] })).toEqual({
      status: "INCORRECT", isCorrect: false, marksAwarded: 0, negativeDrag: 0,
    });
    expect(scoreQuestion(msq2, { kind: "MSQ", optionIds: [correctMsq[0]!, correctMsq[0]!] }).isCorrect).toBe(false);
  });

  it("scores NAT inside inclusive [min, max] tolerance with no negative marking", () => {
    expect(scoreQuestion(nat2, { kind: "NAT", value: "3.13" }).isCorrect).toBe(true);
    expect(scoreQuestion(nat2, { kind: "NAT", value: "3.15" }).isCorrect).toBe(true);
    expect(scoreQuestion(nat2, { kind: "NAT", value: "3.142" }).isCorrect).toBe(true);
    expect(scoreQuestion(nat2, { kind: "NAT", value: "3.16" })).toEqual({
      status: "INCORRECT", isCorrect: false, marksAwarded: 0, negativeDrag: 0,
    });
    expect(scoreQuestion(nat2, { kind: "NAT", value: "abc" })).toEqual({
      status: "INCORRECT", isCorrect: false, marksAwarded: 0, negativeDrag: 0,
    });
  });

  it("aggregates diagnostic scores and section percentages", () => {
    const wrongMcq2 = mcq2.options.find((option) => option.id !== String(mcq2.correctAnswer))!.id;
    const result = scoreDiagnostic([mcq1, mcq2, msq2, nat2], {
      "t-mcq-1": { kind: "MCQ", optionId: String(mcq1.correctAnswer) },
      "t-mcq-2": { kind: "MCQ", optionId: wrongMcq2 },
      "t-msq-2": { kind: "MSQ", optionIds: msq2.correctAnswer as string[] },
      "t-nat-2": { kind: "NAT", value: "0" },
    });
    expect(result.maximumScore).toBe(7);
    expect(result.rawScore).toBeCloseTo(2.33, 2);
    expect(result.sectionScores["probability-statistics"]).toBeCloseTo(33.3, 1);
    expect(result.sectionScores["linear-algebra"]).toBe(100);
    expect(result.sectionScores["calculus-optimization"]).toBe(0);
  });
});
