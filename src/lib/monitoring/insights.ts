import type { SessionAnalysis } from "@/lib/monitoring/types";

export function summarizeAnalysis(analysis: SessionAnalysis): string[] {
  const insights = [
    `${analysis.metrics.totalSteps} events across ${analysis.metrics.distinctStepCount} observed step numbers.`,
    `${analysis.metrics.successCount} successful events and ${analysis.metrics.failureCount} failures (${Math.round(analysis.metrics.failureRate * 100)}% failure rate).`,
  ];

  for (const issue of analysis.issues) {
    insights.push(issue.summary);
  }

  return insights;
}
