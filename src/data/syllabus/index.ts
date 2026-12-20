import type { MasteryLayerProgress, SyllabusNode, SyllabusSection } from "@/db/types";
import { probabilityAndStatistics } from "./foundations";
import { linearAlgebra } from "./linear-algebra";
import { calculusAndOptimization } from "./calculus";
import { programmingAndDsa } from "./programming";
import { databasesAndWarehousing } from "./databases";
import { machineLearning } from "./machine-learning";
import { artificialIntelligence } from "./artificial-intelligence";
import { generalAptitude } from "./general-aptitude";
import type { SectionSeed } from "./types";

export const syllabusSeeds: SectionSeed[] = [
  probabilityAndStatistics,
  linearAlgebra,
  calculusAndOptimization,
  programmingAndDsa,
  databasesAndWarehousing,
  machineLearning,
  artificialIntelligence,
  generalAptitude,
];

function freshMasteryLayers(): MasteryLayerProgress[] {
  return ([1, 2, 3, 4, 5] as const).map((layer) => ({
    layer, status: "UNSTARTED", score: null, updatedAt: null,
  }));
}

function flattenSyllabus(): SyllabusNode[] {
  const nodes: SyllabusNode[] = [];
  let order = 0;
  for (const section of syllabusSeeds) {
    const sectionLabel = section.number === "GA" ? "General Aptitude" : `Section ${section.number}: ${section.title}`;
    nodes.push({
      id: section.id, sectionId: section.id, kind: "section", title: sectionLabel,
      description: `Complete supplied syllabus for ${section.title}.`, parentId: null,
      sourceText: sectionLabel, prereqIds: [], weightageTier: "FOUNDATION", estimatedMinutes: 0,
      examTrapNotes: [], masteryLayers: freshMasteryLayers(), baselineScore: null,
      baselineSource: null, lastAssessedAt: null, order: order++,
    });
    for (const mod of section.modules) {
      nodes.push({
        id: mod.id, sectionId: section.id, kind: "module", title: mod.title,
        description: mod.sourceText, parentId: section.id, sourceText: mod.sourceText,
        prereqIds: [], weightageTier: mod.weightageTier, estimatedMinutes: mod.estimatedMinutes,
        examTrapNotes: mod.examTrapNotes, masteryLayers: freshMasteryLayers(), baselineScore: null,
        baselineSource: null, lastAssessedAt: null, order: order++,
      });
      const sharedMinutes = Math.max(10, Math.round(mod.estimatedMinutes / mod.topics.length / 5) * 5);
      for (const topic of mod.topics) {
        nodes.push({
          id: topic.id, sectionId: section.id, kind: "topic", title: topic.title,
          description: `${topic.title} — a supplied micro-topic in ${mod.title}.`,
          parentId: mod.id, sourceText: mod.sourceText, prereqIds: topic.prereqIds ?? [],
          weightageTier: topic.weightageTier ?? mod.weightageTier,
          estimatedMinutes: topic.estimatedMinutes ?? sharedMinutes,
          examTrapNotes: topic.examTrapNotes ?? mod.examTrapNotes,
          masteryLayers: freshMasteryLayers(), baselineScore: null, baselineSource: null,
          lastAssessedAt: null, isPoissonCrossTag: topic.isPoissonCrossTag,
          crossModuleIds: topic.crossModuleIds, order: order++,
        });
      }
    }
  }
  return nodes;
}

export const SYLLABUS_NODES = flattenSyllabus();

export const SYLLABUS_SECTIONS: SyllabusSection[] = syllabusSeeds.map((section) => ({
  id: section.id, number: section.number, title: section.title,
  shortTitle: section.shortTitle, accent: section.accent,
}));

export const TOPIC_NODES = SYLLABUS_NODES.filter((node) => node.kind === "topic");
export const SYLLABUS_NODE_MAP = new Map(SYLLABUS_NODES.map((node) => [node.id, node]));
export {
  probabilityAndStatistics, linearAlgebra, calculusAndOptimization, programmingAndDsa,
  databasesAndWarehousing, machineLearning, artificialIntelligence, generalAptitude,
};
