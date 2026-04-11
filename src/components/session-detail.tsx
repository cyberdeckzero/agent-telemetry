import type { SessionAnalysis } from "@/lib/monitoring/types";

type SessionDetailProps = {
  session: SessionAnalysis;
};

export function SessionDetail({ session }: SessionDetailProps) {
  return (
    <div className="detail-layout">
      <section className="panel">
        <p className="eyebrow">Session health</p>
        <div className="session-card__header">
          <h1>{session.sessionId}</h1>
          <span className={`status-pill status-pill--${session.status}`}>{session.status}</span>
        </div>
        <div className="stats-strip">
          <div>
            <span className="stats-strip__label">Events</span>
            <strong>{session.metrics.totalSteps}</strong>
          </div>
          <div>
            <span className="stats-strip__label">Failures</span>
            <strong>{session.metrics.failureCount}</strong>
          </div>
          <div>
            <span className="stats-strip__label">Late</span>
            <strong>{session.metrics.lateEventCount}</strong>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Detected issues</h2>
        {session.issues.length ? (
          <div className="issue-list">
            {session.issues.map((issue) => (
              <article className="issue-card" key={`${issue.type}-${issue.summary}`}>
                <div className="issue-card__header">
                  <span className="issue-type">{issue.type}</span>
                  <span>{Math.round(issue.confidence * 100)}% confidence</span>
                </div>
                <p>{issue.summary}</p>
                {issue.evidence.length ? <p className="issue-evidence">{issue.evidence[0]}</p> : null}
              </article>
            ))}
          </div>
        ) : (
          <p>No abnormal behavior detected for this session.</p>
        )}
      </section>

      <section className="panel">
        <h2>Session insights</h2>
        <div className="insight-list">
          {session.insights.map((insight) => (
            <p key={insight}>{insight}</p>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Event timeline</h2>
        <div className="timeline">
          {session.events.map((event) => (
            <article className="timeline-event" key={event.id}>
              <div className="timeline-event__header">
                <span className="timeline-action">{event.action}</span>
                <span>
                  step {event.step ?? "?"} · {event.metadata.status}
                </span>
              </div>
              <p>{event.input || "No input supplied."}</p>
              {event.output ? <pre>{event.output}</pre> : null}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
