"use client";
import { useMemo, useState } from "react";
import { Route, ShieldAlert } from "lucide-react";

const ROWS = 7;
const COLS = 7;
const WALLS = new Set(["1,1", "1,2", "1,5", "2,3", "3,1", "3,3", "3,5", "4,3", "5,1", "5,5"]);
const SWAMP = new Set(["2,5", "4,5", "0,3", "6,3"]);
const START = { row: 0, col: 0 };
const GOAL = { row: 6, col: 6 };

type Algorithm = "BFS" | "DFS" | "UCS" | "A_STAR";

interface Cell { row: number; col: number }
const keyOf = (cell: Cell) => `${cell.row},${cell.col}`;
const same = (a: Cell, b: Cell) => a.row === b.row && a.col === b.col;
const DIRECTIONS: Cell[] = [{ row: -1, col: 0 }, { row: 0, col: 1 }, { row: 1, col: 0 }, { row: 0, col: -1 }];

function enterCost(cell: Cell) {
  return SWAMP.has(keyOf(cell)) ? 5 : 1;
}

function heuristic(cell: Cell, weight: number) {
  return (Math.abs(cell.row - GOAL.row) + Math.abs(cell.col - GOAL.col)) * weight;
}

function neighbors(cell: Cell) {
  return DIRECTIONS
    .map((dir) => ({ row: cell.row + dir.row, col: cell.col + dir.col }))
    .filter((next) => next.row >= 0 && next.row < ROWS && next.col >= 0 && next.col < COLS && !WALLS.has(keyOf(next)));
}

interface SearchResult {
  algorithm: Algorithm;
  found: boolean;
  path: Cell[];
  cost: number;
  expanded: Cell[];
  maxFrontier: number;
}

function reconstruct(parent: Map<string, Cell>, goal: Cell): Cell[] {
  const path: Cell[] = [];
  let cursor: Cell | undefined = goal;
  let guard = 0;
  while (cursor && guard < 200) {
    path.unshift(cursor);
    if (same(cursor, START)) break;
    cursor = parent.get(keyOf(cursor));
    guard += 1;
  }
  return path;
}

function solve(algorithm: Algorithm, heuristicWeight: number): SearchResult {
  const expanded: Cell[] = [];
  const expandedSet = new Set<string>();
  const parent = new Map<string, Cell>();
  const gScore = new Map<string, number>([[keyOf(START), 0]]);

  type QueueItem = { cell: Cell; priority: number; cost: number; order: number };
  let orderCounter = 0;
  let frontier: QueueItem[] = [{ cell: START, priority: 0, cost: 0, order: orderCounter++ }];
  let maxFrontier = 1;
  let found = false;

  const priorityOf = (cell: Cell, cost: number, existing: QueueItem | undefined, order: number): QueueItem => {
    if (algorithm === "DFS") return { cell, priority: -order, cost, order };
    if (algorithm === "A_STAR") return { cell, priority: cost + heuristic(cell, heuristicWeight), cost, order: existing?.order ?? order };
    if (algorithm === "UCS") return { cell, priority: cost, cost, order: existing?.order ?? order };
    return { cell, priority: 0, cost, order };
  };

  let guard = 0;
  let goalItem: QueueItem | null = null;
  while (frontier.length > 0 && guard < 4000) {
    guard += 1;
    const pickIndex = algorithm === "BFS"
      ? 0
      : frontier.reduce((best, item, index) => {
        const currentBest = frontier[best]!;
        if (item.priority < currentBest.priority) return index;
        if (item.priority === currentBest.priority && item.order < currentBest.order) return index;
        return best;
      }, 0);
    const item = frontier[pickIndex]!;
    frontier = [...frontier.slice(0, pickIndex), ...frontier.slice(pickIndex + 1)];
    const cellKey = keyOf(item.cell);
    if (expandedSet.has(cellKey)) continue;
    if (item.cost > (gScore.get(cellKey) ?? Infinity)) continue;
    expandedSet.add(cellKey);
    expanded.push(item.cell);
    if (same(item.cell, GOAL)) { found = true; goalItem = item; break; }

    for (const next of neighbors(item.cell)) {
      const nextKey = keyOf(next);
      if (expandedSet.has(nextKey)) continue;
      const tentative = item.cost + enterCost(next);
      const known = gScore.get(nextKey);
      if (known !== undefined && tentative >= known) continue;
      gScore.set(nextKey, tentative);
      parent.set(nextKey, item.cell);
      const existing = frontier.find((entry) => same(entry.cell, next));
      if (algorithm === "BFS") {
        if (existing) continue;
        frontier.push({ cell: next, priority: 0, cost: tentative, order: orderCounter++ });
      } else {
        const entry = priorityOf(next, tentative, existing, orderCounter++);
        if (existing) frontier = frontier.map((candidate) => (candidate === existing ? entry : candidate));
        else frontier.push(entry);
      }
      if (frontier.length > maxFrontier) maxFrontier = frontier.length;
    }
  }

  void goalItem;
  const path = found ? reconstruct(parent, GOAL) : [];
  const cost = gScore.get(keyOf(GOAL)) ?? 0;
  return { algorithm, found, path, cost: found ? cost : 0, expanded, maxFrontier };
}

const ALGO_LABEL: Record<Algorithm, string> = { BFS: "BFS", DFS: "DFS", UCS: "UCS", A_STAR: "A*" };
const ALGO_NOTES: Record<Algorithm, string> = {
  BFS: "Finds the fewest-edge path; ignores terrain cost so it can walk through a cost-5 swamp.",
  DFS: "Not optimal: returns the first path depth-first and can wander far before reaching the goal.",
  UCS: "Expands lowest path cost first — optimal for non-negative step costs.",
  A_STAR: "f(n) = g(n) + h(n). With admissible Manhattan ×1 it is optimal; with ×3 the heuristic overestimates and optimality breaks.",
};

export function AiLab() {
  const [algorithm, setAlgorithm] = useState<Algorithm>("A_STAR");
  const [inadmissible, setInadmissible] = useState(false);
  const weight = inadmissible ? 3 : 1;

  const results = useMemo(() => {
    const list: Record<Algorithm, SearchResult> = {
      BFS: solve("BFS", weight), DFS: solve("DFS", weight), UCS: solve("UCS", weight), A_STAR: solve("A_STAR", weight),
    };
    return list;
  }, [weight]);
  const active = results[algorithm];
  const expandedSet = useMemo(() => new Set(active.expanded.map(keyOf)), [active]);
  const pathSet = useMemo(() => new Set(active.path.map(keyOf)), [active]);
  const pathEdges = active.path;

  const CELL = 40;
  const W = COLS * CELL;
  const H = ROWS * CELL;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(["BFS", "DFS", "UCS", "A_STAR"] as const).map((option) => (
            <button key={option} className="chip" data-active={algorithm === option} onClick={() => setAlgorithm(option)}>
              {ALGO_LABEL[option]}
            </button>
          ))}
        </div>
        <button
          className={`button button-sm ${inadmissible ? "button-soft-danger" : "button-outline"}`}
          onClick={() => setInadmissible((value) => !value)}
          aria-pressed={inadmissible}
        >
          <ShieldAlert size={12} /> Heuristic {inadmissible ? "×3 (inadmissible)" : "×1 (admissible)"}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-[330px] rounded-xl border bg-canvas" role="img" aria-label="Search grid showing expanded nodes and path">
          {Array.from({ length: ROWS * COLS }, (_, index) => {
            const row = Math.floor(index / COLS);
            const col = index % COLS;
            const key = `${row},${col}`;
            const wall = WALLS.has(key);
            const swamp = SWAMP.has(key);
            const onPath = pathSet.has(key);
            const isExpanded = expandedSet.has(key);
            const isStart = row === START.row && col === START.col;
            const isGoal = row === GOAL.row && col === GOAL.col;
            const fill = wall ? "var(--surface-3)" : onPath ? "var(--accent-soft)" : isExpanded ? "var(--math-soft)" : "transparent";
            return (
              <g key={key}>
                <rect x={col * CELL} y={row * CELL} width={CELL} height={CELL} fill={fill} stroke="var(--line)" />
                {wall && <rect x={col * CELL + 4} y={row * CELL + 4} width={CELL - 8} height={CELL - 8} rx="4" fill="var(--surface-3)" stroke="var(--line-strong)" />}
                {swamp && !wall && <text x={col * CELL + CELL / 2} y={row * CELL + CELL / 2 + 4} textAnchor="middle" fontSize="12" fill="var(--amber)" fontWeight="700">≈</text>}
                {isStart && <text x={col * CELL + CELL / 2} y={row * CELL + CELL / 2 + 4.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--ink)">S</text>}
                {isGoal && <text x={col * CELL + CELL / 2} y={row * CELL + CELL / 2 + 4.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--accent)">G</text>}
              </g>
            );
          })}
          {pathEdges.slice(1).map((cell, index) => {
            const previous = pathEdges[index]!;
            return (
              <line
                key={keyOf(cell)}
                x1={previous.col * CELL + CELL / 2} y1={previous.row * CELL + CELL / 2}
                x2={cell.col * CELL + CELL / 2} y2={cell.row * CELL + CELL / 2}
                stroke="var(--accent)" strokeWidth="3.4" strokeLinecap="round"
              />
            );
          })}
          {pathEdges.map((cell) => (
            <circle key={`dot-${keyOf(cell)}`} cx={cell.col * CELL + CELL / 2} cy={cell.row * CELL + CELL / 2} r="3" fill="var(--accent)" />
          ))}
        </svg>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="sunken px-3 py-2"><span className="eyebrow">Optimal cost</span><p className="num mt-1 font-mono text-base">{active.found ? active.cost : "∞"}</p></div>
            <div className="sunken px-3 py-2"><span className="eyebrow">Expanded nodes</span><p className="num mt-1 font-mono text-base">{active.expanded.length}</p></div>
            <div className="sunken px-3 py-2"><span className="eyebrow">Path length</span><p className="num mt-1 font-mono text-base">{active.path.length || "—"}</p></div>
            <div className="sunken px-3 py-2"><span className="eyebrow">Max frontier</span><p className="num mt-1 font-mono text-base">{active.maxFrontier}</p></div>
          </div>

          <div className="callout callout-intuition text-[11.5px] leading-relaxed">
            <p className="flex items-center gap-1.5 font-semibold"><Route size={13} /> {ALGO_LABEL[algorithm]}</p>
            <p className="mt-1 text-muted">{ALGO_NOTES[algorithm]}</p>
          </div>

          <div className="overflow-hidden rounded-xl border bg-surface">
            <table className="data-table">
              <thead><tr><th>Algorithm</th><th>Found</th><th>Cost</th><th>Expanded</th><th>Path nodes</th></tr></thead>
              <tbody>
                {(["BFS", "DFS", "UCS", "A_STAR"] as const).map((name) => {
                  const result = results[name];
                  return (
                    <tr key={name} className={name === algorithm ? "bg-[var(--accent-soft)]" : ""}>
                      <td className="font-medium">{ALGO_LABEL[name]}{name === "A_STAR" ? ` (h×${weight})` : ""}</td>
                      <td>{result.found ? "Yes" : "No"}</td>
                      <td className="num font-mono">{result.found ? result.cost : "—"}</td>
                      <td className="num font-mono">{result.expanded.length}</td>
                      <td className="num font-mono">{result.path.length || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[10.5px] leading-relaxed text-muted">
            Walls are blocked; ≈ swamp cells cost 5 to enter (others cost 1). Manhattan distance is admissible only because every step costs ≥ 1 — switch the heuristic to ×3 and compare A* with UCS: A* expands fewer nodes but can now return a costlier path.
          </p>
        </div>
      </div>
    </div>
  );
}
