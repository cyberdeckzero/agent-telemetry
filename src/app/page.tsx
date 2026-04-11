import { SessionList } from "@/components/session-list";
import { monitoringStore } from "@/lib/monitoring/store";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const sessions = monitoringStore.listSessions();

  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">AI agent monitor</p>
        <h1>Trace unstable developer agents without drowning in raw events.</h1>
        <p className="hero-copy">
          The system ingests noisy activity streams, reorders late arrivals, collapses duplicates, and flags
          loops, drift, and failure-heavy retries.
        </p>
      </section>

      <SessionList sessions={sessions} />
    </main>
  );
}
