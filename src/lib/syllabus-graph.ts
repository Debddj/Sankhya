import type { SyllabusNode } from "@/db/types";

export function validateSyllabusGraph(nodes: SyllabusNode[]) {
  const ids = new Set<string>();
  for (const node of nodes) {
    if (ids.has(node.id)) throw new Error(`Duplicate syllabus node: ${node.id}`);
    ids.add(node.id);
  }
  for (const node of nodes) {
    for (const prerequisite of node.prereqIds) {
      if (!ids.has(prerequisite)) throw new Error(`Missing prerequisite ${prerequisite} for ${node.id}`);
      if (prerequisite === node.id) throw new Error(`Self prerequisite: ${node.id}`);
    }
    if (node.parentId && !ids.has(node.parentId)) throw new Error(`Missing parent ${node.parentId} for ${node.id}`);
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function visit(id: string, path: string[]) {
    if (visiting.has(id)) throw new Error(`Prerequisite cycle: ${[...path, id].join(" → ")}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const prerequisite of byId.get(id)?.prereqIds ?? []) visit(prerequisite, [...path, id]);
    visiting.delete(id);
    visited.add(id);
  }
  for (const node of nodes) visit(node.id, []);
  return true;
}
