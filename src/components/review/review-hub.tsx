"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle, BookMarked, Brain, CalendarClock,
} from "lucide-react";
import { useAppData } from "@/hooks/use-app-data";
import { useNow } from "@/hooks/use-now";
import { getExamInstant } from "@/lib/exam";
import { dueCards } from "@/lib/fsrs";
import { ErrorVault } from "./error-vault";
import { FsrsDeck } from "./fsrs-deck";
import { FormulaBank } from "./formula-bank";

type TabId = "errors" | "deck" | "formulas";

const TABS: Array<{ id: TabId; label: string; icon: typeof AlertTriangle }> = [
  { id: "errors", label: "Error Vault", icon: AlertTriangle },
  { id: "deck", label: "FSRS Review Deck", icon: Brain },
  { id: "formulas", label: "Formula & Theorem Bank", icon: BookMarked },
];

function safeExamInstant(settings: { examDate: string; examSlot: "DA1" | "DA2" } | undefined) {
  if (!settings) return null;
  try {
    return getExamInstant(settings);
  } catch {
    return null;
  }
}

export function ReviewHub() {
  const data = useAppData();
  const { now, ready } = useNow(30_000);
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  const initialTab: TabId = requested === "deck" || requested === "formulas" ? requested : "errors";
  const [tab, setTab] = useState<TabId>(initialTab);

  const examInstant = useMemo(() => safeExamInstant(data?.settings), [data?.settings]);
  const openErrors = data?.errors.filter((entry) => !entry.resolved).length ?? 0;
  const dueCount = data ? dueCards(data.cards, ready ? now : new Date()).length : 0;

  function selectTab(next: TabId) {
    setTab(next);
    router.replace(`/review?tab=${next}`, { scroll: false });
  }

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="shimmer h-20 w-full" />
        <div className="shimmer h-12 w-2/3" />
        <div className="shimmer h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="page-head !mb-0">
        <div>
          <p className="eyebrow">Memory · Error Vault · FSRS · Formula Bank</p>
          <h1 className="page-title mt-1">Keep what you learn.</h1>
          <p className="mt-2 max-w-[64ch] text-[13px] leading-relaxed text-muted">
            Every miss becomes a root-cause reflection and a spaced-repetition card. Review due cards at the optimal moment, pin high-yield formulae, and keep your memory calibrated to exam day.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="badge badge-danger"><AlertTriangle size={11} /> {openErrors} open error{openErrors === 1 ? "" : "s"}</span>
          <span className="badge badge-accent"><Brain size={11} /> {dueCount} card{dueCount === 1 ? "" : "s"} due</span>
          <span className="badge badge-math"><BookMarked size={11} /> {data.formulas.length} formulae</span>
          {data.settings && (
            <span className="badge">
              <CalendarClock size={10} /> Exam {data.settings.examDate} · {data.settings.examSlot}
            </span>
          )}
        </div>
      </header>

      <div className="no-print flex gap-4 overflow-x-auto border-b" role="tablist" aria-label="Memory workspace">
        {TABS.map(({ id, label, icon: Icon }) => {
          const count = id === "errors" ? data.errors.length : id === "deck" ? data.cards.length : data.formulas.length;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              data-active={tab === id}
              className="tab-underline"
              onClick={() => selectTab(id)}
            >
              <Icon size={14} /> {label}
              <span className="num badge ml-1 !px-1.5 !py-0 font-mono text-[10px]">{count}</span>
            </button>
          );
        })}
      </div>

      {tab === "errors" && <ErrorVault errors={data.errors} questions={data.questions} cards={data.cards} />}
      {tab === "deck" && (
        <FsrsDeck
          cards={data.cards}
          nodes={data.nodes}
          now={ready ? now : new Date()}
          examInstant={examInstant}
        />
      )}
      {tab === "formulas" && <FormulaBank formulas={data.formulas} nodes={data.nodes} />}
    </div>
  );
}
