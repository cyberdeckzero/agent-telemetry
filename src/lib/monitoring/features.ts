import type { AgentActionOrUnknown, NormalizedAgentEvent } from "@/lib/monitoring/types";

const STOP_WORDS = new Set([
  "a",
  "after",
  "again",
  "all",
  "an",
  "and",
  "at",
  "be",
  "by",
  "do",
  "for",
  "from",
  "if",
  "in",
  "inspect",
  "into",
  "is",
  "it",
  "line",
  "lines",
  "llm",
  "lint",
  "npm",
  "of",
  "on",
  "or",
  "patch",
  "plan",
  "re",
  "read",
  "run",
  "src",
  "still",
  "the",
  "ts",
  "tsx",
  "to",
  "write",
  "with",
  "file",
  "command",
  "call",
]);

const ACTION_WEIGHTS: Record<AgentActionOrUnknown, number> = {
  read_file: 1.05,
  write_file: 1.15,
  run_command: 1.2,
  llm_call: 1,
  unknown: 0.8,
};

export function sortEvents(events: NormalizedAgentEvent[]): NormalizedAgentEvent[] {
  return [...events].sort((left, right) => {
    if (left.timestamp !== right.timestamp) {
      return left.timestamp - right.timestamp;
    }

    const leftStep = left.step ?? Number.MAX_SAFE_INTEGER;
    const rightStep = right.step ?? Number.MAX_SAFE_INTEGER;

    if (leftStep !== rightStep) {
      return leftStep - rightStep;
    }

    return left.ingestSequence - right.ingestSequence;
  });
}

export function tokenSet(event: Pick<NormalizedAgentEvent, "action" | "input" | "output" | "metadata">): Set<string> {
  const raw = [event.action, event.metadata.file ?? "", event.input, event.output].join(" ");
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9./_-]+/g, " ")
    .split(/[./_\-\s]+/)
    .map((token) => stem(token.trim()))
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));

  return new Set(tokens);
}

export function similarity(left: Set<string>, right: Set<string>, actionBonus = 0): number {
  if (!left.size || !right.size) {
    return actionBonus;
  }

  let intersection = 0;
  const universe = new Set<string>([...left, ...right]);

  for (const token of left) {
    if (right.has(token)) {
      intersection += 1;
    }
  }

  return clamp(intersection / universe.size + actionBonus, 0, 1);
}

export function actionWeight(action: AgentActionOrUnknown): number {
  return ACTION_WEIGHTS[action];
}

export function topTokens(events: NormalizedAgentEvent[], limit = 8): string[] {
  const counts = new Map<string, number>();

  for (const event of events) {
    for (const token of tokenSet(event)) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([token]) => token);
}

export function median(values: number[]): number {
  if (!values.length) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function mean(values: number[]): number {
  if (!values.length) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function noveltyShare(events: NormalizedAgentEvent[]): number {
  const seen = new Set<string>();
  let tokenCount = 0;
  let novelCount = 0;

  for (const event of events) {
    const currentTokens = tokenSet(event);

    for (const token of currentTokens) {
      tokenCount += 1;

      if (!seen.has(token)) {
        novelCount += 1;
        seen.add(token);
      }
    }
  }

  if (!tokenCount) {
    return 0;
  }

  return novelCount / tokenCount;
}

export function eventFocus(event: NormalizedAgentEvent): string {
  const file = event.metadata.file ?? findFileLikeFragment(event.input) ?? findFileLikeFragment(event.output);

  if (file) {
    return canonicalizeFocus(file);
  }

  return topTokenFromEvent(event) ?? event.action;
}

export function phaseSimilarity(leftEvents: NormalizedAgentEvent[], rightEvents: NormalizedAgentEvent[]): number {
  return similarity(new Set(topTokens(leftEvents)), new Set(topTokens(rightEvents)));
}

export function phaseCohesion(events: NormalizedAgentEvent[]): number {
  const comparisons: number[] = [];

  for (let index = 1; index < events.length; index += 1) {
    const left = tokenSet(events[index - 1]);
    const right = tokenSet(events[index]);
    const actionBonus = events[index - 1].action === events[index].action ? 0.08 : 0;
    comparisons.push(similarity(left, right, actionBonus));
  }

  return mean(comparisons);
}

function topTokenFromEvent(event: NormalizedAgentEvent): string | undefined {
  return [...tokenSet(event)][0];
}

function findFileLikeFragment(value: string): string | undefined {
  const match = value.match(/[a-z0-9_./-]+\.[a-z0-9]+/i);
  return match?.[0];
}

function canonicalizeFocus(value: string): string {
  const normalized = value.replace(/\\/g, "/");

  if (!normalized.includes("/")) {
    return normalized;
  }

  const parts = normalized.split("/").filter(Boolean);
  return parts.at(-1) ?? normalized;
}

function stem(token: string): string {
  if (token.endsWith("ing") && token.length > 5) {
    return token.slice(0, -3);
  }

  if (token.endsWith("ed") && token.length > 4) {
    return token.slice(0, -2);
  }

  if (token.endsWith("es") && token.length > 4) {
    return token.slice(0, -2);
  }

  if (token.endsWith("s") && token.length > 3) {
    return token.slice(0, -1);
  }

  return token;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
