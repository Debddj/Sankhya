"use client";
import { useMemo } from "react";
import {
  Background, Controls, MarkerType, MiniMap, ReactFlow, type Edge, type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { SyllabusNode } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { MASTERY_COLOR } from "@/lib/presentation";
import { masteryState, nodeMastery } from "@/lib/readiness";

interface DagCanvasProps {
  nodes: SyllabusNode[];
  recommendedId: string | null;
  onSelect: (nodeId: string) => void;
}

export function DagCanvas({ nodes, recommendedId, onSelect }: DagCanvasProps) {
  const topics = useMemo(() => nodes.filter((node) => node.kind === "topic"), [nodes]);

  const flowNodes = useMemo<Node[]>(() => {
    const result: Node[] = [];
    SYLLABUS_SECTIONS.forEach((section, sectionIndex) => {
      const sectionTopics = topics
        .filter((node) => node.sectionId === section.id)
        .sort((a, b) => a.order - b.order);
      sectionTopics.forEach((node, rowIndex) => {
        const state = masteryState(node);
        const color = MASTERY_COLOR[state];
        const recommended = node.id === recommendedId;
        result.push({
          id: node.id,
          position: { x: sectionIndex * 290, y: rowIndex * 82 },
          data: {
            label: (
              <div style={{ textAlign: "left", width: 214 }}>
                <div style={{ fontSize: 8.5, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--muted)" }}>
                  {String(section.number).padStart(2, "0")} · {state.replace("_", " ")}
                </div>
                <div style={{ fontFamily: "var(--font-inter)", fontSize: 11.5, fontWeight: 600, color: "var(--ink)", lineHeight: 1.3, marginTop: 2 }}>
                  {node.title.length > 44 ? `${node.title.slice(0, 42)}…` : node.title}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--muted)", marginTop: 4 }}>
                  <span>{node.weightageTier.toLowerCase()} weightage</span>
                  <span>{nodeMastery(node)}%</span>
                </div>
              </div>
            ),
          },
          style: {
            width: 240,
            padding: "9px 11px",
            borderRadius: 12,
            background: "var(--surface)",
            border: `${recommended ? 2 : 1.25}px solid ${color}`,
            boxShadow: recommended ? `0 0 0 5px var(--accent-soft), var(--shadow)` : "var(--shadow)",
          },
        });
      });
    });
    return result;
  }, [topics, recommendedId]);

  const flowEdges = useMemo<Edge[]>(() => {
    const ids = new Set(topics.map((node) => node.id));
    const edges: Edge[] = [];
    for (const node of topics) {
      for (const prerequisite of node.prereqIds) {
        if (!ids.has(prerequisite)) continue;
        const recommended = node.id === recommendedId;
        edges.push({
          id: `${prerequisite}->${node.id}`,
          source: prerequisite,
          target: node.id,
          type: "smoothstep",
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: recommended ? "var(--accent)" : "var(--faint)" },
          style: { stroke: recommended ? "var(--accent)" : "var(--faint)", strokeWidth: recommended ? 1.8 : 1, opacity: 0.65 },
          animated: recommended,
        });
      }
    }
    return edges;
  }, [topics, recommendedId]);

  return (
    <div className="h-[600px] w-full overflow-hidden rounded-xl border bg-canvas" aria-label="Prerequisite DAG canvas">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        fitView
        fitViewOptions={{ padding: 0.14, maxZoom: 0.9 }}
        minZoom={0.12}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
        nodesConnectable={false}
        nodesDraggable={false}
        elementsSelectable
        onNodeClick={(_, node) => onSelect(node.id)}
        nodesFocusable
      >
        <Background gap={26} size={1} color="var(--line-strong)" />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable nodeColor="var(--surface-3)" maskColor="var(--accent-soft)" style={{ background: "var(--surface)" }} />
      </ReactFlow>
    </div>
  );
}
