import { afterEach, describe, expect, it } from "vitest";

import { POST } from "@/app/api/events/route";
import { monitoringStore } from "@/lib/monitoring/store";

describe("POST /api/events", () => {
  afterEach(() => {
    monitoringStore.reset();
  });

  it("accepts partial payloads and deduplicates exact repeats", async () => {
    const payload = {
      session_id: "session-a",
      timestamp: 1710000000000,
      step: 3,
      action: "read_file",
      input: "read src/auth/login.ts",
    };

    const firstResponse = await POST(
      new Request("http://localhost/api/events", {
        method: "POST",
        body: JSON.stringify(payload),
        headers: {
          "content-type": "application/json",
        },
      }),
    );
    const secondResponse = await POST(
      new Request("http://localhost/api/events", {
        method: "POST",
        body: JSON.stringify(payload),
        headers: {
          "content-type": "application/json",
        },
      }),
    );

    expect(firstResponse.status).toBe(202);
    expect(secondResponse.status).toBe(202);

    const firstBody = await firstResponse.json();
    const secondBody = await secondResponse.json();

    expect(firstBody.accepted).toBe(true);
    expect(secondBody.duplicate).toBe(true);
    expect(monitoringStore.getSession("session-a")?.metrics.totalSteps).toBe(1);
  });

  it("normalizes malformed payloads instead of dropping them", async () => {
    const response = await POST(
      new Request("http://localhost/api/events", {
        method: "POST",
        body: JSON.stringify({
          action: "not-real",
          metadata: null,
        }),
        headers: {
          "content-type": "application/json",
        },
      }),
    );

    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.session_id).toBe("unknown-session");
    expect(monitoringStore.getSession("unknown-session")?.events[0]?.action).toBe("unknown");
  });
});
