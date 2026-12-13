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
          {stage === 0 ? "Creating your summary…" : "Still working…"}
        </p>
      </div>
      <p className="loading-hint">
        {stage === 0
          ? "Fetching the article and summarizing its main points."
          : "The free AI service is taking longer than usual. You can leave this tab open."}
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
