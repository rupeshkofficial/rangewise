"use client";

import { useEffect, useState } from "react";
import type { Board } from "@/lib/board";

// One fetch shared by every board widget on the page.
let shared: Promise<Board> | null = null;

function load(): Promise<Board> {
  if (!shared) {
    shared = fetch("/api/board")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not load the board");
        return j as Board;
      })
      .catch((e) => {
        shared = null; // allow a retry on the next mount
        throw e;
      });
  }
  return shared;
}

export function useBoard(): { board: Board | null; error: string | null } {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    load()
      .then((b) => alive && setBoard(b))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Could not load the board"));
    return () => {
      alive = false;
    };
  }, []);
  return { board, error };
}

export const beatTone = (pct: number) => (pct >= 60 ? "var(--good)" : pct >= 50 ? "var(--warning)" : "var(--critical)");
