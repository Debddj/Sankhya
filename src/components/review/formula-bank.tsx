"use client";
import { useMemo, useState } from "react";
import {
  Download, Pencil, Pin, Plus, Printer, Search, Trash2, X,
} from "lucide-react";
import type { FormulaEntry, SectionId, SyllabusNode } from "@/db/types";
import { SYLLABUS_SECTIONS } from "@/data/syllabus";
import { SECTION_TITLE } from "@/lib/presentation";
import { deleteFormula, toggleFormulaPin, upsertFormula } from "@/lib/study-actions";
import { createId } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { MathText } from "@/components/ui/math-text";
import { toast } from "@/components/ui/toast";

interface FormulaDraft {
  id: string | null;
  title: string;
  sectionId: SectionId;
  nodeId: string;
  formulaLatex: string;
  note: string;
}

const EMPTY_DRAFT: FormulaDraft = {
  id: null,
  title: "",
  sectionId: "probability-statistics",
  nodeId: "",
  formulaLatex: "",
  note: "",
};

function buildMarkdown(entries: FormulaEntry[]) {
  const lines = ["# Sankhya · Formula & Theorem Vault", ""];
  for (const section of SYLLABUS_SECTIONS) {
    const inSection = entries.filter((entry) => entry.sectionId === section.id);
    if (!inSection.length) continue;
    lines.push(`## ${section.title}`, "");
    for (const entry of inSection) {
      lines.push(`### ${entry.title}${entry.pinned ? " (pinned)" : ""}`, "", entry.formulaLatex, "");
      if (entry.note) lines.push(`> ${entry.note}`, "");
    }
  }
  return lines.join("\n");
}

export function FormulaBank({ formulas, nodes }: { formulas: FormulaEntry[]; nodes: SyllabusNode[] }) {
  const [sectionId, setSectionId] = useState<SectionId | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<FormulaDraft>(EMPTY_DRAFT);

  const topics = useMemo(() => nodes.filter((node) => node.kind === "topic").sort((a, b) => a.order - b.order), [nodes]);
  const nodeTitle = useMemo(() => new Map(nodes.map((node) => [node.id, node.title])), [nodes]);
  const sectionCounts = useMemo(() => {
    const map = new Map<SectionId, number>();
    for (const entry of formulas) map.set(entry.sectionId, (map.get(entry.sectionId) ?? 0) + 1);
    return map;
  }, [formulas]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return formulas
      .filter((entry) => sectionId === "ALL" || entry.sectionId === sectionId)
      .filter((entry) => !pinnedOnly || entry.pinned)
      .filter((entry) => {
        if (!needle) return true;
        return [entry.title, entry.note, entry.formulaLatex, SECTION_TITLE[entry.sectionId]]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.title.localeCompare(b.title);
      });
  }, [formulas, sectionId, pinnedOnly, query]);

  const pinnedCount = formulas.filter((entry) => entry.pinned).length;

  function openAdd() {
    const firstTopic = topics.find((topic) => topic.sectionId === "probability-statistics") ?? topics[0];
    setDraft({
      ...EMPTY_DRAFT,
      sectionId: firstTopic?.sectionId ?? "probability-statistics",
      nodeId: firstTopic?.id ?? "",
    });
    setDialogOpen(true);
  }

  function openEdit(entry: FormulaEntry) {
    setDraft({
      id: entry.id,
      title: entry.title,
      sectionId: entry.sectionId,
      nodeId: entry.nodeId,
      formulaLatex: entry.formulaLatex,
      note: entry.note,
    });
    setDialogOpen(true);
  }

  function setDraftSection(next: SectionId) {
    const firstTopic = topics.find((topic) => topic.sectionId === next);
    setDraft((current) => ({
      ...current,
      sectionId: next,
      nodeId: firstTopic?.id ?? current.nodeId,
    }));
  }

  async function handleSave() {
    const title = draft.title.trim();
    const formulaLatex = draft.formulaLatex.trim();
    if (!title || !formulaLatex) {
      toast("Add a title and a formula (wrap LaTeX math in $…$).");
      return;
    }
    if (!draft.nodeId) {
      toast("Pick a syllabus topic to anchor this formula.");
      return;
    }
    try {
      await upsertFormula({
        id: draft.id ?? createId("formula"),
        sectionId: draft.sectionId,
        nodeId: draft.nodeId,
        title,
        formulaLatex,
        note: draft.note.trim(),
      });
      setDialogOpen(false);
      toast(draft.id ? "Formula updated." : "Formula added to the vault.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save this formula.");
    }
  }

  async function handlePin(entry: FormulaEntry) {
    try {
      await toggleFormulaPin(entry.id);
      toast(entry.pinned ? "Unpinned from the quick sheet." : "Pinned to the quick sheet.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not update this pin.");
    }
  }

  async function handleDelete(entry: FormulaEntry) {
    try {
      await deleteFormula(entry.id);
      toast(`Removed “${entry.title}”.`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not delete this formula.");
    }
  }

  function handleExport() {
    const exportSet = visible.length ? visible : formulas;
    const blob = new Blob([buildMarkdown(exportSet)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sankhya-formula-sheet.md";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast(`Exported ${exportSet.length} formula${exportSet.length === 1 ? "" : "s"} as Markdown.`);
  }

  const dialogTopics = topics.filter((topic) => topic.sectionId === draft.sectionId);

  return (
    <div className="space-y-4">
      <div className="print-only mb-4">
        <h1 className="font-serif text-2xl">Sankhya · Formula &amp; Theorem Vault</h1>
        <p className="text-[11px] text-muted">
          {sectionId === "ALL" ? "All sections" : SECTION_TITLE[sectionId]} · {visible.length} formulae
        </p>
      </div>

      <section className="no-print panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <span className="sr-only">Search formula vault</span>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="input pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search formulae, notes, sections…"
            />
          </label>
          <button
            type="button"
            className={`button button-sm ${pinnedOnly ? "button-secondary" : "button-outline"}`}
            aria-pressed={pinnedOnly}
            onClick={() => setPinnedOnly((value) => !value)}
          >
            <Pin size={13} /> Pinned only · {pinnedCount}
          </button>
          <button type="button" className="button button-outline button-sm" onClick={() => window.print()}>
            <Printer size={13} /> Print / PDF
          </button>
          <button type="button" className="button button-outline button-sm" onClick={handleExport}>
            <Download size={13} /> Export Markdown
          </button>
          <button type="button" className="button button-primary button-sm" onClick={openAdd}>
            <Plus size={13} /> Add formula
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Formula sections">
          <button
            type="button"
            role="tab"
            aria-selected={sectionId === "ALL"}
            data-active={sectionId === "ALL"}
            className="chip"
            onClick={() => setSectionId("ALL")}
          >
            All sections <span className="num opacity-70">{formulas.length}</span>
          </button>
          {SYLLABUS_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              role="tab"
              aria-selected={sectionId === section.id}
              data-active={sectionId === section.id}
              className="chip"
              onClick={() => setSectionId(section.id)}
            >
              {section.shortTitle} <span className="num opacity-70">{sectionCounts.get(section.id) ?? 0}</span>
            </button>
          ))}
        </div>
      </section>

      {visible.length === 0 ? (
        <section className="panel p-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--accent-soft)] text-accent"><X size={20} /></span>
          <h2 className="mt-3 font-serif text-2xl">{formulas.length ? "No formulae match this filter" : "Your formula vault is empty"}</h2>
          <p className="mx-auto mt-2 max-w-[50ch] text-[12px] leading-relaxed text-muted">
            {formulas.length
              ? "Clear the search, switch sections, or turn off the pinned-only filter."
              : "Add your first high-yield formula or theorem with LaTeX — then pin it for rapid revision and print a clean sheet."}
          </p>
          <button type="button" className="button button-primary button-sm mt-4" onClick={openAdd}>
            <Plus size={13} /> Add formula
          </button>
        </section>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map((entry) => (
            <li key={entry.id} className={`panel p-4 ${entry.pinned ? "border-[color:var(--accent)]" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {entry.pinned && <span className="badge badge-accent"><Pin size={10} /> Pinned</span>}
                    <span className="badge">{SECTION_TITLE[entry.sectionId]}</span>
                  </div>
                  <h3 className="mt-1.5 font-serif text-lg leading-snug">{entry.title}</h3>
                  <p className="mt-0.5 text-[10px] text-faint">{nodeTitle.get(entry.nodeId) ?? entry.nodeId}</p>
                </div>
                <div className="no-print flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    className={`icon-button ${entry.pinned ? "text-accent" : ""}`}
                    aria-label={entry.pinned ? `Unpin ${entry.title}` : `Pin ${entry.title}`}
                    aria-pressed={entry.pinned}
                    title={entry.pinned ? "Unpin from quick sheet" : "Pin to quick sheet"}
                    onClick={() => void handlePin(entry)}
                  >
                    <Pin size={14} fill={entry.pinned ? "currentColor" : "none"} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit ${entry.title}`}
                    title="Edit"
                    onClick={() => openEdit(entry)}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${entry.title}`}
                    title="Delete"
                    onClick={() => void handleDelete(entry)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div className="sunken mt-3 overflow-x-auto px-3.5 py-3">
                <MathText className="text-[13.5px]">{entry.formulaLatex}</MathText>
              </div>
              {entry.note && <MathText className="mt-2 text-[11.5px] leading-relaxed text-muted">{entry.note}</MathText>}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title={draft.id ? "Edit formula" : "Add formula"}
          description="Formulae render through KaTeX. Wrap inline LaTeX in $…$ so it renders cleanly on the printed sheet."
        >
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="field-label">Title</span>
              <input
                className="input mt-1.5"
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                placeholder="Bayes' theorem"
                maxLength={100}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Section</span>
                <select
                  className="select mt-1.5"
                  value={draft.sectionId}
                  onChange={(event) => setDraftSection(event.target.value as SectionId)}
                >
                  {SYLLABUS_SECTIONS.map((section) => (
                    <option key={section.id} value={section.id}>{section.title}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">Topic</span>
                <select
                  className="select mt-1.5"
                  value={draft.nodeId}
                  onChange={(event) => setDraft((current) => ({ ...current, nodeId: event.target.value }))}
                >
                  {dialogTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="field-label">Formula (Markdown + LaTeX)</span>
              <textarea
                rows={3}
                className="textarea mt-1.5 font-mono text-[12px]"
                value={draft.formulaLatex}
                onChange={(event) => setDraft((current) => ({ ...current, formulaLatex: event.target.value }))}
                placeholder="$P(A\\mid B)=\\frac{P(B\\mid A)P(A)}{P(B)}$"
              />
            </label>
            {draft.formulaLatex.trim() && (
              <div className="sunken px-3.5 py-3">
                <p className="eyebrow mb-1.5">Live preview</p>
                <MathText className="text-[13px]">{draft.formulaLatex}</MathText>
              </div>
            )}
            <label className="block">
              <span className="field-label">Boundary condition / memory hook</span>
              <textarea
                rows={2}
                className="textarea mt-1.5"
                value={draft.note}
                onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))}
                placeholder="When does this formula apply — and when does it fail?"
              />
            </label>
            <div className="flex justify-end gap-2 border-t pt-4">
              <button type="button" className="button button-ghost button-sm" onClick={() => setDialogOpen(false)}>Cancel</button>
              <button type="button" className="button button-primary button-sm" onClick={() => void handleSave()}>
                {draft.id ? "Save changes" : "Add formula"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
