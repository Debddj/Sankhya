"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import {
  BookOpen, Bot, CalendarDays, ChartNoAxesColumnIncreasing, Command, FlaskConical,
  FolderInput, LayoutDashboard, Map, Menu, Moon, Play, Settings, Sun, TimerReset, X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useUIStore } from "@/hooks/use-ui-store";
import { useAppData } from "@/hooks/use-app-data";
import { useNow } from "@/hooks/use-now";
import { getCountdown, getExamInstant } from "@/lib/exam";
import { CommandPalette } from "./command-palette";
import { TutorDock } from "@/components/atelier/tutor-dock";
import { ScientificCalculator } from "@/components/practice/calculator";

const navigation = [
  ["Flight deck", "/", LayoutDashboard],
  ["Syllabus", "/syllabus", Map],
  ["Atelier", "/atelier", BookOpen],
  ["Practice", "/practice", Play],
  ["Mock lab", "/mocks", TimerReset],
  ["Memory", "/review", ChartNoAxesColumnIncreasing],
  ["Planner", "/planner", CalendarDays],
  ["Visual labs", "/labs", FlaskConical],
  ["Ingest", "/ingest", FolderInput],
] as const;

function SidebarContent({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[64px] items-center gap-3 border-b px-5">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-3">
          <span className="brand-mark">Σ</span>
          <span>
            <span className="block font-serif text-[22px] leading-none tracking-tight">Sankhya</span>
            <span className="mt-1 block text-[8px] uppercase tracking-[0.2em] text-muted">Learn with precision</span>
          </span>
        </Link>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main navigation">
        <p className="px-3 pb-2 pt-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-faint">Workspace</p>
        {navigation.map(([label, href, Icon]) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              href={href}
              key={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ${active ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:bg-elevated hover:text-ink"}`}
            >
              <Icon size={16} strokeWidth={active ? 2 : 1.6} />
              {label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" />}
            </Link>
          );
        })}
        <p className="px-3 pb-2 pt-4 text-[9px] font-semibold uppercase tracking-[0.18em] text-faint">System</p>
        <Link
          href="/settings"
          onClick={onNavigate}
          aria-current={pathname.startsWith("/settings") ? "page" : undefined}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ${pathname.startsWith("/settings") ? "bg-[var(--accent-soft)] text-accent" : "text-muted hover:bg-elevated hover:text-ink"}`}
        >
          <Settings size={16} strokeWidth={1.6} />
          Settings
        </Link>
      </nav>
      <div className="m-3 rounded-lg border bg-canvas p-3">
        <div className="flex items-center gap-2 text-[10px] font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
          Local-first · saved in this browser
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-faint">No account, no sync. Export a JSON backup from Settings any time.</p>
      </div>
    </div>
  );
}

const emptySubscribe = () => () => {};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const data = useAppData();
  const { now, ready: clockReady } = useNow(20_000);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const syllabusOpen = useUIStore((state) => state.syllabusOpen);
  const tutorOpen = useUIStore((state) => state.tutorOpen);
  const calculatorOpen = useUIStore((state) => state.calculatorOpen);
  const setSyllabusOpen = useUIStore((state) => state.setSyllabusOpen);
  const setTutorOpen = useUIStore((state) => state.setTutorOpen);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const state = useUIStore.getState();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        state.setCommandOpen(!state.commandOpen);
      }
      if (event.altKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        state.setCalculatorOpen(!state.calculatorOpen);
      }
      if (event.key === "Escape" && !typing) {
        state.setSyllabusOpen(false);
        state.setTutorOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const examMode = /^\/mocks\/.+/.test(pathname);
  if (examMode) return <>{children}</>;

  let countdown: ReturnType<typeof getCountdown> | null = null;
  if (data?.settings && clockReady) {
    try {
      countdown = getCountdown(getExamInstant(data.settings), now);
    } catch {
      countdown = null;
    }
  }
  const showSun = mounted && resolvedTheme === "dark";

  return (
    <div className="min-h-screen">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-[color:var(--accent-ink)]">Skip to content</a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[228px] border-r bg-surface lg:block">
        <SidebarContent pathname={pathname} />
      </aside>

      {syllabusOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 lg:hidden" onClick={() => setSyllabusOpen(false)} role="presentation">
          <aside className="animate-rise relative h-full w-[272px] max-w-[85vw] border-r bg-surface" onClick={(event) => event.stopPropagation()} aria-label="Navigation drawer">
            <button className="icon-button absolute right-3 top-4 z-10" aria-label="Close navigation" onClick={() => setSyllabusOpen(false)}>
              <X size={18} />
            </button>
            <SidebarContent pathname={pathname} onNavigate={() => setSyllabusOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-[228px]">
        <header className="no-print glass-bar sticky top-0 z-30 flex h-[64px] items-center gap-2 border-b px-4 md:px-6">
          <button className="icon-button lg:hidden" aria-label="Open navigation" onClick={() => setSyllabusOpen(true)}>
            <Menu size={19} />
          </button>
          <button
            className="hidden items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-elevated hover:text-ink md:flex"
            onClick={() => useUIStore.getState().setCommandOpen(true)}
          >
            <Command size={14} />
            <span>Jump to…</span>
            <span className="kbd ml-1">Ctrl K</span>
          </button>
          <span className="font-serif text-lg md:hidden">Sankhya</span>
          <div className="ml-auto flex items-center gap-1.5 md:gap-3">
            {countdown && data?.settings && (
              <Link href="/planner" className="hidden text-right leading-tight sm:block" title="Open adaptive planner">
                <span className="num block font-mono text-xs font-medium">{countdown.isPast ? "Exam day" : `${countdown.days}d ${countdown.hours}h`}</span>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-muted">to {data.settings.examSlot} · {data.settings.examSlot === "DA1" ? "09:30" : "14:30"} IST</span>
              </Link>
            )}
            <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
            <button
              className="icon-button"
              aria-label={showSun ? "Switch to Warm Paper theme" : "Switch to Obsidian Slate theme"}
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              {showSun ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className={`button button-sm ${tutorOpen ? "button-secondary" : "button-outline"}`}
              onClick={() => setTutorOpen(!tutorOpen)}
              aria-pressed={tutorOpen}
            >
              <Bot size={14} />
              <span className="hidden sm:inline">Ask tutor</span>
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <main id="main-content" className="min-w-0 flex-1 px-4 py-6 md:px-7 md:py-8">
            <div className="mx-auto w-full max-w-[1160px]">{children}</div>
          </main>
          {tutorOpen && <TutorDock />}
        </div>
      </div>

      <CommandPalette />
      <ScientificCalculator />

      {calculatorOpen && (
        <button
          className="icon-button no-print fixed bottom-5 right-5 z-40 hidden"
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => useUIStore.getState().setCalculatorOpen(false)}
        />
      )}
    </div>
  );
}
