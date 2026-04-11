export const KNOWN_ACTIONS = [
  "read_file",
  "write_file",
  "run_command",
  "llm_call",
] as const;

export const KNOWN_STATUSES = ["success", "failure", "unknown"] as const;
export const SESSION_HEALTH = ["healthy", "looping", "drifting", "failing"] as const;

export type AgentAction = (typeof KNOWN_ACTIONS)[number];
export type EventStatus = (typeof KNOWN_STATUSES)[number];
export type SessionHealth = (typeof SESSION_HEALTH)[number];
export type AgentActionOrUnknown = AgentAction | "unknown";

export type RawAgentEvent = {
  session_id?: unknown;
  timestamp?: unknown;
  step?: unknown;
  action?: unknown;
  input?: unknown;
  output?: unknown;
  metadata?: unknown;
};

export type EventMetadata = {
  file?: string;
  status: EventStatus;
};

export type NormalizedAgentEvent = {
  id: string;
  sessionId: string;
  timestamp: number;
  step: number | null;
  action: AgentActionOrUnknown;
  input: string;
  output: string;
  metadata: EventMetadata;
  ingestSequence: number;
  fingerprint: string;
};

export type SessionMetrics = {
  totalSteps: number;
  distinctStepCount: number;
  successCount: number;
  failureCount: number;
  unknownStatusCount: number;
  successRate: number;
  failureRate: number;
  actionDistribution: Record<AgentActionOrUnknown, number>;
  lateEventCount: number;
};

export type SessionIssue = {
  type: "loop" | "drift" | "failure";
  severity: "medium" | "high";
  confidence: number;
  summary: string;
  evidence: string[];
};

export type SessionAnalysis = {
  sessionId: string;
  status: SessionHealth;
  metrics: SessionMetrics;
  issues: SessionIssue[];
  insights: string[];
  events: NormalizedAgentEvent[];
};
