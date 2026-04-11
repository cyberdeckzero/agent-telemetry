import {
  actionWeight,
  eventFocus,
  mean,
  median,
  noveltyShare,
  phaseCohesion,
  phaseSimilarity,
  similarity,
  sortEvents,
  tokenSet,
  topTokens,
} from "@/lib/monitoring/features";
import { normalizeEvents } from "@/lib/monitoring/normalize";
import { summarizeAnalysis } from "@/lib/monitoring/insights";
import type {
  AgentActionOrUnknown,
  NormalizedAgentEvent,
  RawAgentEvent,
  SessionAnalysis,
  SessionHealth,
  SessionIssue,
  SessionMetrics,
} from "@/lib/monitoring/types";

export function analyzeSession(rawEvents: RawAgentEvent[]): SessionAnalysis {
  return analyzeNormalizedSession(normalizeEvents(rawEvents));
}

export function analyzeNormalizedSession(events: NormalizedAgentEvent[]): SessionAnalysis {
  const normalizedEvents = sortEvents(events);
  const issues = [
    detectFailure(normalizedEvents),
    detectLoop(normalizedEvents),
    detectDrift(normalizedEvents),
  ].filter((issue): issue is SessionIssue => issue !== null);
  const metrics = computeMetrics(normalizedEvents);
  const sessionId = normalizedEvents[0]?.sessionId ?? "unknown-session";
  const status = pickStatus(issues);
  const analysis: SessionAnalysis = {
    sessionId,
    status,
    metrics,
    issues,
    insights: [],
    events: normalizedEvents,
  };

  analysis.insights = summarizeAnalysis(analysis);

  return analysis;
}

function computeMetrics(events: NormalizedAgentEvent[]): SessionMetrics {
  const actionDistribution: Record<AgentActionOrUnknown, number> = {
    read_file: 0,
    write_file: 0,
    run_command: 0,
    llm_call: 0,
    unknown: 0,
  };

  let successCount = 0;
  let failureCount = 0;
  let unknownStatusCount = 0;

  for (const event of events) {
    actionDistribution[event.action] += 1;

    if (event.metadata.status === "success") {
      successCount += 1;
    } else if (event.metadata.status === "failure") {
      failureCount += 1;
    } else {
      unknownStatusCount += 1;
    }
  }

  const knownStatuses = successCount + failureCount;
  const lateEventCount = countLateEvents(events);

  return {
    totalSteps: events.length,
    distinctStepCount: new Set(events.map((event) => event.step).filter((step): step is number => step !== null)).size,
    successCount,
    failureCount,
    unknownStatusCount,
    successRate: knownStatuses ? successCount / knownStatuses : 0,
    failureRate: knownStatuses ? failureCount / knownStatuses : 0,
    actionDistribution,
    lateEventCount,
  };
}

function detectLoop(events: NormalizedAgentEvent[]): SessionIssue | null {
  if (events.length < 5) {
    return null;
  }

  const window = events.slice(-Math.min(events.length, 7));
  const similarityScores: number[] = [];
  const actionCounts = new Map<AgentActionOrUnknown, number>();
  const focusCounts = new Map<string, number>();

  for (let index = 1; index < window.length; index += 1) {
    const current = window[index];
    const currentTokens = tokenSet(current);
    let bestMatch = 0;

    for (let compareIndex = 0; compareIndex < index; compareIndex += 1) {
      const previous = window[compareIndex];
      const actionBonus = previous.action === current.action ? 0.12 * actionWeight(current.action) : 0;
      bestMatch = Math.max(bestMatch, similarity(tokenSet(previous), currentTokens, actionBonus));
    }

    similarityScores.push(bestMatch);
  }

  for (const event of window) {
    actionCounts.set(event.action, (actionCounts.get(event.action) ?? 0) + 1);
    focusCounts.set(eventFocus(event), (focusCounts.get(eventFocus(event)) ?? 0) + 1);
  }

  const dominantActionShare = Math.max(...actionCounts.values()) / window.length;
  const dominantFocusShare = Math.max(...focusCounts.values()) / window.length;
  const similarityScore = median(similarityScores);
  const strongMatches = similarityScores.filter((score) => score >= 0.55);
  const strongMatchCoverage = strongMatches.length / Math.max(window.length - 1, 1);
  const strongMatchMean = mean(strongMatches);
  const novelty = noveltyShare(window);
  const loopScore =
    dominantActionShare * 0.3 +
    dominantFocusShare * 0.25 +
    similarityScore * 0.2 +
    strongMatchCoverage * 0.15 +
    (1 - novelty) * 0.1;

  if (
    dominantActionShare < 0.55 ||
    dominantFocusShare < 0.42 ||
    novelty > 0.72 ||
    loopScore < 0.46
  ) {
    return null;
  }

  const confidence = clamp(Math.max(loopScore, strongMatchMean * 0.65), 0, 0.99);
  const focus = [...focusCounts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? "same target";

  return {
    type: "loop",
    severity: confidence > 0.8 ? "high" : "medium",
    confidence,
    summary: `The agent is circling around ${focus} with high behavioral overlap and limited novelty.`,
    evidence: [
      `${Math.round(dominantActionShare * 100)}% of recent events reuse the same action family.`,
      `${strongMatches.length} recent events strongly resemble earlier work in the same session.`,
      `Median semantic similarity across the recent window is ${similarityScore.toFixed(2)}.`,
      `Only ${Math.round(novelty * 100)}% of recent tokens are novel.`,
    ],
  };
}

function detectDrift(events: NormalizedAgentEvent[]): SessionIssue | null {
  if (events.length < 6) {
    return null;
  }

  const midpoint = Math.floor(events.length / 2);
  const early = events.slice(0, midpoint);
  const late = events.slice(midpoint);
  const crossSimilarity = phaseSimilarity(early, late);
  const earlyCohesion = phaseCohesion(early);
  const lateCohesion = phaseCohesion(late);
  const novelLateTokens = lateNovelTokenShare(early, late);
  const actionShift = actionShiftScore(early, late);

  if (crossSimilarity > 0.25 || lateCohesion < 0.15 || novelLateTokens < 0.55 || actionShift < 0.08) {
    return null;
  }

  const confidence = clamp((1 - crossSimilarity) * 0.45 + lateCohesion * 0.2 + novelLateTokens * 0.2 + actionShift * 0.15, 0, 0.99);
  const earlyFocus = topTokens(early, 3).join(", ");
  const lateFocus = topTokens(late, 3).join(", ");

  return {
    type: "drift",
    severity: confidence > 0.8 ? "high" : "medium",
    confidence,
    summary: `The session focus shifts from ${earlyFocus || "one goal"} to ${lateFocus || "another goal"} without a clean handoff.`,
    evidence: [
      `Early/late topic overlap is ${crossSimilarity.toFixed(2)} while late-phase cohesion remains ${lateCohesion.toFixed(2)}.`,
      `${Math.round(novelLateTokens * 100)}% of late-phase tokens are new relative to the opening half.`,
      `Action-mix divergence score is ${actionShift.toFixed(2)}.`,
    ],
  };
}

function detectFailure(events: NormalizedAgentEvent[]): SessionIssue | null {
  const failureStatuses = events.filter((event) => event.metadata.status !== "unknown");

  if (failureStatuses.length < 3) {
    return null;
  }

  let maxConsecutiveFailures = 0;
  let currentStreak = 0;
  let failureCount = 0;

  for (const event of failureStatuses) {
    if (event.metadata.status === "failure") {
      currentStreak += 1;
      failureCount += 1;
      maxConsecutiveFailures = Math.max(maxConsecutiveFailures, currentStreak);
    } else {
      currentStreak = 0;
    }
  }

  const failureRate = failureCount / failureStatuses.length;

  if (maxConsecutiveFailures < 3 && failureRate < 0.5) {
    return null;
  }

  const confidence = clamp(maxConsecutiveFailures * 0.18 + failureRate * 0.45, 0, 0.99);

  return {
    type: "failure",
    severity: confidence > 0.8 ? "high" : "medium",
    confidence,
    summary: `The agent is stuck in a failure-heavy retry pattern with a ${Math.round(failureRate * 100)}% failure rate.`,
    evidence: [
      `Longest consecutive failure streak: ${maxConsecutiveFailures}.`,
      `${failureCount} of ${failureStatuses.length} status-bearing events are failures.`,
    ],
  };
}

function lateNovelTokenShare(early: NormalizedAgentEvent[], late: NormalizedAgentEvent[]): number {
  const earlyTokens = new Set<string>();

  for (const event of early) {
    for (const token of tokenSet(event)) {
      earlyTokens.add(token);
    }
  }

  let total = 0;
  let novel = 0;

  for (const event of late) {
    for (const token of tokenSet(event)) {
      total += 1;

      if (!earlyTokens.has(token)) {
        novel += 1;
      }
    }
  }

  return total ? novel / total : 0;
}

function actionShiftScore(early: NormalizedAgentEvent[], late: NormalizedAgentEvent[]): number {
  const actions: AgentActionOrUnknown[] = ["read_file", "write_file", "run_command", "llm_call", "unknown"];
  const earlyCounts = buildActionVector(early);
  const lateCounts = buildActionVector(late);

  const deltas = actions.map((action) => Math.abs((lateCounts[action] ?? 0) - (earlyCounts[action] ?? 0)));
  return mean(deltas);
}

function buildActionVector(events: NormalizedAgentEvent[]): Record<AgentActionOrUnknown, number> {
  const counts: Record<AgentActionOrUnknown, number> = {
    read_file: 0,
    write_file: 0,
    run_command: 0,
    llm_call: 0,
    unknown: 0,
  };

  for (const event of events) {
    counts[event.action] += 1 / events.length;
  }

  return counts;
}

function countLateEvents(events: NormalizedAgentEvent[]): number {
  let latestSeen = -Infinity;
  let count = 0;

  for (const event of [...events].sort((left, right) => left.ingestSequence - right.ingestSequence)) {
    if (event.timestamp < latestSeen) {
      count += 1;
    }

    latestSeen = Math.max(latestSeen, event.timestamp);
  }

  return count;
}

function pickStatus(issues: SessionIssue[]): SessionHealth {
  if (issues.some((issue) => issue.type === "failure")) {
    return "failing";
  }

  if (issues.some((issue) => issue.type === "loop")) {
    return "looping";
  }

  if (issues.some((issue) => issue.type === "drift")) {
    return "drifting";
  }

  return "healthy";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
