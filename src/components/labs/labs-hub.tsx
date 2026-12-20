"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { FlaskConical, LoaderCircle, MousePointerClick } from "lucide-react";
import { LABS } from "./section-lab";

const LAB_COMPONENTS = LABS.map((lab) => ({
  ...lab,
  Dynamic: dynamic(async () => {
    if (lab.id === "sql") {
      const sqlLab = await import("./sql-lab");
      return { default: sqlLab.SqlLab };
    }
    return { default: lab.Component };
  }, { ssr: false, loading: () => <div className="flex h-48 items-center justify-center gap-2 text-xs text-muted"><LoaderCircle size={14} className="animate-spin" /> Loading interactive lab…</div> }),
}));

export function LabsHub() {
  const [activeId, setActiveId] = useState("stats");
  const active = LAB_COMPONENTS.find((lab) => lab.id === activeId) ?? LAB_COMPONENTS[0]!;
  const ActiveComponent = active.Dynamic;

  return (
    <div className="space-y-6">
      <header className="page-head">
        <div>
          <p className="eyebrow">Interactive visual labs · 7 sandboxes</p>
          <h1 className="page-title mt-1">Make the abstraction move.</h1>
          <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-muted">
            Every lab is a real computation running client-side — no simulations faked with screenshots. Click a lab, move one slider, and explain what changed before moving on.
          </p>
        </div>
        <span className="badge badge-accent"><MousePointerClick size={11} /> Local compute · offline-ready</span>
      </header>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {LAB_COMPONENTS.map((lab, index) => (
          <button
            key={lab.id}
            onClick={() => setActiveId(lab.id)}
            aria-pressed={activeId === lab.id}
            className={`rounded-xl border p-3.5 text-left transition-colors ${activeId === lab.id ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "bg-surface hover:border-[var(--line-strong)]"}`}
          >
            <span className="eyebrow">Lab {String(index + 1).padStart(2, "0")}</span>
            <span className="mt-1 block font-serif text-[17px] leading-tight">{lab.title}</span>
            <span className="mt-1.5 line-clamp-2 block text-[10.5px] leading-relaxed text-muted">{lab.blurb}</span>
          </button>
        ))}
      </div>

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--accent-soft)] text-accent"><FlaskConical size={16} /></span>
            <div>
              <p className="eyebrow">Active sandbox</p>
              <h2 className="font-serif text-xl leading-tight">{active.title}</h2>
            </div>
          </div>
          <span className="badge">All computation in your browser</span>
        </div>
        <div className="p-4 md:p-6">
          <ActiveComponent />
        </div>
      </section>
    </div>
  );
}
