"use client";

import { useState } from "react";

const FEEDBACK_URL = "https://github.com/rupeshkofficial/rangewise/issues/new?template=lp-feedback.yml";

/** Share a result on X or copy its link, plus a quiet way to tell us what's missing. */
export default function ShareBar({ path, text }: { path: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${window.location.origin}${path}`;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        onClick={() =>
          window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url())}`, "_blank", "noopener,noreferrer")
        }
        className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 font-medium text-white transition hover:opacity-90"
      >
        <span aria-hidden className="font-bold">𝕏</span> Share this result
      </button>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url());
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch {
            window.prompt("Copy this link", url());
          }
        }}
        className="rounded-lg border border-line bg-surface-1 px-3 py-1.5 font-medium transition hover:bg-surface-2"
      >
        {copied ? "✓ Link copied" : "Copy link"}
      </button>
      <a href={FEEDBACK_URL} target="_blank" rel="noreferrer" className="ml-auto text-ink-2 underline-offset-4 hover:text-ink hover:underline">
        Is this useful? Tell us what&apos;s missing →
      </a>
    </div>
  );
}
