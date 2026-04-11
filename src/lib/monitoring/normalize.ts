import type {
  AgentActionOrUnknown,
  EventMetadata,
  EventStatus,
  NormalizedAgentEvent,
  RawAgentEvent,
} from "@/lib/monitoring/types";
import { KNOWN_ACTIONS } from "@/lib/monitoring/types";

let ingestCounter = 0;

export function normalizeEvent(rawEvent: RawAgentEvent, ingestSequence = nextIngestSequence()): NormalizedAgentEvent {
  const sessionId = normalizeSessionId(rawEvent.session_id);
  const timestamp = normalizeTimestamp(rawEvent.timestamp);
  const step = normalizeStep(rawEvent.step);
  const action = normalizeAction(rawEvent.action);
  const input = normalizeText(rawEvent.input);
  const output = normalizeText(rawEvent.output);
  const metadata = normalizeMetadata(rawEvent.metadata);
  const fingerprint = makeFingerprint({
    sessionId,
    timestamp,
    step,
    action,
    input,
    output,
    metadata,
  });

  return {
    id: `${sessionId}:${ingestSequence}`,
    sessionId,
    timestamp,
    step,
    action,
    input,
    output,
    metadata,
    ingestSequence,
    fingerprint,
  };
}

export function normalizeEvents(events: RawAgentEvent[]): NormalizedAgentEvent[] {
  return events.map((event, index) => normalizeEvent(event, index + 1));
}

export function resetNormalizationState(): void {
  ingestCounter = 0;
}

type FingerprintInput = {
  sessionId: string;
  timestamp: number;
  step: number | null;
  action: AgentActionOrUnknown;
  input: string;
  output: string;
  metadata: EventMetadata;
};

function normalizeSessionId(value: unknown): string {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : "unknown-session";
}

function normalizeTimestamp(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Date.now();
}

function normalizeStep(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  return null;
}

function normalizeAction(value: unknown): AgentActionOrUnknown {
  if (typeof value === "string" && KNOWN_ACTIONS.includes(value as (typeof KNOWN_ACTIONS)[number])) {
    return value as AgentActionOrUnknown;
  }

  return "unknown";
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeMetadata(value: unknown): EventMetadata {
  if (!value || typeof value !== "object") {
    return { status: "unknown" };
  }

  const metadata = value as Record<string, unknown>;

  return {
    file: typeof metadata.file === "string" && metadata.file.trim().length > 0 ? metadata.file.trim() : undefined,
    status: normalizeStatus(metadata.status),
  };
}

function normalizeStatus(value: unknown): EventStatus {
  return value === "success" || value === "failure" ? value : "unknown";
}

function nextIngestSequence(): number {
  ingestCounter += 1;
  return ingestCounter;
}

function makeFingerprint(input: FingerprintInput): string {
  const file = input.metadata.file ?? "";

  return [
    input.sessionId,
    input.timestamp,
    input.step ?? "na",
    input.action,
    input.input.trim(),
    input.output.trim(),
    file,
    input.metadata.status,
  ].join("|");
}
