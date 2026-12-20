import type { SyllabusSection, WeightageTier } from "@/db/types";

export interface TopicSeed {
  id: string;
  title: string;
  prereqIds?: string[];
  weightageTier?: WeightageTier;
  estimatedMinutes?: number;
  examTrapNotes?: string[];
  isPoissonCrossTag?: boolean;
  crossModuleIds?: string[];
}

export interface ModuleSeed {
  id: string;
  title: string;
  sourceText: string;
  weightageTier: WeightageTier;
  estimatedMinutes: number;
  examTrapNotes: string[];
  topics: TopicSeed[];
}

export interface SectionSeed extends SyllabusSection {
  modules: ModuleSeed[];
}

export function topic(
  id: string,
  title: string,
  prereqIds: string[] = [],
  extra: Partial<Omit<TopicSeed, "id" | "title" | "prereqIds">> = {},
): TopicSeed {
  return { id, title, prereqIds, ...extra };
}

export function moduleSeed(
  id: string,
  title: string,
  sourceText: string,
  estimatedMinutes: number,
  weightageTier: WeightageTier,
  examTrapNotes: string[],
  topics: TopicSeed[],
): ModuleSeed {
  return { id, title, sourceText, estimatedMinutes, weightageTier, examTrapNotes, topics };
}
