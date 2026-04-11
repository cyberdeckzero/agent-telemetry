import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SessionDetail } from "@/components/session-detail";
import { SessionList } from "@/components/session-list";
import type { SessionAnalysis } from "@/lib/monitoring/types";

const loopSession: SessionAnalysis = {
  sessionId: "session-loop",
  status: "looping",
  metrics: {
    totalSteps: 6,
    distinctStepCount: 6,
    successCount: 5,
    failureCount: 1,
    unknownStatusCount: 0,
    successRate: 5 / 6,
    failureRate: 1 / 6,
    actionDistribution: {
      read_file: 4,
      write_file: 0,
      run_command: 1,
      llm_call: 1,
      unknown: 0,
    },
    lateEventCount: 1,
  },
  issues: [
    {
      type: "loop",
      severity: "high",
      confidence: 0.81,
      summary: "The agent keeps circling around src/auth/login.ts.",
      evidence: ["67% of recent events hit the same file focus."],
    },
  ],
  insights: ["6 events across 6 observed step numbers."],
  events: [
    {
      id: "session-loop:1",
      sessionId: "session-loop",
      timestamp: 1710000000000,
      step: 1,
      action: "read_file",
      input: "read src/auth/login.ts",
      output: "",
      metadata: {
        status: "success",
      },
      ingestSequence: 1,
      fingerprint: "session-loop|1710000000000|1|read_file|read src/auth/login.ts|||success",
    },
  ],
};

describe("monitoring UI", () => {
  it("renders issue badges and metrics for the session summary list", () => {
    render(<SessionList sessions={[loopSession]} />);

    expect(screen.getByText("session-loop")).toBeInTheDocument();
    expect(screen.getByText("looping")).toBeInTheDocument();
    expect(screen.getByText(/6 events/i)).toBeInTheDocument();
    expect(screen.getByText(/17% failure/i)).toBeInTheDocument();
  });

  it("renders issue summaries and the event timeline on the detail view", () => {
    render(<SessionDetail session={loopSession} />);

    expect(screen.getByText("Detected issues")).toBeInTheDocument();
    expect(screen.getByText("The agent keeps circling around src/auth/login.ts.")).toBeInTheDocument();
    expect(screen.getByText("read_file")).toBeInTheDocument();
    expect(screen.getByText("read src/auth/login.ts")).toBeInTheDocument();
  });
});
