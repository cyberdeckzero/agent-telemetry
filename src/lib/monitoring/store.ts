import { analyzeNormalizedSession } from "@/lib/monitoring/detect";
import { normalizeEvent, resetNormalizationState } from "@/lib/monitoring/normalize";
import type {
  NormalizedAgentEvent,
  RawAgentEvent,
  SessionAnalysis,
} from "@/lib/monitoring/types";

type SessionBucket = {
  sessionId: string;
  events: NormalizedAgentEvent[];
  fingerprints: Set<string>;
};

export type IngestResult = {
  duplicate: boolean;
  event: NormalizedAgentEvent;
  session: SessionAnalysis;
};

class MonitoringStore {
  private buckets = new Map<string, SessionBucket>();
  private ingestSequence = 0;

  ingest(rawEvent: RawAgentEvent): IngestResult {
    this.ingestSequence += 1;

    const event = normalizeEvent(rawEvent, this.ingestSequence);
    const bucket = this.getOrCreateBucket(event.sessionId);

    if (bucket.fingerprints.has(event.fingerprint)) {
      return {
        duplicate: true,
        event,
        session: analyzeNormalizedSession(bucket.events),
      };
    }

    bucket.fingerprints.add(event.fingerprint);
    bucket.events.push(event);

    return {
      duplicate: false,
      event,
      session: analyzeNormalizedSession(bucket.events),
    };
  }

  listSessions(): SessionAnalysis[] {
    return [...this.buckets.values()]
      .map((bucket) => analyzeNormalizedSession(bucket.events))
      .sort((left, right) => {
        const rightTimestamp = right.events.at(-1)?.timestamp ?? 0;
        const leftTimestamp = left.events.at(-1)?.timestamp ?? 0;
        return rightTimestamp - leftTimestamp;
      });
  }

  getSession(sessionId: string): SessionAnalysis | null {
    const bucket = this.buckets.get(sessionId);
    return bucket ? analyzeNormalizedSession(bucket.events) : null;
  }

  reset(): void {
    this.buckets.clear();
    this.ingestSequence = 0;
    resetNormalizationState();
  }

  private getOrCreateBucket(sessionId: string): SessionBucket {
    const existing = this.buckets.get(sessionId);

    if (existing) {
      return existing;
    }

    const created: SessionBucket = {
      sessionId,
      events: [],
      fingerprints: new Set<string>(),
    };

    this.buckets.set(sessionId, created);

    return created;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __monitoringStore__: MonitoringStore | undefined;
}

export const monitoringStore = globalThis.__monitoringStore__ ?? new MonitoringStore();

if (!globalThis.__monitoringStore__) {
  globalThis.__monitoringStore__ = monitoringStore;
}
