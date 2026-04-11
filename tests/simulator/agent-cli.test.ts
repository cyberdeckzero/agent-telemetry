import { execFileSync } from "node:child_process";

import { describe, expect, it } from "vitest";

type SimulatedEvent = {
  session_id: string;
  input: string;
  metadata?: {
    status?: string;
  };
};

function runAgent(args: string[]): SimulatedEvent[] {
  const output = execFileSync("python3", ["agent.py", ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });

  return output
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SimulatedEvent);
}

describe("agent simulator", () => {
  it("emits interleaved loop sessions with varied repeated actions in dry-run mode", () => {
    const events = runAgent(["--scenario", "loop", "--session-count", "2", "--dry-run", "--seed", "7"]);

    expect(new Set(events.map((event) => event.session_id)).size).toBe(2);
    expect(events.some((event, index) => index > 0 && event.session_id !== events[index - 1]?.session_id)).toBe(true);

    const firstSession = events[0]?.session_id;
    const firstSessionInputs = events.filter((event) => event.session_id === firstSession).map((event) => event.input);

    expect(new Set(firstSessionInputs).size).toBeGreaterThan(3);
  });

  it("emits repeated failures for the failure scenario", () => {
    const events = runAgent(["--scenario", "failure", "--dry-run", "--seed", "11"]);
    const failures = events.filter((event) => event.metadata?.status === "failure");

    expect(events.length).toBeGreaterThan(4);
    expect(failures.length).toBeGreaterThanOrEqual(3);
  });
});
