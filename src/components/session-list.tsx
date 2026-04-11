import type { SessionAnalysis } from "@/lib/monitoring/types";

type SessionListProps = {
  sessions: SessionAnalysis[];
};

export function SessionList({ sessions }: SessionListProps) {
  if (!sessions.length) {
    return (
      <section className="panel empty-state">
        <p className="eyebrow">No activity yet</p>
        <h2>Start the simulator and refresh this page.</h2>
        <p>
          The dashboard updates from the in-memory event store behind <code>/api/events</code>.
        </p>
      </section>
    );
  }

  return (
    <section className="session-grid">
      {sessions.map((session) => (
        <article className="panel session-card" key={session.sessionId}>
          <div className="session-card__header">
            <div>
              <p className="eyebrow">Session</p>
              <h2>{session.sessionId}</h2>
            </div>
            <span className={`status-pill status-pill--${session.status}`}>{session.status}</span>
          </div>
          <p className="metric-line">
            <strong>{session.metrics.totalSteps} events</strong> across {session.metrics.distinctStepCount} step numbers.
          </p>
          <p className="metric-line">{Math.round(session.metrics.failureRate * 100)}% failure rate.</p>
          <p className="metric-line">{session.metrics.lateEventCount} late arrivals reordered into the timeline.</p>
          <p className="summary-line">{session.issues[0]?.summary ?? "No issues detected."}</p>
          <a className="session-link" href={`/sessions/${encodeURIComponent(session.sessionId)}`}>
            Inspect session
          </a>
        </article>
      ))}
    </section>
  );
}
