"use client";
import { useEffect, useRef, useState } from "react";
import { Database, LoaderCircle, Play, RotateCcw } from "lucide-react";
import type { Database as SqlDatabase, SqlJsStatic } from "sql.js";

const SCHEMA_SQL = `
CREATE TABLE departments (
  dept_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL
);
CREATE TABLE employees (
  emp_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  dept_id INTEGER REFERENCES departments(dept_id),
  manager_id INTEGER,
  salary INTEGER NOT NULL,
  hired_year INTEGER NOT NULL
);
INSERT INTO departments VALUES
  (1, 'Data Science', 'Chennai'),
  (2, 'AI Research', 'Bombay'),
  (3, 'Analytics', 'Delhi'),
  (4, 'Platform', 'Bengaluru');
INSERT INTO employees VALUES
  (1, 'Asha', 1, NULL, 145000, 2021),
  (2, 'Bharat', 1, 1, 98000, 2022),
  (3, 'Chitra', 2, NULL, 152000, 2020),
  (4, 'Dev', 2, 3, 105000, 2023),
  (5, 'Esha', 2, 3, 112000, 2022),
  (6, 'Farhan', 3, NULL, 121000, 2021),
  (7, 'Gita', 3, 6, 84000, 2024),
  (8, 'Hari', 1, 1, 91000, 2023),
  (9, 'Ira', 4, NULL, 132000, 2020),
  (10, 'Jatin', 4, 9, 99000, 2022),
  (11, 'Kavya', 4, 9, 121000, 2021),
  (12, 'Lata', 1, 1, 88000, 2024);
`;

interface Preset {
  name: string;
  sql: string;
  concept: string;
}

const PRESETS: Preset[] = [
  {
    name: "GROUP BY · HAVING",
    concept: "Aggregate per department, then filter groups (not rows) with HAVING.",
    sql: `SELECT d.name AS department, COUNT(*) AS headcount, ROUND(AVG(e.salary)) AS avg_salary
FROM employees e
JOIN departments d ON d.dept_id = e.dept_id
GROUP BY d.name
HAVING AVG(e.salary) > 100000
ORDER BY avg_salary DESC;`,
  },
  {
    name: "Correlated subquery",
    concept: "Employees earning above their own department average.",
    sql: `SELECT e.name, e.salary, d.name AS department
FROM employees e
JOIN departments d ON d.dept_id = e.dept_id
WHERE e.salary > (
  SELECT AVG(e2.salary) FROM employees e2 WHERE e2.dept_id = e.dept_id
)
ORDER BY e.salary DESC;`,
  },
  {
    name: "Self-join · manager",
    concept: "LEFT JOIN keeps top managers with no manager (NULL manager_id).",
    sql: `SELECT e.name AS employee, COALESCE(m.name, '—') AS manager
FROM employees e
LEFT JOIN employees m ON m.emp_id = e.manager_id
ORDER BY e.emp_id;`,
  },
  {
    name: "Window function",
    concept: "Rank employees by salary inside each department without collapsing rows.",
    sql: `SELECT name, dept_id, salary,
  RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS dept_rank
FROM employees
ORDER BY dept_id, dept_rank;`,
  },
];

const SCHEMA_TEXT = `departments(dept_id PK, name, location)
employees(emp_id PK, name, dept_id FK→departments, manager_id FK→employees, salary, hired_year)`;

export function SqlLab() {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [presetIndex, setPresetIndex] = useState(0);
  const [query, setQuery] = useState(PRESETS[0]!.sql);
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Array<string | number | Uint8Array | null>>>([]);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const sqlRef = useRef<SqlJsStatic | null>(null);
  const preset = PRESETS[presetIndex] ?? PRESETS[0]!;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const initSqlJs = (await import("sql.js")).default;
        const SQL = await initSqlJs({ locateFile: (file: string) => `/${file}` });
        if (cancelled) return;
        sqlRef.current = SQL;
        setReady(true);
      } catch (cause) {
        if (!cancelled) setLoadError(cause instanceof Error ? cause.message : "Could not load the SQLite WASM engine.");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  function execute(sql: string) {
    const engine = sqlRef.current;
    if (!engine || running) return;
    setRunning(true);
    setRunError(null);
    try {
      const startedAt = performance.now();
      const database: SqlDatabase = new engine.Database();
      database.run(SCHEMA_SQL);
      const resultSets = database.exec(sql);
      const first = resultSets[0];
      setColumns(first?.columns ?? []);
      setRows((first?.values ?? []) as Array<Array<string | number | Uint8Array | null>>);
      setElapsedMs(Math.round((performance.now() - startedAt) * 10) / 10);
      if (!first && sql.trim()) {
        setRunError("Statement executed but returned no rows. This sandbox is read-focused — run a SELECT/WITH query to see a table.");
      }
      database.close();
    } catch (cause) {
      setRunError(cause instanceof Error ? cause.message : "SQL execution failed.");
      setColumns([]);
      setRows([]);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (ready) execute(PRESETS[presetIndex]?.sql ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, presetIndex]);

  function choosePreset(index: number) {
    setPresetIndex(index);
    setQuery(PRESETS[index]?.sql ?? "");
  }

  if (loadError) return <div className="callout callout-trap text-[12px]">SQL lab could not start: {loadError}</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((entry, index) => (
          <button key={entry.name} className="chip" data-active={presetIndex === index} onClick={() => choosePreset(index)}>{entry.name}</button>
        ))}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border bg-canvas px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="eyebrow">Concept · {preset.name}</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{preset.concept}</p>
        </div>
        <details className="text-[10.5px] text-muted">
          <summary className="cursor-pointer font-medium text-accent">Schema &amp; seed data</summary>
          <pre className="code-block mt-2 !text-[10.5px]">{SCHEMA_TEXT}</pre>
        </details>
      </div>

      <label className="block">
        <span className="field-label">SQL query (runs against a fresh in-memory SQLite database each time)</span>
        <textarea
          className="textarea min-h-[170px] font-mono text-[12px] leading-relaxed"
          value={query}
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="SQL query editor"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button className="button button-primary button-sm" disabled={!ready || running} onClick={() => execute(query)}>
          {running || !ready ? <LoaderCircle size={13} className="animate-spin" /> : <Play size={13} />}
          {ready ? "Run query" : "Loading SQLite WASM…"}
        </button>
        <button className="button button-outline button-sm" onClick={() => { setQuery(preset.sql); execute(preset.sql); }} disabled={!ready || running}>
          <RotateCcw size={12} /> Reset to preset
        </button>
        <span className="num ml-auto flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
          <Database size={12} /> {rows.length} row{rows.length === 1 ? "" : "s"} · {elapsedMs} ms · SQLite via sql.js
        </span>
      </div>

      {runError && <div className="callout callout-trap text-[12px] leading-relaxed">{runError}</div>}

      {columns.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-surface">
          <table className="data-table">
            <thead>
              <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="num font-mono text-[11.5px]">{cell === null ? <span className="text-faint">NULL</span> : typeof cell === "object" ? <span className="text-faint">BLOB</span> : String(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ready && !runError && columns.length === 0 && !running && (
        <p className="panel p-6 text-center text-[12px] text-muted">The query returned no columns. Edit the SQL and press <span className="font-medium text-ink">Run query</span>.</p>
      )}
      <p className="text-[10.5px] leading-relaxed text-muted">
        GATE angle: remember <span className="font-medium text-ink">WHERE</span> filters rows before grouping, <span className="font-medium text-ink">HAVING</span> filters groups after aggregation, and a window function computes per-partition values without collapsing rows.
      </p>
    </div>
  );
}
