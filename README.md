<div align="center">

# Sankhya

**GATE 2027 Data Science & AI — mastered deliberately.**

A calm, local-first study workspace that turns a 215-topic syllabus into one clear sequence of high-ROI missions: adaptive practice, FSRS memory scheduling, exam-mode CBT mocks and seven interactive visual labs. No account, no backend, no noise.

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-087EA4?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vitest](https://img.shields.io/badge/tests-76_passing-2F7D5B?style=flat-square&logo=vitest&logoColor=white)](#testing--quality-gates)
[![CI](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![PWA](https://img.shields.io/badge/PWA-offline--ready-5A0FC8?style=flat-square)](#pwa--offline-behaviour)
[![Storage](https://img.shields.io/badge/storage-IndexedDB-Dexie-3B5BDB?style=flat-square)](#storage-map)
[![License](https://img.shields.io/badge/license-MIT-111827?style=flat-square)](LICENSE)

<br />

<img src="docs/screenshots/flight-deck.png" alt="Sankhya Flight Deck — countdown to GATE 2027 DA1, readiness and ROI-ordered mission queue" width="820" />

<sub><strong>Flight Deck</strong> — Obsidian Slate theme. Countdown to GATE 2027 DA1, projected readiness, and the next right things to do.</sub>

</div>

---

## Table of Contents

- [Why Sankhya](#why-sankhya)
- [Feature Tour](#feature-tour)
  - [Flight Deck](#flight-deck)
  - [Interactive Syllabus Map](#interactive-syllabus-map)
  - [Concept Atelier](#concept-atelier)
  - [Practice Arena](#practice-arena)
  - [CBT Mock Lab](#cbt-mock-lab)
  - [Memory, Errors & Formula Bank](#memory-errors--formula-bank)
  - [Adaptive Planner](#adaptive-planner)
  - [Interactive Visual Labs](#interactive-visual-labs)
  - [Socratic AI Tutor & Knowledge Ingestion](#socratic-ai-tutor--knowledge-ingestion)
  - [Diagnostic, Settings & PWA](#diagnostic-settings--pwa)
- [Architecture](#architecture)
  - [System Overview](#system-overview)
  - [Layered Design](#layered-design)
  - [Data Model](#data-model)
  - [Storage Map](#storage-map)
  - [Domain Engines & Algorithms](#domain-engines--algorithms)
- [Workflows](#workflows)
  - [A Day in Sankhya](#a-day-in-sankhya)
  - [CBT Session Lifecycle](#cbt-session-lifecycle)
  - [Tutor Fallback Chain](#tutor-fallback-chain)
  - [Quality Gates](#quality-gates)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Routes & API](#routes--api)
- [Testing & Quality Gates](#testing--quality-gates)
- [Design System](#design-system)
- [Privacy & Data Ownership](#privacy--data-ownership)
- [Honest Notes & Limitations](#honest-notes--limitations)
- [Roadmap](#roadmap)
- [License](#license)

---

## Why Sankhya

Most exam-prep tools optimise for volume: more videos, more questions, more dashboards. Sankhya is built around a different thesis — **attention is the scarce resource, and deliberate sequencing beats raw hours.**

| Principle | What it means in the product |
| :--- | :--- |
| **Study by ROI, not by chapter order** | Missions are ranked by expected marks gained per minute — combining weightage, prerequisite readiness and memory decay — not by a static playlist. |
| **Understanding is layered, not binary** | Each topic carries five mastery layers (Intuition, Rigor, Socratic Practice, Error-Driven Calibration, Feynman Check). You can see exactly where understanding breaks. |
| **Every attempt is data** | Every attempted answer — right or wrong — feeds the same mastery model across practice, mocks and diagnostics. Mistakes are tagged with a five-category root-cause taxonomy and automatically become FSRS spaced-repetition cards. |
| **Exam day is its own skill** | A distraction-free CBT runner reproduces the GATE 2027 DA pattern — 65 questions, 100 marks, 180 minutes, negative marking, DA1/DA2 slots — and then analyses pace and negative drag. |
| **Local-first by construction** | Everything lives in your browser's IndexedDB. No account, no server database, no telemetry. Export a JSON backup whenever you want. |
| **Honest about what it knows** | All 199 curated practice items are labelled as curated seeds and cover every micro-topic; AI-generated questions are validated, shown for review and saved as unverified; no synthetic question claims to be a previous-year paper. |

---

## Feature Tour

### Flight Deck

The home route answers one question: *what is the highest-leverage thing I can do in the next 25 minutes?*

- **Exam countdown** to the exact exam instant for the chosen slot (DA1 `09:30–12:30 IST` or DA2 `14:30–17:30 IST`), computed from an editable exam date.
- **Projected readiness** (0–100) — the mean mastery across all 215 micro-topics, with phase guidance (`Foundation phase`, calibration prompt) and touched/mastered counters.
- **Mission queue** — `LEARN`, `DRILL`, `CBT MOCK`, `REPAIR`, `REVIEW`, `CALIBRATE` missions ordered by expected marks per minute, each linking straight into the right workspace.
- **Section mastery & ROI matrix** — mastery, retention and next-leverage topic for all 8 sections.
- **Daily study rhythm** — focus minutes logged against your daily capacity, with 25-minute Pomodoro and 90-minute Deep Work timers.
- **Memory state** — cards due today, cards at risk, and open Error Vault items.

<p align="center">
  <img src="docs/screenshots/flight-deck-readiness.png" alt="Projected readiness panel and adaptive mission queue" width="760" />
</p>

### Interactive Syllabus Map

The entire GATE DA syllabus as a living, validated prerequisite DAG.

- **8 sections · 42 modules · 215 micro-topics**, each with weightage tier, estimated study minutes and curated GATE trap notes.
- **Node graph + filterable tree** views — search, filter by section or mastery state.
- **Real unlock gates** — a topic unlocks once its prerequisites reach **60% mastery**; the pulsing node marks your highest-ROI next step.
- **Five mastery states** — `Unstarted`, `Fragile` (< 40), `Learning` (< 60), `Strong` (< 85), `Mastered` (≥ 85).

| Node graph | Filterable tree |
| :---: | :---: |
| <img src="docs/screenshots/syllabus-map.png" alt="Syllabus prerequisite node graph" width="400" /> | <img src="docs/screenshots/syllabus-tree.png" alt="Syllabus tree view with mastery, state, weightage and prerequisites" width="400" /> |

### Concept Atelier

The learning surface for a single micro-topic — structured around **five mastery layers**:

| Layer | Name | What it builds |
| :---: | :--- | :--- |
| 1 | **Intuition First** | Plain-language, notation-late explanation before any formula |
| 2 | **First-Principles Rigor** | Definitions, conditions, derivations and edge cases |
| 3 | **Socratic Guided Practice** | Guided questions with tiered hints, no spoilers |
| 4 | **Error-Driven Calibration** | GATE trap callouts, exam traps and misconception checks |
| 5 | **Feynman Check** | Explain-it-simply recall gate |

- Marking a layer updates topic mastery in real time (`0.4 × baseline + 0.6 × mean(layer scores)`).
- **Lesson notebook** — private notes per topic, stored locally.
- **Pinned formulas** rendered with KaTeX, with one-click formula creation for the topic.
- **Socratic tutor dock** with four personas — Socratic Coach, First-Principles Professor, GATE Trap Hunter, Rapid Drillmaster — that can see your current question and recent error tags.

| Concept Atelier — layers & mastery | Notebook and pinned formulas |
| :---: | :---: |
| <img src="docs/screenshots/concept-atelier.png" alt="Concept Atelier showing five mastery layers" width="400" /> | <img src="docs/screenshots/atelier-formulas.png" alt="Lesson notebook and pinned KaTeX formulas" width="400" /> |

### Practice Arena

Precision over volume: untimed mastery with a hint ladder, mandatory confidence tagging and an error taxonomy.

- **Three modes** — *Untimed Mastery* (hint ladder + confidence + error taxonomy), *10-Min Speed Sprint* (timed mixed set), *Trap Hunter* (MSQ and high-weightage items with trap-heavy stems).
- **Filters** by section, micro-topic, question type and difficulty.
- **3-tier hint ladder** — Tier 1 nudge → Tier 2 names the method → Tier 3 walks the setup. Hints are visible to the AI tutor and reduce mastery credit for a correct answer (×1.00 → ×0.85 → ×0.70 → ×0.55), not your honesty.
- **Confidence tag required before checking** — `Sure`, `Educated guess`, `Guessing`.
- **Immediate feedback and persistence** — every checked answer is written to IndexedDB right away, so a wrong answer survives ending the session or hitting the sprint timer. Wrong answers create an Error Vault entry when tagged and always become an FSRS card.
- **Unified mastery** — all attempted answers (correct or wrong) update practice layers 3 and 4 for every linked topic; unattempted questions are skipped. Blank or guessed-through work cannot inflate readiness.
- **Question Studio** — with a BYOK provider configured, generate GATE-calibrated candidates for a weak topic, pick difficulty and count, review the schema-validated preview and rejection reasons, then explicitly save accepted questions locally as `AI_SYNTHESIZED` / `UNVERIFIED`. Saving is optional and never automatic.
- **Balanced, shuffled items** — 199 curated questions cover all 215 micro-topics, with deterministic per-question option shuffling so answer keys are not stuck on one letter.

<p align="center">
  <img src="docs/screenshots/practice-arena.png" alt="Practice Arena mode selection and session filters" width="760" />
</p>

### CBT Mock Lab

Practice like it's exam morning.

- **Official GATE 2027 DA pattern** — 65 questions · 100 marks · 180 minutes:
  - General Aptitude: 10 questions · 15 marks (5 × 1-mark + 5 × 2-mark)
  - Core Data Science & AI: 55 questions · 85 marks (25 × 1-mark + 30 × 2-mark)
  - MCQ negative marking −1/3 (1-mark) and −2/3 (2-mark); MSQ and NAT have no negative marking.
  - DA1 `09:30–12:30 IST` and DA2 `14:30–17:30 IST` windows.
- **Three launch modes** — Full CBT, Sectional (8 sections, 15/30/45-min clocks) and the 10-question / 15-minute Speed Sprint.
- **CBT runner** — full-screen, distraction-free, no hints and no sidebar. Live countdown that cannot be paused and **auto-submits at 00:00**. Answers autosave locally.
- **Question palette with five states** — not visited, not answered, answered, marked for review, answered & marked for review.
- **Algebraic calculator** — infix expression keypad with brackets, `=`, unary/postfix functions, memory keys, DEG/RAD modes and a draggable drawer, with an optional *mouse-only exam realism* default that disables keyboard typing on NAT inputs and calculator keys. Typing a digit after `=` starts a fresh calculation; a math error requires clearing.
- **Resume protection** — refreshing or leaving keeps the timer running; an in-progress session can be resumed or discarded from the Mock Lab.
- **Post-mock analyzer** — raw score, negative drag, section scorecard, pace quadrants (fast/slow × right/wrong), per-question review, and remediation into the Error Vault and FSRS deck. Submitting a mock automatically logs every attempted answer — right or wrong — into the unified mastery model; the analyzer sync button remains for older mocks.

| CBT runner | Question palette |
| :---: | :---: |
| <img src="docs/screenshots/cbt-runner.png" alt="CBT exam runner with countdown, section tabs and MCQ" width="400" /> | <img src="docs/screenshots/cbt-palette.png" alt="Question palette with 5-state legend" width="400" /> |

### Memory, Errors & Formula Bank

Keep what you learn — the memory route unites three systems:

- **Error Vault** — wrong answers can be given a root-cause category: `CONCEPT_GAP`, `CALCULATION_SLIP`, `MISREAD_PROMPT`, `TRAP_OPTION` or `TIME_PRESSURE`, plus a reflection note. Correct answers never create vault entries or cards. Filter open/resolved/all and search across stems and reflections.
- **FSRS Review Deck** — a 17-weight Free Spaced Repetition Scheduler with a **90% retention target**, four grades (`Again`, `Hard`, `Good`, `Easy`), calibrated first-review stability/difficulty updates, and intervals clamped to exam day. Surfaces due cards, projected exam-day retrievability and cards below the 85% at-risk threshold.
- **Formula & Theorem Bank** — 18 seeded high-yield formulas across all sections, with search, section filters, pinned-only view, add/edit/delete, print/PDF view and Markdown export.

<p align="center">
  <img src="docs/screenshots/formula-bank.png" alt="Formula and Theorem Bank with section filters and KaTeX formula cards" width="760" />
</p>

### Adaptive Planner

A day-by-day runway from a persisted **plan start date** to **14 February 2027**, shaped by prerequisite order, mastery, due cards and your daily capacity. Phases advance with the fixed start date instead of resetting to Phase 1 on every rebuild.

| Phase | Share of runway | Focus |
| :--- | :---: | :--- |
| **1 · Foundation & High-ROI Gaps** | 30% | Close weak high-weightage math and prerequisite gaps while early FSRS reviews accumulate |
| **2 · Core Synthesis & Drill Precision** | 35% | Cover remaining core sections and GA with dense MCQ/MSQ/NAT drilling |
| **3 · Authentic CBT Mock Conditioning** | 20% | Weekly full-length mocks in your DA1/DA2 window, interleaved with error repair |
| **4 · Taper & Memory Lock** | 15% | No new heavy topics — FSRS reviews, Error Vault zero, formula recall, calm pacing |

- Day-by-day blocks typed as `LEARN`, `REVIEW`, `MOCK`, `REPAIR` or `REST`; rest days and mock days are built in.
- Capacity default **240 minutes/day** (configurable 30–960), filled with multiple study blocks rather than leaving study days idle, with rebalancing whenever life shifts.
- Focus time and completed blocks are bucketed by **IST calendar day** (UTC+05:30), so late-night sessions after midnight count on the right day.
- Integrated **25-minute Pomodoro** and **90-minute Deep Work** timers with completed-block logging.

<p align="center">
  <img src="docs/screenshots/planner.png" alt="Adaptive planner showing focus block timers and four phase timeline" width="760" />
</p>

### Interactive Visual Labs

Seven real, client-side sandboxes — no faked simulations. Every lab computes live in the browser.

| # | Lab | What you can move and observe |
| :---: | :--- | :--- |
| 01 | **Probability & CLT Lab** | Poisson(λ), Binomial(n,p), Exponential(λ) and Normal(μ,σ) explorers plus a CLT simulator with live standard error |
| 02 | **Linear Algebra Transform Lab** | Four entries of a 2×2 matrix drive determinant area, eigenvalues, rank, projections and idempotence |
| 03 | **Taylor & Optimization Lab** | Live Taylor polynomials up to degree 6 with tangent, curvature readouts and stationary-point detection |
| 04 | **Python & DSA Execution Tracer** | Step through recursion, binary search and bubble sort with call stack, locals and complexity at every step |
| 05 | **SQL & DBMS Sandbox** | A real in-browser SQLite database via `sql.js` seeded with a company schema — joins, `HAVING`, correlated subqueries and window functions |
| 06 | **Bias–Variance & Regression Lab** | Polynomial fits of degree 1–8 with train/validation error and live bias², variance and noise decomposition |
| 07 | **Search & Heuristic Lab** | Compare BFS, DFS, UCS and A* on a weighted grid, with an admissibility toggle that breaks A* optimality before your eyes |

<p align="center">
  <img src="docs/screenshots/labs-sql.png" alt="SQL and DBMS sandbox executing a real SQLite query via sql.js" width="760" />
</p>

### Socratic AI Tutor & Knowledge Ingestion

- **Works fully offline by default.** With no provider configured, the tutor answers through a deterministic on-device engine (`localTutorReply`) that gives tiered hints, concept cues and Socratic follow-up prompts — no network call, no API cost.
- **Bring your own key, optionally.** Add Gemini, OpenAI, Anthropic or a local Ollama endpoint in Settings. Keys stay in your browser's IndexedDB, are redacted from exported backups, and are sent only to the app's own `/api/tutor` or `/api/generate` route handlers for that request.
- **Locked-down proxies.** Both API routes reject cross-site `Origin`/`sec-fetch-site` requests with `403`, and provider endpoints are allowlisted to the official OpenAI/Anthropic/Gemini HTTPS hosts or localhost/loopback for Ollama — arbitrary endpoint URLs are rejected.
- **Guardrails first.** Requests and responses are validated with strict Zod schemas, system prompts forbid fabricated citations or fake official GATE labels, provider calls time out after 45 seconds, and any provider failure transparently falls back to the local engine.
- **Question generation funnel.** Model output is parsed, validated against both the generated shape and canonical `questionSchema`; rejected items return reasons to the UI, accepted items are limited and returned for review, and nothing is written to the database until the learner approves the batch.
- **Knowledge ingestion** — paste or upload PDF (text extracted client-side with `pdfjs-dist`), Markdown or plain text notes. Everything is parsed and stored locally.

### Diagnostic, Settings & PWA

- **Diagnostic calibration** — a 20-minute 14-question diagnostic across all eight sections, or a self-rating map, to seed initial mastery baselines. Attempted diagnostic answers also feed the unified mastery layers; unattempted items are ignored.
- **Settings** — workspace name, exam date (real calendar validation), DA1/DA2 slot, daily capacity, theme (`Obsidian Slate`, `Warm Paper`, `System`), mouse-only CBT realism default, AI provider configuration, **JSON backup export/import** and local reset. Exports redact provider API keys; imports strictly validate every row in a transaction, reject unknown fields or invalid rows without touching existing data, and startup recovers from a corrupt settings row.
- **PWA** — web app manifest, standalone display, SVG app icon and a network-first service worker with cache fallback for the app shell.

---

## Architecture

### System Overview

Sankhya is a **local-first Next.js App Router application**. All study state — syllabus progress, attempts, memory cards, mocks, notes and settings — lives in the browser's IndexedDB. The Next.js server exists only for two stateless route handlers: the tutor proxy and guarded question generation.

```mermaid
flowchart LR
    subgraph Browser["Browser — local-first workspace"]
        direction TB
        Views["Route views & components<br/>12 pages · App Router"]
        Hooks["Hooks & stores<br/>useLiveQuery · Zustand UI store"]
        Engines["Pure domain engines<br/>exam · readiness · planner · fsrs<br/>practice · mocks · dashboard · tutor"]
        Seed["Seed data<br/>215 topics · 199 questions · 18 formulas"]
        Repo["DexieSankhyaRepository"]
        DB[("IndexedDB via Dexie<br/>14 tables")]
        SW["Service worker<br/>network-first shell cache"]

        Views --> Hooks
        Hooks --> Engines
        Hooks --> Repo
        Engines --> Repo
        Seed --> Repo
        Repo --> DB
        SW -. "offline shell" .-> Views
    end

    subgraph Server["Next.js route handlers — Node runtime"]
        API["POST /api/tutor<br/>POST /api/generate<br/>strict Zod validation · prompt guardrails"]
    end

    Provider["Optional BYOK provider<br/>Gemini · OpenAI · Anthropic · Ollama"]
    Local["Deterministic local fallback<br/>localTutorReply · curated hint ladders"]

    Views -->|"fetch — tutor or generate"| API
    API -->|"provider configured"| Provider
    API -.->|"no key, error or timeout"| Local
```

### Layered Design

| Layer | Location | Responsibility |
| :--- | :--- | :--- |
| **App Router views** | `src/app/` | 12 page routes, layout metadata, 2 API route handlers, global design tokens |
| **UI components** | `src/components/` | Feature surfaces (shell, dashboard, atelier, practice, mocks, review, planner, labs, ingest, diagnostic, settings) and primitives (dialog, button, toast, math) |
| **Hooks & stores** | `src/hooks/` | `useAppData` live IndexedDB queries via `dexie-react-hooks`; Zustand UI store for command palette, tutor dock, calculator and active context |
| **Domain engines** | `src/lib/` | Pure, framework-free TypeScript: scoring, readiness, mission ordering, FSRS, planner, syllabus graph validation, calculator, tutor fallback |
| **Persistence** | `src/db/` | Dexie schema, repository abstraction, strict Zod schemas, idempotent seeding, backup export/import |
| **Seed content** | `src/data/` | Versioned syllabus (8 sections · 42 modules · 215 topics), curated question bank (199 items covering all 215 topics), formula seeds (18), lesson content |

**Why this separation matters:** every domain engine is a pure function over plain data, so the same logic runs in the browser at runtime and inside Vitest without a DOM or network. Persistence sits behind a repository class, keeping IndexedDB details out of UI and algorithms.

### Data Model

No foreign keys exist in IndexedDB — relationships are logical IDs maintained by the domain layer and visualised here:

```mermaid
erDiagram
    SYLLABUS_NODES ||--o{ FSRS_CARDS : "nodeId"
    SYLLABUS_NODES ||--o{ FORMULAS : "nodeId"
    SYLLABUS_NODES ||--o{ NOTES : "nodeId"
    SYLLABUS_NODES ||--o{ QUESTIONS : "nodeIds"
    SYLLABUS_NODES ||--o{ TUTOR_MESSAGES : "nodeId"
    QUESTIONS ||--o{ ATTEMPTS : "questionId"
    ATTEMPTS ||--o| ERRORS : "attemptId"
    QUESTIONS ||--o{ ERRORS : "questionId"
    ERRORS |o--o| FSRS_CARDS : "linkedFsrsCardId"
    MOCKS ||--o{ ATTEMPTS : "sessionId"
    MOCKS ||--o{ FSRS_CARDS : "remediation"
```

### Storage Map

The Dexie database (`sankhya`) defines **14 tables**:

| Table | Primary key & indexes | Holds |
| :--- | :--- | :--- |
| `syllabusNodes` | `&id, sectionId, kind, parentId, order, baselineScore` | Section, module and topic nodes with 5-layer mastery progress and prerequisites |
| `questions` | `&id, sectionId, type, difficulty, source, *nodeIds` | Curated + AI-generated question bank items with hint ladders and explanations |
| `attempts` | `&id, questionId, sessionId, timestamp` | Every graded response, confidence tag and time spent |
| `fsrsCards` | `&id, nodeId, dueDate` | Spaced-repetition memory state (stability, difficulty, due date, reps) |
| `mocks` | `&id, startedAt, submittedAt` | CBT sessions: palette states, responses, timings, scores and section breakdowns |
| `errors` | `&id, questionId, attemptId, category, resolved` | Error Vault entries with root-cause category, reflection and linked card |
| `studyBlocks` | `&id, status, startedAt` | Focus timer sessions (Pomodoro / Deep Work) |
| `settings` | `&id` | Singleton user settings (exam window, capacity, theme, provider config) |
| `diagnostics` | `&id, status, startedAt` | Diagnostic calibration sessions (questions or self-rating) |
| `formulas` | `&id, nodeId, sectionId, pinned` | Formula & Theorem Bank entries |
| `notes` | `&id, nodeId` | Lesson notebook notes per topic |
| `documents` | `&id, kind, createdAt` | Ingested notes / PDFs / Markdown text |
| `tutorMessages` | `&id, nodeId, createdAt` | Saved tutor conversation and persona mode |
| `metadata` | `&id` | Seed version marker for idempotent hydration |

The database is hydrated on first launch by `ensureSeeded()`: schema defaults, 215 topics with prerequisite edges, 199 curated questions covering every topic, 18 formulas and the default settings singleton. Built-in formulas respect user deletions, while curated question content is refreshed on seed so corrections propagate.

### Domain Engines & Algorithms

| Engine | File | Core logic |
| :--- | :--- | :--- |
| **Exam & scoring** | `src/lib/exam.ts` | Countdown to exam instant (IST), DA1/DA2 slots, MCQ −1/3×marks penalty, MSQ exact-set matching, NAT tolerance-window grading, diagnostic section scores |
| **Mastery & readiness** | `src/lib/readiness.ts`, `src/lib/study-actions.ts` | `nodeMastery = 0.4 × baseline + 0.6 × mean(all 5 layer scores)` with missing layers counted as 0; states at 40/60/85; prerequisite unlock at **60%**; readiness = mean mastery across all topics. Practice, mock and diagnostic attempts recompute layers 3–4; hint credit is ×1/.85/.7/.55; wrong answers count as 0 and unattempted items are skipped |
| **Mission queue** | `src/lib/dashboard.ts` | Builds `REPAIR → REVIEW → LEARN → DRILL → MOCK → CALIBRATE` candidates and orders them by expected marks per minute from weightage, mastery gap and decay |
| **FSRS scheduler** | `src/lib/fsrs.ts` | 17-weight stability/difficulty update with calibrated first-review parameters, power-law forgetting curve `R(t,S) = (1 + 19/81 · t/S)^-0.5`, 90% retention target, exam-clamped intervals, projected exam-day recall, at-risk detection |
| **Adaptive planner** | `src/lib/planner.ts` | Persists the plan start date, splits the runway into 30/35/20/15% phases that keep advancing, fills daily capacity with multiple blocks, inserts rest and mock days, schedules due reviews before new learning |
| **Practice & mocks** | `src/lib/practice.ts`, `src/lib/mocks.ts` | Question selection by filters, deterministic option shuffling in `src/data/questions/helpers.ts` to balance correct-answer positions, session construction, palette state transitions, mock submission, pace quadrants and automatic error/FSRS/mastery remediation |
| **Question studio** | `src/lib/generated-questions.ts`, `src/components/practice/question-generator.tsx` | Provider-gated generation form, candidate preview with rejection reasons, server-side schema validation, explicit approval, and persistence forced to `AI_SYNTHESIZED` / `UNVERIFIED` |
| **Backup, API & time safety** | `src/lib/api-guard.ts`, `src/lib/provider-endpoints.ts`, `src/db/local-repository.ts`, `src/lib/utils.ts` | Cross-site request rejection, provider endpoint allowlist, API-key redaction, strict transactional import and corrupt-settings recovery, IST day bucketing via `toIstDateKey` |
| **Syllabus graph** | `src/lib/syllabus-graph.ts` | Validates DAG integrity — unique IDs, valid prerequisite references, no cycles — before seeding |
| **Tutor & AI** | `src/lib/tutor.ts`, `src/lib/ai-provider.ts`, `src/lib/ai-schemas.ts` | Deterministic local replies with tiered hints, provider adapters (Gemini / OpenAI / Anthropic / Ollama), system prompts with anti-hallucination guardrails, strict request/response schemas |
| **Algebraic calculator** | `src/lib/calculator.ts`, `src/components/practice/calculator.tsx` | Infix/algebraic evaluator with brackets, `=`, unary/postfix functions, factorial, memory keys, DEG/RAD state, fresh-result digit entry and math-error recovery |

---

## Workflows

### A Day in Sankhya

```mermaid
sequenceDiagram
    autonumber
    actor Learner
    participant UI as Route view
    participant Eng as Domain engine
    participant Repo as Repository
    participant DB as IndexedDB

    Learner->>UI: Open Sankhya
    UI->>Repo: ensureSeeded()
    Repo->>DB: Seed syllabus, questions, formulas, settings once
    UI->>Eng: buildMissionQueue() · calculateReadiness()
    Eng-->>UI: ROI-ordered missions + readiness
    Learner->>UI: Start a 25-min mission (Atelier / Practice / Mock)
    UI->>Eng: Score response · update mastery · schedule FSRS card
    Eng-->>UI: Marks, explanation, next due date
    UI->>Repo: Persist attempt, card, error, study block
    Repo->>DB: Write batch
    DB-->>UI: Live queries refresh readiness, queue and planner
    Learner->>UI: Evening review — due cards + Error Vault
```

**Suggested daily loop**

1. **Morning (2 min)** — open the Flight Deck, read the mission queue, start a 25-minute Pomodoro.
2. **Focus block (25 min)** — follow the first mission: Concept Atelier layers for new topics, Practice Arena for weak/decayed topics.
3. **Close the loop (5 min)** — tag every miss with a root cause; the mistake becomes an FSRS card and an Error Vault item.
4. **Deep work (90 min, 2–3× per week)** — sit a sectional or full CBT mock; review the post-mock analyzer and remediate.
5. **Evening review (15 min)** — clear due FSRS cards and resolve Error Vault items. Open the Planner to confirm tomorrow's runway.

### CBT Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> InProgress: Launch full / sectional / sprint
    InProgress --> InProgress: Select answer · clear response · mark for review · save & next
    InProgress --> Submitted: Submit paper
    InProgress --> Submitted: Timer reaches 00:00 — auto-submit
    Submitted --> Analyzed: Score + negative drag + section scorecard + pace quadrants
    Analyzed --> Remediation: Errors → Error Vault · misses → FSRS cards
    Remediation --> [*]
```

- **Palette states:** `NOT_VISITED`, `NOT_ANSWERED`, `ANSWERED`, `MARKED_FOR_REVIEW`, `ANSWERED_AND_MARKED_FOR_REVIEW`.
- **Resume semantics:** the running session is stored in IndexedDB. Leaving the runner does not pause the countdown; the Mock Lab offers *Resume CBT* or *Discard*.
- **Scoring:** unanswered = 0; wrong MCQ = −marks/3; MSQ requires an exact option set with no negative marking; NAT is accepted inside its tolerance window with no negative marking.

### Tutor Fallback Chain

```mermaid
flowchart TD
    A["Tutor message or hint request"] --> B["POST /api/tutor"]
    B --> C{"Strict Zod schema valid?"}
    C -- "No" --> D["400 — capped issue list"]
    C -- "Yes" --> E{"Provider configured and ready?"}
    E -- "No" --> F["localTutorReply() — on-device engine"]
    E -- "Yes" --> G["Provider call with guardrailed system prompt"]
    G --> H{"Success within 45 s?"}
    H -- "Yes" --> I["Reply with x-tutor-source: provider"]
    H -- "No" --> F
    F --> J["Reply with x-tutor-source: local"]
```

Generated questions go through an even stricter funnel: the model output is parsed, each item is validated against `generatedQuestionSchema` **and** the canonical `questionSchema`, malformed items are rejected with reasons returned to Question Studio, and accepted items are labelled `AI_SYNTHESIZED` / `UNVERIFIED`. They are stored only after the learner reviews and approves them, and `saveGeneratedQuestions()` re-validates the batch and refuses unlabelled or duplicate items — never saved as verified PYQs.

### Quality Gates

```mermaid
flowchart LR
    A["npm run verify"] --> B["typecheck<br/>tsc --noEmit"]
    B --> C["lint<br/>eslint ."]
    C --> D["test<br/>vitest run · 13 suites · 76 tests"]
    D --> E["build<br/>next build · 12 pages + 2 APIs"]
```

Each gate must pass before the next runs — a single command validates types, style, behaviour and production compilation. The same gates run in GitHub Actions CI (`.github/workflows/ci.yml`) on pushes and pull requests to `main`.

---

## Tech Stack

| Area | Choice | Why |
| :--- | :--- | :--- |
| **Framework** | Next.js 16.5 (App Router, Turbopack) | Route-level code splitting, server route handlers for AI, static prerendering for every page |
| **UI runtime** | React 19.3 + TypeScript 5.9 | Strict typing across domain models and strict Zod schemas at boundaries |
| **Styling** | Tailwind CSS 4.3 + CSS custom properties | Tokenised "Academic Atelier" design system with two themes |
| **Local database** | Dexie 4.4 over IndexedDB + `dexie-react-hooks` | Transactional local storage with live reactive queries |
| **Client state** | Zustand 5.1 | Small UI store for overlays (command palette, tutor dock, calculator) |
| **Validation** | Zod 4.6 | Strict schemas for questions, settings, backups, AI requests and responses |
| **Math rendering** | KaTeX + `react-markdown` + `remark-math` + `rehype-katex` | Fast LaTeX in lessons, questions, formulas and tutor replies |
| **Diagrams & charts** | `@xyflow/react`, Recharts | Interactive syllabus DAG and lab visualisations |
| **Components** | Radix UI primitives, `cmdk`, `lucide-react`, `framer-motion` | Accessible dialogs/tooltips/sliders + command palette |
| **In-browser compute** | `sql.js` (SQLite WASM), `pdfjs-dist` | Real SQL lab and client-side PDF text extraction without a server |
| **PWA** | Web App Manifest + custom service worker | Installable, offline-ready app shell |
| **Testing** | Vitest 3.2.7 + `fake-indexeddb` | Fast unit, regression, full-flow and repository tests in Node |
| **CI** | GitHub Actions | Typecheck, lint, test and production build on every push and PR |

---

## Getting Started

**Requirements:** Node.js **≥ 22.12** and npm.

```bash
# 1. Install dependencies
npm install

# 2. Run the development server
npm run dev
# → http://localhost:3000

# 3. Produce a production build and serve it
npm run build
npm run start

# 4. Run the full quality gate (typecheck + lint + tests + build)
npm run verify
```

**Environment variables:** none required. Sankhya ships with no server database and makes no outbound requests unless you explicitly configure an AI provider in **Settings → AI Tutor (BYOK)**.

> **Note on storage:** progress is stored per browser profile in IndexedDB. Use **Settings → Backup → Export JSON** to move progress between devices, and **Import** to restore it.

> **Note for `sql.js` with Turbopack:** `next.config.ts` aliases Node built-ins (`fs`, `path`, `crypto`) to an empty browser module so `sql.js` can load its WASM binary cleanly in the client bundle.

---

## Project Structure

```text
sankhya/
├── docs/
│   └── screenshots/                 # Captures used in this README
├── public/
│   ├── icon.svg                     # App icon
│   ├── manifest.webmanifest         # PWA manifest
│   ├── sw.js                        # Network-first offline service worker
│   ├── pdf.worker.min.mjs           # pdf.js worker for client-side PDF extraction
│   └── sql-wasm.wasm                # SQLite WASM binary (sql.js)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── tutor/route.ts       # Socratic tutor + local fallback
│   │   │   └── generate/route.ts    # Guarded AI question generation
│   │   ├── atelier/ … settings/     # 12 page routes
│   │   ├── globals.css              # Academic Atelier tokens & components
│   │   └── layout.tsx               # Fonts, metadata, viewport, PWA hooks
│   ├── components/
│   │   ├── shell/                   # App shell, command palette, syllabus rail
│   │   ├── dashboard/               # Flight Deck
│   │   ├── atelier/                 # 5-layer concept view + tutor dock
│   │   ├── practice/                # Arena, answer inputs, calculator
│   │   ├── mocks/                   # Mock lab, CBT runner, analyzer
│   │   ├── review/                  # Error Vault, FSRS deck, formula bank
│   │   ├── planner/                 # 4-phase countdown planner
│   │   ├── labs/                    # 7 interactive sandboxes
│   │   ├── diagnostic/  ingest/  settings/
│   │   └── ui/                      # Button, card, dialog, math, toast, …
│   ├── data/
│   │   ├── syllabus/                # 8 sections · 42 modules · 215 topics
│   │   ├── questions/               # 199 curated questions covering all 215 topics (MCQ/MSQ/NAT)
│   │   └── formulas.ts              # 18 seeded formulas
│   ├── db/
│   │   ├── database.ts              # Dexie schema (14 tables)
│   │   ├── local-repository.ts      # Settings, diagnostics, backup export/import
│   │   ├── schemas.ts               # Strict Zod schemas
│   │   ├── seed.ts                  # Idempotent first-run seeding
│   │   └── types.ts                 # Domain type definitions
│   ├── hooks/                       # useAppData, useUIStore, useNow
│   └── lib/                         # Pure domain engines (see table above)
├── .github/workflows/ci.yml         # Typecheck, lint, test, build CI
├── tests/                           # 13 Vitest suites · 76 tests
├── next.config.ts
├── vitest.config.ts
└── package.json
```

---

## Routes & API

| Route | Surface | Purpose |
| :--- | :--- | :--- |
| `/` | Flight Deck | Countdown, readiness, adaptive mission queue, section ROI, rhythm |
| `/syllabus` | Syllabus Map | Prerequisite DAG + filterable topic tree |
| `/atelier` | Concept Atelier | 5-layer micro-topic workspace, notes, formulas, tutor |
| `/practice` | Practice Arena | Untimed, speed sprint and trap-hunter drilling |
| `/mocks` | CBT Mock Lab | Launch, resume or discard mocks; mock history |
| `/mocks/[id]` | CBT Runner | Exam-mode paper with timer, palette and calculator |
| `/review` | Memory & Errors | Error Vault, FSRS review deck, Formula & Theorem Bank |
| `/planner` | Adaptive Planner | 4-phase day-by-day plan and focus timers |
| `/labs` | Visual Labs | 7 live interactive sandboxes |
| `/ingest` | Knowledge Ingestion | Local PDF / Markdown / text parsing and notes |
| `/diagnostic` | Diagnostic | 20-minute baseline test or self-rating calibration |
| `/settings` | Settings | Exam window, capacity, theme, provider, backup/reset |
| `POST /api/tutor` | Route handler | Validated Socratic tutor with provider + local fallback |
| `POST /api/generate` | Route handler | Strictly validated AI question generation (BYOK only) |

Keyboard: **⌘/Ctrl + K** opens the command palette for instant navigation and tools; **Esc** closes overlays.

---

## Testing & Quality Gates

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run test        # vitest run — 13 files, 76 tests
npm run test:watch  # vitest in watch mode
npm run build       # next build — 12 pages + 2 route handlers
npm run verify      # all of the above, in order
```

| Test suite | What it protects |
| :--- | :--- |
| `exam.test.ts` | Exam date validation, countdown, DA1/DA2 instants, MCQ/MSQ/NAT scoring and negative marking |
| `fsrs.test.ts` | Retrievability curve, card creation, rating updates, due sorting, exam-clamped intervals |
| `readiness.test.ts` | Mastery formula, 5-state thresholds, prerequisite unlock at 60%, readiness aggregation |
| `planner.test.ts` | 4-phase allocation, rest/mock placement, due-review-first ordering, capacity limits |
| `practice.test.ts` | Practice session construction, filters, hint/confidence handling |
| `mocks.test.ts` | Mock assembly by pattern/mode, submission scoring, palette states, analyzer output |
| `dashboard.test.ts` | Mission queue ordering and section ROI matrix |
| `calculator.test.ts` | Algebraic/infix evaluator with brackets, `=`, functions, memory, fresh-result typing and error clearing |
| `study-actions.test.ts` | Study block timers, attempt logging, mastery layer updates, FSRS card creation, mock/diagnostic remediation |
| `schemas-and-repo.test.ts` | Strict Zod schemas, Dexie repository round-trips via `fake-indexeddb`, transactional imports, backup API-key redaction |
| `regressions.test.ts` | Bug regressions: blank mocks, mastery inflation, planner phases/capacity, FSRS first-Good values, seed/recovery, IST bucketing, API lockdown, unified mastery |
| `generated-questions.test.ts` | AI question persistence guardrails, candidate validation/rejection reasons, `/api/generate` schema funnel |
| `full-flow.test.ts` | End-to-end practice miss → Error Vault + FSRS review → hinted retry mastery, and mock analysis → automatic remediation |

CI runs the same gates on Ubuntu with Node 22.13 (`typecheck` → `lint` → `test` → `build`).

**Current status:** `npm run verify` is green — TypeScript clean, ESLint clean (0 warnings), **76/76 tests passing**, production build succeeds for all 12 page routes and both API handlers.

---

## Design System

The UI follows an **Academic Atelier** aesthetic: editorial serifs for headings, a calm monospace for data, generous whitespace and restrained accents. Everything is driven by CSS custom properties in `src/app/globals.css`.

| Token group | Obsidian Slate (dark) | Warm Paper (light) |
| :--- | :--- | :--- |
| Canvas / surface | `#0B0D12` deep slate | `#F8F6F1` warm paper |
| Ink / muted | Soft editorial off-white | Deep warm ink |
| Accent | Teal-mint and amber signals | Same semantic hues, tuned for light surfaces |
| Typography | Newsreader (display), Inter (UI), JetBrains Mono (data) | Same family pair |
| Math | KaTeX everywhere — lessons, questions, formulas, tutor replies | Same |

- **Semantic state colours** — five mastery states share one colour language across tree, DAG, matrix and atelier.
- **Accessible primitives** — Radix Dialog/Tooltip/Slider, labelled controls, visible focus rings, reduced-motion-friendly animation.
- **Command palette** — `cmdk` inside a Radix dialog for keyboard-first navigation.

<p align="center">
  <img src="docs/screenshots/theme-warm-paper.png" alt="Flight Deck in the Warm Paper light theme" width="700" />
</p>

---

## Privacy & Data Ownership

- **No accounts, no analytics, no third-party trackers.**
- **All progress is stored locally** in IndexedDB. Your syllabus state, errors, notes and mocks never leave the browser unless you export them.
- **Backups are explicit and safe** — Settings exports a JSON snapshot with provider API keys redacted. Import strictly validates every row through Zod inside a transaction, rejects unknown fields or malformed rows without touching existing data, and startup recovers from a corrupt settings row.
- **BYOK is opt-in and constrained** — provider keys are stored only in your local database and used by the local `/api/tutor` and `/api/generate` route handlers. Both routes reject cross-site requests, and endpoint URLs are allowlisted to official provider hosts (or loopback for Ollama).
- **Client-side file parsing** — PDF, Markdown and text ingestion runs in the browser; uploaded files are not sent to a server.

---

## Honest Notes & Limitations

- The 199 curated practice questions are **GATE-calibrated practice items** (`CURATED_SEED`), not verified previous-year papers. They cover all 215 micro-topics but most topics have only one or two items, so real exam readiness still benefits from mocks, AI-generated practice and spaced review. No question claims a year unless `source` is `VERIFIED_PYQ` with year metadata.
- The local tutor is a deterministic, rule-based fallback — useful for hints and Socratic nudges, not a substitute for a strong LLM. Add a provider key for full explanations.
- Mock scores are **pace and calibration signals**, not predicted GATE marks. The readiness score is an evidence-weighted study heuristic that averages all five mastery layers (with missing layers counted as zero) plus the diagnostic baseline when present.
- Data is per browser profile. Clearing site data or using a different browser/device will not carry progress automatically — export a backup first. Exported backups omit API keys by design, so re-enter a provider key after restoring on a new device.
- The AI question generator is strict by design: malformed or schema-invalid items are rejected with reasons rather than guessed at, accepted candidates require manual approval, and saved AI items stay flagged `UNVERIFIED` until you verify them independently.

---

## Roadmap

- [ ] More curated questions per covered topic (all 215 are covered; deepen MSQ sets and two-mark NAT items)
- [ ] Optional encrypted sync/sync-adapter behind the existing repository interface
- [ ] Import verified PYQ papers with year/session metadata and a verification workflow
- [ ] Spaced-repetition analytics: retention curve over time and lapse heatmap
- [ ] Shareable study plans (export planner blocks as ICS)
- [ ] End-to-end Playwright coverage for the daily loop and CBT runner
- [ ] Review workflow for AI-generated questions (edit/promote to curated or delete in bulk)

---

## License

Released under the [MIT License](LICENSE). Built with care for deliberate study.
