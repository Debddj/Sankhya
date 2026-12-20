"use client";
import { useState, useSyncExternalStore } from "react";

const EPOCH = new Date(0);

interface ClockStore {
  subscribe: (onStoreChange: () => void) => () => void;
  getSnapshot: () => Date;
  getServerSnapshot: () => Date;
}

/**
 * A hydration-safe ticking clock. The server snapshot and first client render
 * use the epoch so markup matches; the live clock takes over after mount.
 */
export function useNow(intervalMs = 1000) {
  const [store] = useState<ClockStore>(() => {
    let snapshot = EPOCH;
    const listeners = new Set<() => void>();
    let timer: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      snapshot = new Date();
      for (const listener of listeners) listener();
    };
    return {
      subscribe(listener) {
        if (!listeners.size) snapshot = new Date();
        listeners.add(listener);
        if (timer === null) timer = setInterval(tick, intervalMs);
        return () => {
          listeners.delete(listener);
          if (!listeners.size && timer !== null) {
            clearInterval(timer);
            timer = null;
          }
        };
      },
      getSnapshot: () => snapshot,
      getServerSnapshot: () => EPOCH,
    };
  });
  const now = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return { now, ready: now.getTime() > 0 };
}

const neverSubscribe = () => () => {};

/**
 * A single timestamp captured the first time the component renders on the
 * client. Returns null during SSR and hydration so markup always matches, and
 * stays stable across re-renders afterwards.
 */
export function useMountedAt(): Date | null {
  const [getSnapshot] = useState(() => {
    let captured: Date | null = null;
    return () => {
      if (!captured) captured = new Date();
      return captured;
    };
  });
  return useSyncExternalStore(neverSubscribe, getSnapshot, () => null);
}
