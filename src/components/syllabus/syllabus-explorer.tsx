"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, GitBranch, ListTree, Search, Sparkles, X } from "lucide-react";
import { useAppData } from "@/hooks/use-app-data";
import { MASTERY_LAYER_NAMES, type MasteryStatus, type SectionId } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { MASTERY_STATE_LABEL, masteryState, nextRecommendedNode, nodeMastery, prerequisitesMet, type MasteryState } from "@/lib/readiness";
import { MASTERY_COLOR, SECTION_COLOR, SECTION_TITLES } from "@/lib/presentation";
import { MathText } from "@/components/ui/math-text";
import { ProgressBar } from "@/components/ui/progress";

const DagCanvas = dynamic(() => import("./dag-canvas").then((mod) => mod.DagCanvas), {
  ssr: false,
  loading: () => <div className="shimmer h-[600px] w-full" />,
});

const STATE_FILTERS: Array<"ALL" | MasteryState> = ["ALL", "UNSTARTED", "FRAGILE", "LEARNING", "STRONG", "MASTERED"];

const LAYER_STATUS_LABEL: Record<MasteryStatus, string> = { UNSTARTED: "Not started", LEARNING: "In progress", COMPLETE: "Complete" };

export function SyllabusExplorer() {
  const data = useAppData();
  const searchParams = useSearchParams();
  const initialSection = searchParams.get("section");
  const [view, setView] = useState<"graph" | "tree">("graph");
  const [sectionFilter, setSectionFilter] = useState<"ALL" | SectionId>(
    SYLLABUS_SECTIONS.some((section) => section.id === initialSection) ? (initialSection as SectionId) : "ALL",
  );
  const [stateFilter, setStateFilter] = useState<"ALL" | MasteryState>("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("node"));

  const nodes = useMemo(() => data?.nodes ?? [], [data?.nodes]);
  const topics = useMemo(() => nodes.filter((node) => node.kind === "topic"), [nodes]);
  const recommended = useMemo(() => nextRecommendedNode(nodes), [nodes]);
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return topics.filter((node) => {
      if (sectionFilter !== "ALL" && node.sectionId !== sectionFilter) return false;
      if (stateFilter !== "ALL" && masteryState(node) !== stateFilter) return false;
      if (query && !`${node.title} ${node.description}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [topics, sectionFilter, stateFilter, search]);

  if (!data) return <div className="shimmer h-96" aria-busy="true" />;

  const graphNodes = sectionFilter === "ALL" ? nodes : nodes.filter((node) => node.sectionId === sectionFilter);

  return (
    <div className="space-y-5">
      <header className="page-head">
        <div>
          <p className="eyebrow">Interactive syllabus map · prerequisite DAG</p>
          <h1 className="page-title mt-1">The whole mountain, one view.</h1>
          <p className="mt-2 max-w-[64ch] text-[13px] leading-relaxed text-muted">
            Every topic is a node; edges are real prerequisite gates. Nodes unlock once prerequisites reach 60% mastery, while the pulsing node is your highest-ROI next step.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="seg" role="tablist" aria-label="Syllabus view">
            <button role="tab" aria-selected={view === "graph"} data-active={view === "graph"} className="seg-item" onClick={() => setView("graph")}><GitBranch size={13} /> Node graph</button>
            <button role="tab" aria-selected={view === "tree"} data-active={view === "tree"} className="seg-item" onClick={() => setView("tree")}><ListTree size={13} /> Filterable tree</button>
          </div>
        </div>
      </header>

      <div className="panel flex flex-wrap items-center gap-2 p-3">
        <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border bg-canvas px-2.5 py-1.5">
          <Search size={13} className="text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search topics…"
            aria-label="Search syllabus topics"
            className="w-full bg-transparent text-xs outline-none placeholder:text-faint"
          />
        </label>
        <select
          className="select !w-auto !py-1.5 text-xs"
          value={sectionFilter}
          onChange={(event) => setSectionFilter(event.target.value as "ALL" | SectionId)}
          aria-label="Filter by section"
        >
          <option value="ALL">All sections</option>
          {SYLLABUS_SECTIONS.map((section) => (
            <option key={section.id} value={section.id}>{String(section.number).padStart(2, "0")} · {section.shortTitle}</option>
          ))}
        </select>
        <select
          className="select !w-auto !py-1.5 text-xs"
          value={stateFilter}
          onChange={(event) => setStateFilter(event.target.value as "ALL" | MasteryState)}
          aria-label="Filter by mastery state"
        >
          {STATE_FILTERS.map((state) => <option key={state} value={state}>{state === "ALL" ? "All mastery states" : MASTERY_STATE_LABEL[state]}</option>)}
        </select>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[10px] text-muted">
          {(["FRAGILE", "LEARNING", "STRONG", "MASTERED"] as const).map((state) => (
            <span key={state} className="flex items-center gap-1"><span className="dot" style={{ background: MASTERY_COLOR[state] }} /> {MASTERY_STATE_LABEL[state]}</span>
          ))}
        </div>
      </div>

      {view === "graph" ? (
        <div className="space-y-3">
          <DagCanvas nodes={graphNodes} recommendedId={recommended?.id ?? null} onSelect={setSelectedId} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>{filtered.length} of {topics.length} topics match the current filters. Click any node for its 5-layer status and actions.</span>
            {recommended && (
              <Link href={`/atelier?node=${encodeURIComponent(recommended.id)}`} className="flex items-center gap-1.5 font-semibold text-accent">
                <Sparkles size={12} /> Recommended: {recommended.title} <ArrowRight size={12} />
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {SYLLABUS_SECTIONS.map((section) => {
            const sectionTopics = filtered.filter((node) => node.sectionId === section.id);
            if (!sectionTopics.length) return null;
            return (
              <section key={section.id} className="panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="dot" style={{ background: SECTION_COLOR[section.accent] }} />
                    <h2 className="font-serif text-lg">{typeof section.number === "number" ? `Section ${section.number} · ` : ""}{section.title}</h2>
                  </div>
                  <span className="badge">{sectionTopics.length} topic{sectionTopics.length === 1 ? "" : "s"}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr><th>Micro-topic</th><th>Mastery</th><th>State</th><th>Weightage</th><th>Est. min</th><th>Prerequisites</th></tr>
                    </thead>
                    <tbody>
                      {sectionTopics.map((node) => {
                        const state = masteryState(node);
                        const locked = !prerequisitesMet(node, byId);
                        return (
                          <tr key={node.id} className="cursor-pointer" onClick={() => setSelectedId(node.id)}>
                            <td>
                              <p className="text-[12px] font-medium">{node.title}</p>
                              <p className="mt-0.5 text-[10px] text-faint">{node.prereqIds.length ? `${node.prereqIds.length} prereq edge${node.prereqIds.length === 1 ? "" : "s"}` : "Entry point"}{locked ? " · locked" : ""}</p>
                            </td>
                            <td className="min-w-[120px]">
                              <div className="flex items-center gap-2">
                                <ProgressBar value={nodeMastery(node)} tone={nodeMastery(node) >= 85 ? "sage" : nodeMastery(node) >= 50 ? "accent" : "amber"} className="w-16" />
                                <span className="num text-[11px]">{nodeMastery(node)}%</span>
                              </div>
                            </td>
                            <td><span className="badge" style={{ color: MASTERY_COLOR[state], borderColor: "transparent", background: "var(--surface-2)" }}>{MASTERY_STATE_LABEL[state]}</span></td>
                            <td className="text-[11px] capitalize">{node.weightageTier.toLowerCase()}</td>
                            <td className="num text-[11px]">{node.estimatedMinutes}</td>
                            <td className="text-[11px] text-muted">{node.prereqIds.length ? node.prereqIds.map((id) => byId.get(id)?.title ?? id).slice(0, 2).join(", ") : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
          {!filtered.length && <p className="panel p-8 text-center text-sm text-muted">No topics match these filters.</p>}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/45" role="presentation" onClick={() => setSelectedId(null)}>
          <aside
            className="animate-rise absolute inset-y-0 right-0 flex w-[min(430px,100vw)] flex-col border-l bg-surface shadow-2xl"
            role="dialog" aria-label={`${selected.title} details`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
              <div>
                <p className="eyebrow">{SECTION_TITLES[selected.sectionId]}</p>
                <h2 className="mt-1 font-serif text-2xl leading-tight">{selected.title}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="badge" style={{ color: MASTERY_COLOR[masteryState(selected)], background: "var(--surface-2)", borderColor: "transparent" }}>{MASTERY_STATE_LABEL[masteryState(selected)]} · {nodeMastery(selected)}%</span>
                  <span className="badge">{selected.weightageTier.toLowerCase()} weightage</span>
                  <span className="badge">{selected.estimatedMinutes} min</span>
                  {recommended?.id === selected.id && <span className="badge badge-accent"><Sparkles size={10} /> Recommended</span>}
                </div>
              </div>
              <button className="icon-button" onClick={() => setSelectedId(null)} aria-label="Close details"><X size={17} /></button>
            </div>

            <div className="scroll-area flex-1 space-y-5 px-5 py-4">
              <div>
                <p className="eyebrow">Syllabus scope</p>
                <MathText className="mt-2 text-[12.5px] text-muted">{selected.description}</MathText>
              </div>

              <div>
                <p className="eyebrow mb-2">Five mastery layers</p>
                <div className="space-y-1.5">
                  {selected.masteryLayers.map((layer) => (
                    <div key={layer.layer} className="flex items-center justify-between gap-2 rounded-lg border bg-canvas px-3 py-2">
                      <span className="flex min-w-0 items-center gap-2 text-[11.5px]">
                        {layer.status === "COMPLETE" ? <CheckCircle2 size={13} className="shrink-0 text-[color:var(--sage)]" /> : <span className="num grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] text-muted">{layer.layer}</span>}
                        <span className="truncate">{MASTERY_LAYER_NAMES[layer.layer - 1]}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-[10.5px] text-muted">
                        {layer.score !== null && <span className="num font-mono">{layer.score}%</span>}
                        <span>{LAYER_STATUS_LABEL[layer.status]}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selected.prereqIds.length > 0 && (
                <div>
                  <p className="eyebrow mb-2">Prerequisites</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.prereqIds.map((id) => {
                      const prerequisite = byId.get(id);
                      return (
                        <button
                          key={id}
                          onClick={() => { if (prerequisite) setSelectedId(prerequisite.id); }}
                          className="chip"
                        >
                          {prerequisite?.title ?? id} <span className="num text-[10px] text-accent">{prerequisite ? `${nodeMastery(prerequisite)}%` : "—"}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selected.examTrapNotes.length > 0 && (
                <div className="callout callout-trap">
                  <p className="eyebrow text-[color:var(--danger)]">GATE trap callouts</p>
                  <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed">
                    {selected.examTrapNotes.map((trap) => <li key={trap}>· {trap}</li>)}
                  </ul>
                </div>
              )}

              {selected.isPoissonCrossTag && (
                <p className="rounded-lg border bg-[var(--amber-soft)] px-3 py-2 text-[11px] text-muted">Cross-tagged reference: Poisson is a discrete distribution even though it is often indexed beside continuous families.</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 border-t px-5 py-4">
              <Link href={`/atelier?node=${encodeURIComponent(selected.id)}`} className="button button-primary button-sm">
                Launch Atelier <ArrowRight size={13} />
              </Link>
              <Link href={`/practice?node=${encodeURIComponent(selected.id)}&mode=UNTIMED`} className="button button-outline button-sm">Drill linked questions</Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
