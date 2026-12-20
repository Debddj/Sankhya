import Dexie, { type Table } from "dexie";
import type { AttemptLog, DiagnosticSession, ErrorEntry, FormulaEntry, FSRSCard, KnowledgeDocument, MockSession, Question, SeedMetadata, StudyBlock, StudyNote, SyllabusNode, TutorMessage, UserSettings } from "./types";

export class SankhyaDatabase extends Dexie {
  syllabusNodes!: Table<SyllabusNode, string>;
  questions!: Table<Question, string>;
  attempts!: Table<AttemptLog, string>;
  fsrsCards!: Table<FSRSCard, string>;
  mocks!: Table<MockSession, string>;
  errors!: Table<ErrorEntry, string>;
  studyBlocks!: Table<StudyBlock, string>;
  settings!: Table<UserSettings, string>;
  diagnostics!: Table<DiagnosticSession, string>;
  formulas!: Table<FormulaEntry, string>;
  notes!: Table<StudyNote, string>;
  documents!: Table<KnowledgeDocument, string>;
  tutorMessages!: Table<TutorMessage, string>;
  metadata!: Table<SeedMetadata, string>;

  constructor(name = "sankhya") {
    super(name);
    this.version(1).stores({
      syllabusNodes: "&id,sectionId,kind,parentId,order,baselineScore",
      questions: "&id,sectionId,type,difficulty,source,*nodeIds",
      attempts: "&id,questionId,sessionId,timestamp",
      fsrsCards: "&id,nodeId,dueDate",
      mocks: "&id,startedAt,submittedAt",
      errors: "&id,questionId,attemptId,category,resolved",
      studyBlocks: "&id,status,startedAt",
      settings: "&id",
      diagnostics: "&id,status,startedAt",
      formulas: "&id,nodeId,sectionId,pinned",
      notes: "&id,nodeId",
      documents: "&id,kind,createdAt",
      tutorMessages: "&id,nodeId,createdAt",
      metadata: "&id",
    });
  }
}

export const db = new SankhyaDatabase();
export const tableNames = ["syllabusNodes", "questions", "attempts", "fsrsCards", "mocks", "errors", "studyBlocks", "settings", "diagnostics", "formulas", "notes", "documents", "tutorMessages", "metadata"] as const;
