"use client";
import { Check, Copy, ExternalLink, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SummaryResult } from "@/lib/contracts";
export function SummaryResultView({
  result,
  onReset,
}: {
  result: SummaryResult;
  onReset: () => void;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${result.title}\n${result.url}\n\n${result.summary}\n\nKey takeaways\n${result.takeaways.map((item) => `• ${item}`).join("\n")}`,
      );
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState("idle"), 2500);
  }
  return (
    <section className="result fade-in" aria-label="Your summary">
      <div className="result-top">
        <span className="eyebrow">YOUR PAGE, BRIEFED</span>
        <button className="text-button" onClick={copy}>
          {copyState === "copied" ? <Check size={15} /> : <Copy size={15} />}{" "}
          {copyState === "copied" ? "Copied" : "Copy summary"}
        </button>
      </div>
      <h2 ref={heading} tabIndex={-1}>
        {result.title}
      </h2>
      <a
        className="source"
        href={result.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {result.domain}
        <ExternalLink size={13} />
        <span className="sr-only">Open original webpage in a new tab</span>
      </a>
      <div className="reading-meta">
        <span>{result.readingMinutes} min original read</span>
        <span>{result.wordCount.toLocaleString()} words extracted</span>
      </div>
      <div className="result-body">
        <div>
          <h3>THE BRIEF</h3>
          <p className="summary-prose">{result.summary}</p>
        </div>
        <figure className="idea-map" aria-label="Visual overview">
          <figcaption>
            <h3>AT A GLANCE</h3>
            <p>One topic. The ideas to remember.</p>
          </figcaption>
          <div className="map-topic">
            <span className="map-topic-label">THE TOPIC</span>
            <strong>{result.title}</strong>
          </div>
          <div className="map-stem" aria-hidden="true" />
          <ul className="takeaways map-branches">
            {result.takeaways.map((item, index) => (
              <li className="map-branch" key={index}>
                <span className="map-connector" aria-hidden="true" />
                <div className="map-card">
                  <span className="map-number" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <p>{item}</p>
                </div>
              </li>
            ))}
          </ul>
        </figure>
      </div>
      {result.truncated && (
        <p className="result-note">
          This is a long page. The brief covers the first 40,000 characters of
          extracted content.
        </p>
      )}
      <div className="result-bottom">
        <p>AI can miss context. Read the source for the full picture.</p>
        <button className="text-button" onClick={onReset}>
          <RotateCcw size={14} />
          Summarize another
        </button>
      </div>
      <span
        className={copyState === "failed" ? "copy-error" : "sr-only"}
        role="status"
      >
        {copyState === "failed"
          ? "Couldn’t copy. Please select and copy the text manually."
          : copyState === "copied"
            ? "Summary copied to clipboard."
            : ""}
      </span>
    </section>
  );
}
