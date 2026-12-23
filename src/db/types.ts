export const MASTERY_LAYER_NAMES = ["Intuition First","First-Principles Rigor","Socratic Guided Practice","Error-Driven Calibration","Feynman Check"] as const;
export type SectionId = "probability-statistics"|"linear-algebra"|"calculus-optimization"|"programming-dsa"|"database-warehousing"|"machine-learning"|"artificial-intelligence"|"general-aptitude";
export type NodeKind = "section"|"module"|"topic";
export type WeightageTier = "HIGH"|"MEDIUM"|"FOUNDATION";
export type MasteryStatus = "UNSTARTED"|"LEARNING"|"COMPLETE";
export interface MasteryLayerProgress { layer:1|2|3|4|5; status:MasteryStatus; score:number|null; updatedAt:string|null }
export interface SyllabusNode {
 id:string; sectionId:SectionId; kind:NodeKind; title:string; description:string; parentId:string|null; sourceText:string;
 prereqIds:string[]; weightageTier:WeightageTier; estimatedMinutes:number; examTrapNotes:string[]; masteryLayers:MasteryLayerProgress[];
 baselineScore:number|null; baselineSource:"DIAGNOSTIC"|"SELF_RATING"|null; lastAssessedAt:string|null; isPoissonCrossTag?:boolean; crossModuleIds?:string[]; order:number;
}
export interface SyllabusSection { id:SectionId; number:number|"GA"; title:string; shortTitle:string; accent:"math"|"systems"|"ml"|"aptitude" }
export type QuestionType = "MCQ"|"MSQ"|"NAT"; export type Difficulty = "FOUNDATIONAL"|"GATE_STANDARD"|"IITM_BOSS";
export type Confidence = "SURE"|"EDUCATED"|"GUESSING"; export type ErrorCategory = "CONCEPT_GAP"|"CALCULATION_SLIP"|"MISREAD_PROMPT"|"TRAP_OPTION"|"TIME_PRESSURE";
export interface QuestionOption { id:string; textLatex:string; distractorNote:string }
export interface Question {
 id:string; nodeIds:string[]; sectionId:SectionId; gaSubSection?:"VERBAL"|"QUANTITATIVE"|"ANALYTICAL"|"SPATIAL"; type:QuestionType; marks:1|2;
 difficulty:Difficulty; source:"VERIFIED_PYQ"|"AI_SYNTHESIZED"|"CURATED_SEED"; yearMeta?:{year:number;session:string;questionNumber?:number};
 stemLatex:string; codeBlock?:{language:"python"|"sql"|"text";code:string}; options:QuestionOption[]; correctAnswer:string|string[]; natTolerance?:[number,number];
 hintLadder:[string,string,string]; explanationLatex:string; distractorNotes:string[]; verificationStatus:"PROGRAMMATICALLY_VERIFIED"|"MANUALLY_REVIEWED"|"UNVERIFIED";
}
export type UserResponse = {kind:"MCQ";optionId:string|null}|{kind:"MSQ";optionIds:string[]}|{kind:"NAT";value:string};
export interface FSRSCard { id:string; nodeId:string; frontLatex:string; backLatex:string; cardType:"FORMULA"|"THEOREM"|"EDGE_CASE"|"MISSED_QUESTION"; stability:number; difficulty:number; elapsedDays:number; scheduledDays:number; reps:number; lapses:number; dueDate:string; lastReview:string|null }
export interface AttemptLog { id:string; questionId:string; sessionId?:string; userResponse:UserResponse; confidence?:Confidence; isCorrect:boolean; marksAwarded:number; timeSpentSec:number; hintsUsed?:number; errorCategory?:ErrorCategory; timestamp:string }
export type PaletteState = "NOT_VISITED"|"NOT_ANSWERED"|"ANSWERED"|"MARKED_FOR_REVIEW"|"ANSWERED_AND_MARKED_FOR_REVIEW";
export interface MockSession {
 id:string; title:string; mode:"FULL"|"SECTIONAL"|"SPRINT"; slotType:"DA1"|"DA2"; questionIds:string[]; paletteStates:Record<string,PaletteState>;
 startedAt:string; submittedAt:string|null; rawScore:number|null; negativeDrag:number|null; sectionBreakdown:Record<string,{score:number;maximum:number}>;
 durationSec:number; responses:Record<string,UserResponse>; questionTimesSec:Record<string,number>; currentIndex:number;
}
export interface ErrorEntry { id:string; questionId:string; attemptId:string; category:ErrorCategory; reflectionNote:string; resolved:boolean; linkedFsrsCardId:string|null }
export interface StudyBlock { id:string; nodeId:string|null; kind:"POMODORO"|"DEEP_WORK"; targetMinutes:25|90; startedAt:string; accumulatedSec:number; resumedAt:string|null; endedAt:string|null; status:"RUNNING"|"PAUSED"|"COMPLETED" }
export type AIProvider = "NONE"|"GEMINI"|"OPENAI"|"ANTHROPIC"|"OLLAMA";
export interface ProviderConfig { provider:AIProvider; model?:string; endpoint?:string; apiKey?:string }
export interface UserSettings { id:"singleton"; productName:string; examDate:string; examSlot:"DA1"|"DA2"; dailyMinutes:number; planStartDate?:string; providerConfig:ProviderConfig; theme:"DARK"|"LIGHT"|"SYSTEM"; mouseOnlyCalc:boolean; updatedAt:string }
export interface DiagnosticSession { id:string; mode:"QUESTIONS"|"SELF_RATING"; status:"IN_PROGRESS"|"COMPLETED"; questionIds:string[]; responses:Record<string,UserResponse>; questionTimesSec:Record<string,number>; currentIndex:number; startedAt:string; deadlineAt:string|null; completedAt:string|null; rawScore:number|null; maximumScore:number|null; sectionScores:Record<string,number>; selfRatings:Record<string,number> }
export interface FormulaEntry { id:string; nodeId:string; sectionId:SectionId; title:string; formulaLatex:string; note:string; pinned:boolean; updatedAt:string }
export interface StudyNote { id:string; nodeId:string; content:string; updatedAt:string }
export interface KnowledgeDocument { id:string; name:string; kind:"NOTES"|"PYQ"; content:string; metadata:{year?:number;session?:string}; createdAt:string }
export interface TutorMessage { id:string; nodeId:string|null; role:"USER"|"ASSISTANT"; mode:"SOCRATIC"|"PROFESSOR"|"TRAP_HUNTER"|"DRILLMASTER"; content:string; createdAt:string }
export interface SeedMetadata { id:string; value:string }
