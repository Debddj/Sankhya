"use client";
import { ThemeProvider } from "next-themes";
import { useEffect, useState, type ReactNode } from "react";
import { ensureSeeded } from "@/db/seed";

export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    ensureSeeded()
      .then(() => { if (!cancelled) setReady(true); })
      .catch((cause: unknown) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Local database could not open."); });
    const register = () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => { cancelled = true; window.removeEventListener("load", register); };
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      {error ? (
        <main className="grid min-h-screen place-items-center p-8">
          <div className="max-w-md text-center">
            <div className="brand-mark mx-auto">Σ</div>
            <h1 className="mt-5 font-serif text-3xl">Your workspace stayed closed.</h1>
            <p className="mt-3 text-sm text-muted">{error}</p>
            <p className="mt-4 text-xs text-muted">Private browsing or blocked site storage can prevent IndexedDB from opening. Allow storage for this page and reload.</p>
          </div>
        </main>
      ) : ready ? children : (
        <main className="grid min-h-screen place-items-center" aria-busy="true">
          <div className="text-center">
            <div className="brand-mark mx-auto">Σ</div>
            <p className="mt-5 text-[10px] font-semibold tracking-[0.24em] text-muted">OPENING YOUR LOCAL WORKSPACE</p>
          </div>
        </main>
      )}
    </ThemeProvider>
  );
}
