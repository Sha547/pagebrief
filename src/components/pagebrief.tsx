"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlignLeft,
  ArrowUpRight,
  Check,
  FileText,
  CodeXml,
  Link2,
  LoaderCircle,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import { resultSchema, type SummaryResult } from "@/lib/contracts";
import { ThemeToggle } from "./theme-toggle";
import { SummaryResultView } from "./summary-result";
import { LoadingSummary } from "./loading-summary";

const examples = [
  {
    name: "Paul Graham",
    label: "An essay",
    url: "https://www.paulgraham.com/writes.html",
  },
  {
    name: "MDN Web Docs",
    label: "A deep dive",
    url: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works",
  },
  {
    name: "Wikipedia",
    label: "Something new",
    url: "https://en.wikipedia.org/wiki/Slow_reading",
  },
];
type State =
  | { status: "idle" }
  | { status: "loading"; stage: number }
  | { status: "success"; result: SummaryResult }
  | { status: "error"; message: string };
export function Pagebrief() {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const busy = state.status === "loading";
  useEffect(() => () => controller.current?.abort(), []);
  const configuredGithub = process.env.NEXT_PUBLIC_GITHUB_URL;
  const github =
    configuredGithub &&
    /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(configuredGithub)
      ? configuredGithub
      : null;
  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!url.trim()) {
      input.current?.focus();
      return;
    }
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setState({ status: "loading", stage: 0 });
    // A UI milestone, not a claim that the server has finished scraping.
    const stageTimer = setTimeout(
      () =>
        setState((current) =>
          current.status === "loading"
            ? { status: "loading", stage: 1 }
            : current,
        ),
      2400,
    );
    const timeout = setTimeout(() => abort.abort(), 55_000);
    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error(
          "The server couldn’t complete the request. Please try again.",
        );
      }
      if (!response.ok)
        throw new Error(
          typeof data?.error?.message === "string"
            ? data.error.message
            : "Something went wrong. Please try again.",
        );
      const parsed = resultSchema.safeParse(data);
      if (!parsed.success)
        throw new Error("The summary couldn’t be displayed. Please try again.");
      setState({ status: "success", result: parsed.data });
    } catch (error) {
      setState({
        status: "error",
        message: abort.signal.aborted
          ? "The request took too long. Please try again."
          : error instanceof TypeError
            ? "We couldn’t connect. Check your connection and try again."
            : error instanceof Error
              ? error.message
              : "Something went wrong. Please try again.",
      });
    } finally {
      clearTimeout(stageTimer);
      clearTimeout(timeout);
      controller.current = null;
    }
  }
  function reset() {
    setState({ status: "idle" });
    setUrl("");
    input.current?.focus();
  }
  return (
    <div className="site-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="Pagebrief home">
          <span className="brand-mark">
            <AlignLeft size={19} strokeWidth={2} />
          </span>
          <span>
            pagebrief<span className="brand-period">.</span>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          <span className="nav-caption">A little clarity goes a long way.</span>
          {github && (
            <a
              className="icon-button"
              href={github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View source on GitHub"
            >
              <CodeXml size={18} />
            </a>
          )}
          <span className="nav-divider" />
          <ThemeToggle />
        </nav>
      </header>
      <main id="main">
        <section className="hero" aria-labelledby="headline">
          <div className="intro-label">
            <span className="mini-rule" /> THE INTERNET, EDITED.
          </div>
          <h1 id="headline">
            Less reading.
            <br />
            <span>More understanding.</span>
          </h1>
          <p className="subtitle">
            Turn any webpage into a clear, concise summary.
          </p>
          <div className="input-area">
            <form onSubmit={submit} aria-label="Summarize a webpage">
              <label className="sr-only" htmlFor="webpage-url">
                Webpage URL
              </label>
              <div className={`url-field ${busy ? "is-loading" : ""}`}>
                <Link2 className="input-icon" size={20} aria-hidden="true" />
                <input
                  ref={input}
                  id="webpage-url"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Paste a webpage URL…"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  required
                  maxLength={2048}
                  readOnly={busy}
                  aria-describedby="input-hint"
                />
                <button
                  className="primary-button"
                  type="submit"
                  disabled={busy || !url.trim()}
                >
                  {busy ? (
                    <>
                      <LoaderCircle size={16} className="spin" />
                      Summarizing
                    </>
                  ) : (
                    <>
                      Summarize
                      <span className="key-hint" aria-hidden="true">
                        ↵
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
            <div className="input-caption">
              <span id="input-hint">
                <LockKeyhole size={12} />
                Public pages only. No sign-up needed.
              </span>
              <span className="desktop-caption">
                One link. Just the essentials.
              </span>
            </div>
          </div>
        </section>
        <div className="workspace">
          {state.status === "idle" && (
            <section
              className="empty-workspace fade-in"
              aria-label="Example webpages"
            >
              <div className="examples-heading">
                <span className="eyebrow">A GOOD PLACE TO START</span>
                <span className="secondary-label">
                  Try a page you haven’t read.
                </span>
              </div>
              <div className="examples">
                {examples.map((example) => (
                  <button
                    key={example.name}
                    className="example"
                    onClick={() => {
                      setUrl(example.url);
                      input.current?.focus();
                    }}
                  >
                    <span className="example-icon">
                      <FileText size={17} />
                    </span>
                    <span className="example-text">
                      <strong>{example.name}</strong>
                      <span>{example.label}</span>
                    </span>
                    <ArrowUpRight
                      size={15}
                      className="example-arrow"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
              <div className="quiet-note">
                <div className="note-glyph" aria-hidden="true">
                  <AlignLeft size={25} strokeWidth={1.3} />
                  <Check size={11} />
                </div>
                <p>
                  For the articles you saved.
                  <br />
                  <span>And the ones you never got around to.</span>
                </p>
              </div>
            </section>
          )}
          {state.status === "loading" && <LoadingSummary stage={state.stage} />}
          {state.status === "error" && (
            <section
              className="error-state fade-in"
              aria-label="Summarization error"
            >
              <AlertCircle size={21} />
              <div>
                <h2>Couldn’t brief this page.</h2>
                <p role="alert">{state.message}</p>
                <button className="text-button" onClick={() => void submit()}>
                  <RotateCcw size={14} />
                  Try again
                </button>
              </div>
            </section>
          )}
          {state.status === "success" && (
            <SummaryResultView result={state.result} onReset={reset} />
          )}
        </div>
      </main>
      <footer className="site-footer">
        <p>Less noise. A little more perspective.</p>
        <a
          href="https://shafidesigns.in/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Made by Mohammed Shafi
          <ArrowUpRight size={12} />
        </a>
      </footer>
    </div>
  );
}
