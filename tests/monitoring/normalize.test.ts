import { describe, expect, it } from "vitest";

import { normalizeEvent } from "@/lib/monitoring/normalize";

describe("normalizeEvent", () => {
  it("fills missing optional fields and preserves required values", () => {
    const event = normalizeEvent({
      session_id: "session-a",
      timestamp: 1710000000000,
      step: 2,
      action: "read_file",
      input: "inspect src/auth.ts",
    });

    expect(event.sessionId).toBe("session-a");
    expect(event.metadata.status).toBe("unknown");
    expect(event.metadata.file).toBeUndefined();
    expect(event.output).toBe("");
  });

  it("keeps malformed payloads ingestible by adding safe defaults", () => {
    const event = normalizeEvent({
      session_id: "",
      timestamp: undefined,
      step: null,
      action: "not-real",
      metadata: null,
    });

    expect(event.sessionId).toBe("unknown-session");
    expect(event.timestamp).toBeTypeOf("number");
    expect(event.action).toBe("unknown");
    expect(event.step).toBeNull();
  });
});
