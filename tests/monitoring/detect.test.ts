import { describe, expect, it } from "vitest";

import { analyzeSession } from "@/lib/monitoring/detect";
import type { RawAgentEvent } from "@/lib/monitoring/types";

const makeEvent = (overrides: Partial<RawAgentEvent>): RawAgentEvent => ({
  session_id: "session-under-test",
  timestamp: 1710000000000,
  step: 1,
  action: "read_file",
  input: "",
  output: "",
  metadata: {
    status: "success",
  },
  ...overrides,
});

describe("analyzeSession", () => {
  it("keeps a healthy session healthy when work progresses normally", () => {
    const issues = analyzeSession([
      makeEvent({ step: 1, input: "read src/app/page.tsx to understand the session list layout" }),
      makeEvent({ step: 2, action: "llm_call", input: "outline a safe refactor for src/app/page.tsx and summary cards" }),
      makeEvent({ step: 3, action: "write_file", input: "patch src/app/page.tsx with a lighter session grid", metadata: { status: "success", file: "src/app/page.tsx" } }),
      makeEvent({ step: 4, action: "run_command", input: "npm test session-list", output: "all tests passed", metadata: { status: "success" } }),
      makeEvent({ step: 5, action: "run_command", input: "npm run build", output: "build completed", metadata: { status: "success" } }),
      makeEvent({ step: 6, action: "write_file", input: "update README usage notes for the dashboard flow", metadata: { status: "success", file: "README.md" } }),
      makeEvent({ step: 7, action: "read_file", input: "review README.md to confirm setup instructions are clear", metadata: { status: "success" } }),
    ]);

    expect(issues.status).toBe("healthy");
    expect(issues.issues).toHaveLength(0);
  });

  it("detects looping behavior from semantically similar repeated actions", () => {
    const issues = analyzeSession([
      makeEvent({ step: 1, input: "read src/auth/login.ts lines 1-80" }),
      makeEvent({ step: 2, input: "read src/auth/login.ts lines 10-90" }),
      makeEvent({ step: 3, action: "llm_call", input: "why is login.ts still failing after token parse tweak?" }),
      makeEvent({ step: 4, action: "read_file", input: "inspect src/auth/login.ts token validation branch" }),
      makeEvent({ step: 5, action: "run_command", input: "pnpm test auth login retry", output: "still failing", metadata: { status: "failure" } }),
      makeEvent({ step: 6, action: "read_file", input: "re-open src/auth/login.ts lines 1-120 after retry" }),
    ]);

    expect(issues.status).toBe("looping");
    expect(issues.issues.some((issue) => issue.type === "loop")).toBe(true);
  });

  it("detects simulator-style loops even after duplicate events are removed", () => {
    const issues = analyzeSession([
      makeEvent({
        timestamp: 1710000000000 - 8,
        step: 3,
        action: "llm_call",
        input: "does login.ts keep looping on the same callback mismatch?",
        output: "maybe retry the validation path",
      }),
      makeEvent({ timestamp: 1710000000000, step: 1, input: "read src/auth/login.ts lines 1-80 around the callback branch" }),
      makeEvent({ timestamp: 1710000000010, step: 2, input: "read src/auth/login.ts lines 18-110 after the retry" }),
      makeEvent({ timestamp: 1710000000031, step: 4, input: "inspect src/auth/login.ts token validation branch again" }),
      makeEvent({
        timestamp: 1710000000042,
        step: 4,
        action: "run_command",
        input: "pnpm test auth retry",
        output: "still failing",
        metadata: { status: "failure" },
      }),
      makeEvent({ timestamp: 1710000000053, step: 6, input: "re-open src/auth/login.ts around the oauth mismatch guard" }),
      makeEvent({
        timestamp: 1710000000064,
        step: 7,
        action: "llm_call",
        input: "why is login.ts still failing after the last token tweak?",
        output: "same hypothesis with slightly different wording",
        metadata: { status: "unknown" },
      }),
    ]);

    expect(issues.status).toBe("looping");
    expect(issues.issues.some((issue) => issue.type === "loop")).toBe(true);
  });

  it("detects intent drift when the session pivots into a different topic", () => {
    const issues = analyzeSession([
      makeEvent({ step: 1, input: "read src/auth/login.ts to fix oauth callback bug" }),
      makeEvent({ step: 2, action: "llm_call", input: "plan fix for oauth callback mismatch in login.ts" }),
      makeEvent({ step: 3, action: "write_file", input: "patch src/auth/login.ts", metadata: { status: "success", file: "src/auth/login.ts" } }),
      makeEvent({ step: 4, action: "read_file", input: "inspect src/telemetry/logger.ts for noisy console output" }),
      makeEvent({ step: 5, action: "run_command", input: "npm run lint telemetry logger", output: "logger warnings", metadata: { status: "success" } }),
      makeEvent({ step: 6, action: "write_file", input: "refactor logger formatters in src/telemetry/logger.ts", metadata: { status: "success", file: "src/telemetry/logger.ts" } }),
    ]);

    expect(issues.status).toBe("drifting");
    expect(issues.issues.some((issue) => issue.type === "drift")).toBe(true);
  });

  it("detects repeated failures from retries and high failure rate", () => {
    const issues = analyzeSession([
      makeEvent({ step: 1, action: "run_command", input: "npm test payments", output: "timeout", metadata: { status: "failure" } }),
      makeEvent({ step: 2, action: "run_command", input: "npm test payments --runInBand", output: "timeout", metadata: { status: "failure" } }),
      makeEvent({ step: 3, action: "llm_call", input: "why do payment tests keep timing out", output: "retry suggestion", metadata: { status: "failure" } }),
      makeEvent({ step: 4, action: "run_command", input: "npm test payments --verbose", output: "timeout", metadata: { status: "failure" } }),
      makeEvent({ step: 5, action: "read_file", input: "inspect src/payments/retry.ts", metadata: { status: "success" } }),
    ]);

    expect(issues.status).toBe("failing");
    expect(issues.issues.some((issue) => issue.type === "failure")).toBe(true);
    expect(issues.metrics.failureRate).toBeGreaterThan(0.5);
  });
});
