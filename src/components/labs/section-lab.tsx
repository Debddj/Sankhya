"use client";
import type { ComponentType } from "react";
import type { SectionId } from "@/db/types";
import { StatsLab } from "./stats-lab";
import { MatrixLab } from "./matrix-lab";
import { CalculusLab } from "./calculus-lab";
import { TracerLab } from "./tracer-lab";
import { SqlLab } from "./sql-lab";
import { MlLab } from "./ml-lab";
import { AiLab } from "./ai-lab";

export interface LabDefinition {
  id: string;
  title: string;
  sections: SectionId[];
  blurb: string;
  Component: ComponentType;
}

export const LABS: LabDefinition[] = [
  { id: "stats", title: "Probability & CLT Lab", sections: ["probability-statistics", "general-aptitude"], blurb: "Distribution explorer (Poisson, Binomial, Exponential, Normal) plus a CLT simulator with live standard error.", Component: StatsLab },
  { id: "linear-algebra", title: "Linear Algebra Transform Lab", sections: ["linear-algebra"], blurb: "Move the four entries of a 2×2 matrix and watch determinant area, eigenvalues, rank, projections and idempotence.", Component: MatrixLab },
  { id: "calculus", title: "Taylor & Optimization Lab", sections: ["calculus-optimization"], blurb: "Live Taylor polynomials up to degree 6, tangent and curvature readouts, and stationary-point detection.", Component: CalculusLab },
  { id: "dsa", title: "Python & DSA Execution Tracer", sections: ["programming-dsa"], blurb: "Step through recursion, binary search and bubble sort with the call stack, locals and complexity visible at every step.", Component: TracerLab },
  { id: "sql", title: "SQL & DBMS Sandbox", sections: ["database-warehousing"], blurb: "A real in-browser SQLite engine (sql.js) seeded with a company schema to explore joins, HAVING and window functions.", Component: SqlLab },
  { id: "ml", title: "Bias–Variance & Regression Lab", sections: ["machine-learning"], blurb: "Fit polynomials of degree 1–8, watch train/validation error diverge, and decompose bias², variance and noise live.", Component: MlLab },
  { id: "ai", title: "Search & Heuristic Lab", sections: ["artificial-intelligence"], blurb: "Compare BFS, DFS, UCS and A* on a weighted grid, with an admissibility toggle that breaks A* optimality before your eyes.", Component: AiLab },
];

export function labsForSection(sectionId: SectionId) {
  const direct = LABS.filter((lab) => lab.sections.includes(sectionId));
  return direct.length ? direct : LABS;
}

export function SectionLab({ sectionId }: { sectionId: SectionId }) {
  const matches = labsForSection(sectionId);
  const primary = matches[0] ?? LABS[0]!;
  const { Component } = primary;
  return (
    <div>
      <Component />
      <p className="mt-3 text-[10.5px] text-muted">{primary.title} · runs entirely in this browser tab.</p>
    </div>
  );
}
