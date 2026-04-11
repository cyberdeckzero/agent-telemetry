import { afterEach, describe, expect, it } from "vitest";

import { GET as getSessionDetail } from "@/app/api/sessions/[sessionId]/route";
import { GET as getSessions } from "@/app/api/sessions/route";
import { monitoringStore } from "@/lib/monitoring/store";

describe("session routes", () => {
  afterEach(() => {
    monitoringStore.reset();
  });

  it("returns separate summaries for interleaved sessions with derived health states", async () => {
    monitoringStore.ingest({
      session_id: "loop-session",
      timestamp: 10,
      step: 3,
      action: "read_file",
      input: "read src/auth/login.ts lines 1-80",
      metadata: { status: "success" },
    });
    monitoringStore.ingest({
      session_id: "failure-session",
      timestamp: 11,
      step: 1,
      action: "run_command",
      input: "npm test payments",
      output: "timeout",
      metadata: { status: "failure" },
    });
    monitoringStore.ingest({
      session_id: "loop-session",
      timestamp: 8,
      step: 1,
      action: "read_file",
      input: "read src/auth/login.ts lines 10-90",
      metadata: { status: "success" },
    });
    monitoringStore.ingest({
      session_id: "failure-session",
      timestamp: 12,
      step: 2,
      action: "run_command",
      input: "npm test payments --runInBand",
      output: "timeout",
      metadata: { status: "failure" },
    });
    monitoringStore.ingest({
      session_id: "loop-session",
      timestamp: 12,
      step: 4,
      action: "llm_call",
      input: "why is login.ts still failing after token parse tweak?",
      metadata: { status: "success" },
    });
    monitoringStore.ingest({
      session_id: "failure-session",
      timestamp: 13,
      step: 3,
      action: "llm_call",
      input: "why do payment tests keep timing out",
      output: "retry suggestion",
      metadata: { status: "failure" },
    });
    monitoringStore.ingest({
      session_id: "loop-session",
      timestamp: 13,
      step: 5,
      action: "read_file",
      input: "inspect src/auth/login.ts token validation branch",
      metadata: { status: "success" },
    });
    monitoringStore.ingest({
      session_id: "loop-session",
      timestamp: 14,
      step: 6,
      action: "run_command",
      input: "pnpm test auth login retry",
      output: "still failing",
      metadata: { status: "failure" },
    });
    monitoringStore.ingest({
      session_id: "loop-session",
      timestamp: 15,
      step: 7,
      action: "read_file",
      input: "re-open src/auth/login.ts lines 1-120 after retry",
      metadata: { status: "success" },
    });

    const response = await getSessions(new Request("http://localhost/api/sessions"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.sessions).toHaveLength(2);
    expect(body.sessions.find((session: { sessionId: string }) => session.sessionId === "loop-session")?.status).toBe("looping");
    expect(body.sessions.find((session: { sessionId: string }) => session.sessionId === "failure-session")?.status).toBe("failing");
  });

  it("returns sorted events and late-event counts on the detail endpoint", async () => {
    monitoringStore.ingest({
      session_id: "detail-session",
      timestamp: 20,
      step: 2,
      action: "read_file",
      input: "read src/app/page.tsx",
      metadata: { status: "success" },
    });
    monitoringStore.ingest({
      session_id: "detail-session",
      timestamp: 10,
      step: 1,
      action: "read_file",
      input: "read src/app/layout.tsx",
      metadata: { status: "success" },
    });

    const response = await getSessionDetail(
      new Request("http://localhost/api/sessions/detail-session"),
      { params: Promise.resolve({ sessionId: "detail-session" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.session.metrics.lateEventCount).toBe(1);
    expect(body.session.events.map((event: { step: number }) => event.step)).toEqual([1, 2]);
  });
});
