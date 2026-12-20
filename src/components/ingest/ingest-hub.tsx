"use client";
import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookOpen, ChevronDown, ChevronUp, FileText, FileUp, GraduationCap, LoaderCircle,
  Save, Search, ShieldCheck, Trash2,
} from "lucide-react";
import { db } from "@/db/database";
import type { KnowledgeDocument } from "@/db/types";
import { deleteKnowledgeDocument, saveKnowledgeDocument } from "@/lib/study-actions";
import { MathText } from "@/components/ui/math-text";
import { toast } from "@/components/ui/toast";

type DocKind = KnowledgeDocument["kind"];

const KIND_META: Record<DocKind, { label: string; badge: string; blurb: string }> = {
  NOTES: {
    label: "Personal notes",
    badge: "badge badge-math",
    blurb: "Markdown or plain-text notes, formula derivations, or lecture summaries.",
  },
  PYQ: {
    label: "PYQ vault",
    badge: "badge badge-amber",
    blurb: "Only upload papers you can verify as genuine GATE DA previous-year questions.",
  },
};

const PYQ_YEARS = [2024, 2025, 2026] as const;

function formatCreated(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function wordCount(text: string) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function IngestHub() {
  const documents = useLiveQuery(() => db.documents.orderBy("createdAt").reverse().toArray(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [kind, setKind] = useState<DocKind>("NOTES");
  const [content, setContent] = useState("");
  const [year, setYear] = useState("");
  const [session, setSession] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"ALL" | DocKind>("ALL");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const docs = useMemo(() => documents ?? [], [documents]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return docs
      .filter((doc) => filter === "ALL" || doc.kind === filter)
      .filter((doc) => {
        if (!needle) return true;
        return [
          doc.name, doc.content, doc.metadata.session ?? "", doc.metadata.year?.toString() ?? "",
        ].join(" ").toLowerCase().includes(needle);
      });
  }, [docs, filter, query]);

  const notesCount = docs.filter((doc) => doc.kind === "NOTES").length;
  const pyqCount = docs.filter((doc) => doc.kind === "PYQ").length;
  const totalWords = docs.reduce((sum, doc) => sum + wordCount(doc.content), 0);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    try {
      if (lower.endsWith(".pdf")) {
        setExtracting(true);
        const buffer = await file.arrayBuffer();
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
        const pages: string[] = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const pageText = textContent.items
            .map((item) => ("str" in item ? item.str : ""))
            .filter(Boolean)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          pages.push(`## Page ${pageNumber}\n\n${pageText}`);
        }
        const extracted = pages.join("\n\n").trim();
        if (extracted.replace(/## Page \d+/g, "").trim().length === 0) {
          toast("No selectable text found in this PDF (it may be a scanned image). Paste the text manually instead.");
        } else {
          setContent(extracted);
          if (!name.trim()) setName(baseName.slice(0, 100));
          toast(`Extracted ${pdf.numPages} page${pdf.numPages === 1 ? "" : "s"} from ${file.name}.`);
        }
      } else if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")) {
        const text = await file.text();
        if (!text.trim()) {
          toast("That file is empty.");
        } else {
          setContent(text);
          if (!name.trim()) setName(baseName.slice(0, 100));
          toast(`Loaded ${file.name} (${wordCount(text)} words).`);
        }
      } else {
        toast("Unsupported file type. Choose a PDF, Markdown (.md), or plain-text (.txt) file.");
      }
    } catch (cause) {
      toast(cause instanceof Error ? `Could not read ${file.name}: ${cause.message}` : "Could not read that file.");
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSave() {
    const trimmedName = name.trim();
    const trimmedContent = content.trim();
    if (!trimmedName) {
      toast("Give this document a clear title.");
      return;
    }
    if (!trimmedContent) {
      toast("Paste the content or upload a PDF, Markdown, or text file first.");
      return;
    }
    const metadata: KnowledgeDocument["metadata"] = {};
    if (kind === "PYQ") {
      if (year) metadata.year = Number(year);
      if (session.trim()) metadata.session = session.trim().slice(0, 60);
    }
    setSaving(true);
    try {
      await saveKnowledgeDocument({ name: trimmedName, kind, content: trimmedContent, metadata });
      setName("");
      setContent("");
      setYear("");
      setSession("");
      toast(kind === "PYQ" ? "PYQ paper saved to your local vault." : "Notes saved to your local vault.");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not save this document.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(doc: KnowledgeDocument) {
    try {
      await deleteKnowledgeDocument(doc.id);
      if (expandedId === doc.id) setExpandedId(null);
      toast(`Deleted “${doc.name}”.`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Could not delete this document.");
    }
  }

  return (
    <div className="space-y-6">
      <header className="page-head !mb-0">
        <div>
          <p className="eyebrow">Knowledge ingestion · personal notes · PYQ vault</p>
          <h1 className="page-title mt-1">Bring your own material.</h1>
          <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-muted">
            Paste notes or upload Markdown, plain text, and PDFs. Everything is parsed in this browser and stored locally so practice and tutor sessions can ground themselves in your own material.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="badge badge-math"><BookOpen size={11} /> {notesCount} note set{notesCount === 1 ? "" : "s"}</span>
          <span className="badge badge-amber"><GraduationCap size={11} /> {pyqCount} PYQ paper{pyqCount === 1 ? "" : "s"}</span>
          <span className="badge"><FileText size={11} /> {totalWords.toLocaleString("en-IN")} words stored</span>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="panel p-5 md:p-6" aria-label="Add a document">
          <p className="eyebrow">New document</p>
          <h2 className="section-title mt-0.5">Paste, upload, or extract</h2>

          <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Document kind">
            {(Object.keys(KIND_META) as DocKind[]).map((id) => {
              const meta = KIND_META[id];
              const active = kind === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setKind(id)}
                  className={`flex-1 rounded-xl border px-3.5 py-3 text-left transition-colors ${active ? "border-[color:var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:bg-elevated"}`}
                >
                  <span className={`badge ${meta.badge}`}>{meta.label}</span>
                  <span className="mt-1.5 block text-[10.5px] leading-relaxed text-muted">{meta.blurb}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="field-label">Title</span>
              <input
                className="input mt-1.5"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={kind === "PYQ" ? "GATE DA 2025 · Forenoon paper" : "Probability revision notes — week 3"}
                maxLength={120}
              />
            </label>

            {kind === "PYQ" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="field-label">Exam year</span>
                  <select className="select mt-1.5" value={year} onChange={(event) => setYear(event.target.value)}>
                    <option value="">Year not specified</option>
                    {PYQ_YEARS.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="field-label">Session / shift</span>
                  <input
                    className="input mt-1.5"
                    value={session}
                    onChange={(event) => setSession(event.target.value)}
                    placeholder="Forenoon / Afternoon"
                    maxLength={60}
                  />
                </label>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ingest-content" className="field-label">Content (Markdown with $LaTeX$ supported)</label>
                <div className="flex items-center gap-1.5">
                  {content.trim() && (
                    <button
                      type="button"
                      className="button button-ghost button-sm"
                      onClick={() => setContent("")}
                      disabled={extracting}
                    >
                      Clear text
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button-outline button-sm"
                    disabled={extracting}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {extracting ? <LoaderCircle size={13} className="animate-spin" /> : <FileUp size={13} />}
                    {extracting ? "Reading PDF…" : "Upload PDF / MD / TXT"}
                  </button>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
                className="sr-only"
                aria-label="Upload PDF, Markdown, or text file"
                onChange={(event) => void handleFile(event.target.files?.[0])}
              />
              <textarea
                id="ingest-content"
                className="textarea mt-1.5 min-h-[190px] font-mono text-[12px] leading-relaxed"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder={"Paste your notes or PYQ text here. Markdown headings, lists, code fences and $inline\\ math$ are preserved.\n\nPDF text is extracted page-by-page in this browser; nothing is uploaded."}
              />
              <p className="field-hint">
                {content.trim()
                  ? `${wordCount(content).toLocaleString("en-IN")} words · ${content.length.toLocaleString("en-IN")} characters ready to save`
                  : "PDFs with scanned images only have no extractable text — paste or type the content instead."}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <span className="flex items-center gap-1.5 text-[10.5px] text-muted">
                <ShieldCheck size={12} className="text-[color:var(--sage)]" />
                Saved only in this browser — nothing leaves your device during ingestion.
              </span>
              <button
                type="button"
                className="button button-primary"
                disabled={saving || extracting}
                onClick={() => void handleSave()}
              >
                {saving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                {kind === "PYQ" ? "Save to PYQ vault" : "Save notes"}
              </button>
            </div>
          </div>
        </section>

        <section className="panel flex min-h-[320px] flex-col p-5 md:p-6" aria-label="Ingested documents">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Local library</p>
              <h2 className="section-title mt-0.5">{docs.length} document{docs.length === 1 ? "" : "s"}</h2>
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter documents">
              {([
                ["ALL", `All ${docs.length}`],
                ["NOTES", `Notes ${notesCount}`],
                ["PYQ", `PYQ ${pyqCount}`],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  data-active={filter === id}
                  className="chip"
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="relative mt-3">
            <span className="sr-only">Search local library</span>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="input pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search titles, content, year, session…"
            />
          </label>

          {documents === undefined ? (
            <div className="mt-4 space-y-2.5" aria-busy="true">
              <div className="shimmer h-20" />
              <div className="shimmer h-20" />
            </div>
          ) : visible.length === 0 ? (
            <div className="sunken mt-4 flex flex-1 flex-col items-center justify-center p-6 text-center">
              <FileText size={22} className="text-muted" />
              <p className="mt-2 font-serif text-xl">
                {docs.length ? "No documents match this view" : "Your library is empty"}
              </p>
              <p className="mt-1.5 max-w-[42ch] text-[11.5px] leading-relaxed text-muted">
                {docs.length
                  ? "Clear the search or switch the filter to see your other notes and PYQ papers."
                  : "Save your first set of revision notes or a verified PYQ paper on the left. It stays in this browser."}
              </p>
            </div>
          ) : (
            <ul className="mt-4 flex-1 space-y-2.5">
              {visible.map((doc) => {
                const meta = KIND_META[doc.kind];
                const open = expandedId === doc.id;
                return (
                  <li key={doc.id} className="rounded-xl border bg-canvas p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={meta.badge}>
                            {doc.kind === "PYQ" ? <GraduationCap size={10} /> : <BookOpen size={10} />}
                            {meta.label}
                          </span>
                          {doc.kind === "PYQ" && doc.metadata.year && (
                            <span className="badge">GATE {doc.metadata.year}</span>
                          )}
                          {doc.kind === "PYQ" && doc.metadata.session && (
                            <span className="badge">{doc.metadata.session}</span>
                          )}
                        </div>
                        <h3 className="mt-2 break-words font-serif text-lg leading-snug">{doc.name}</h3>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {formatCreated(doc.createdAt)} · {wordCount(doc.content).toLocaleString("en-IN")} words
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={open ? `Hide preview of ${doc.name}` : `Preview ${doc.name}`}
                          aria-expanded={open}
                          title={open ? "Hide preview" : "Preview"}
                          onClick={() => setExpandedId(open ? null : doc.id)}
                        >
                          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Delete ${doc.name}`}
                          title="Delete document"
                          onClick={() => void handleDelete(doc)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {open && (
                      <div className="scroll-area mt-3 max-h-[320px] rounded-lg border bg-surface p-3.5">
                        <MathText className="text-[12px] leading-relaxed">{doc.content}</MathText>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="callout callout-sage">
        <div className="flex items-start gap-2.5">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[color:var(--sage)]" />
          <p className="text-[11.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">Honest provenance:</span> the built-in seed bank is labelled as curated practice or GATE-calibrated material — never as an official paper. Only documents you upload to the PYQ vault with verified year and session metadata are tagged as PYQ sources. The in-browser PDF extractor uses Mozilla&apos;s pdf.js worker served locally for offline use.
          </p>
        </div>
      </section>
    </div>
  );
}
