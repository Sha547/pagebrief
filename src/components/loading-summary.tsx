export function LoadingSummary({ stage }: { stage: number }) {
  return (
    <section
      className="loading-result fade-in"
      aria-label="Creating your summary"
      aria-busy="true"
    >
      <div className="loading-heading">
        <span className="loading-orbit" aria-hidden="true" />
        <p role="status">
          {stage === 0 ? "Reading the webpage…" : "Preparing your brief…"}
        </p>
      </div>
      <p className="loading-hint">
        {stage === 0
          ? "Finding the main content and leaving the clutter behind."
          : "Extracting the important ideas. This can take a moment."}
      </p>
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-source" />
      <div className="skeleton-lines" aria-hidden="true">
        {[100, 96, 100, 68].map((width, i) => (
          <div key={i} className="skeleton" style={{ width: `${width}%` }} />
        ))}
      </div>
    </section>
  );
}
