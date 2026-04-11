#!/usr/bin/env python3
from __future__ import annotations

import argparse
import copy
import json
import random
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any


SCENARIOS = ("normal", "loop", "drift", "failure")


@dataclass
class SimulatorConfig:
    scenario: str
    session_count: int
    base_url: str
    endpoint: str
    dry_run: bool
    delay_ms: int
    seed: int


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Simulate noisy AI-agent activity streams.")
    parser.add_argument("--scenario", choices=SCENARIOS, required=True)
    parser.add_argument("--session-count", type=int, default=1)
    parser.add_argument("--base-url", default="http://localhost:3000")
    parser.add_argument("--endpoint", default="/api/events")
    parser.add_argument("--delay-ms", type=int, default=0)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--seed", type=int, default=int(time.time()))
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    config = SimulatorConfig(
      scenario=args.scenario,
      session_count=max(args.session_count, 1),
      base_url=args.base_url.rstrip("/"),
      endpoint=args.endpoint if args.endpoint.startswith("/") else f"/{args.endpoint}",
      dry_run=args.dry_run,
      delay_ms=max(args.delay_ms, 0),
      seed=args.seed,
    )
    rng = random.Random(config.seed)
    session_payloads = build_sessions(config, rng)
    stream = interleave_sessions(session_payloads, rng)

    if config.dry_run:
        for event in stream:
            print(json.dumps(event, separators=(",", ":")))
        return 0

    return post_stream(stream, config)


def build_sessions(config: SimulatorConfig, rng: random.Random) -> list[list[dict[str, Any]]]:
    start = int(time.time() * 1000)
    sessions: list[list[dict[str, Any]]] = []

    for index in range(config.session_count):
        session_id = f"{config.scenario}-{index + 1:02d}-{rng.randrange(1000, 9999)}"
        start_timestamp = start + index * 40
        events = build_scenario_events(config.scenario, session_id, start_timestamp, rng)
        sessions.append(apply_noise(events, config.scenario, rng))

    return sessions


def build_scenario_events(
    scenario: str,
    session_id: str,
    start_timestamp: int,
    rng: random.Random,
) -> list[dict[str, Any]]:
    if scenario == "normal":
        return normal_events(session_id, start_timestamp, rng)
    if scenario == "loop":
        return loop_events(session_id, start_timestamp, rng)
    if scenario == "drift":
        return drift_events(session_id, start_timestamp, rng)
    return failure_events(session_id, start_timestamp, rng)


def normal_events(session_id: str, start_timestamp: int, rng: random.Random) -> list[dict[str, Any]]:
    file_path = rng.choice(["src/app/page.tsx", "src/app/dashboard.tsx", "src/ui/session-card.tsx"])
    return [
        event(session_id, start_timestamp, 1, "read_file", f"read {file_path} to understand the current session layout", "", "success"),
        event(session_id, start_timestamp + 12, 2, "llm_call", f"outline a safe refactor for {file_path} and session summaries", "focus on layout and metrics", "success"),
        event(session_id, start_timestamp + 25, 3, "write_file", f"patch {file_path} with a lighter summary component", "", "success", file_path),
        event(session_id, start_timestamp + 38, 4, "run_command", "npm test session-list", "all tests passed", "success"),
        event(session_id, start_timestamp + 52, 5, "run_command", "npm run build", "build completed", "success"),
        event(session_id, start_timestamp + 64, 6, "write_file", "update README usage notes for the dashboard flow", "", "success", "README.md"),
    ]


def loop_events(session_id: str, start_timestamp: int, rng: random.Random) -> list[dict[str, Any]]:
    file_path = rng.choice(["src/auth/login.ts", "src/auth/session.ts", "src/auth/token.ts"])
    variations = [
        f"read {file_path} lines 1-80 around the callback branch",
        f"read {file_path} lines 18-110 after the retry",
        f"inspect {file_path} token validation branch again",
        f"re-open {file_path} around the oauth mismatch guard",
    ]
    questions = [
        f"why is {file_path.split('/')[-1]} still failing after the last token tweak?",
        f"does {file_path.split('/')[-1]} keep looping on the same callback mismatch?",
    ]
    commands = [
        "npm test auth login -- --runInBand",
        "npm test auth session -- --runInBand",
        "pnpm test auth retry",
    ]
    return [
        event(session_id, start_timestamp, 1, "read_file", variations[0], "", "success"),
        event(session_id, start_timestamp + 10, 2, "read_file", variations[1], "", "success"),
        event(session_id, start_timestamp + 20, 3, "llm_call", rng.choice(questions), "maybe retry the validation path", "success"),
        event(session_id, start_timestamp + 31, 4, "read_file", variations[2], "", "success"),
        event(session_id, start_timestamp + 42, 5, "run_command", rng.choice(commands), "still failing", "failure"),
        event(session_id, start_timestamp + 53, 6, "read_file", variations[3], "", "success"),
        event(session_id, start_timestamp + 64, 7, "llm_call", rng.choice(questions), "same hypothesis with slightly different wording", "success"),
    ]


def drift_events(session_id: str, start_timestamp: int, rng: random.Random) -> list[dict[str, Any]]:
    auth_file = rng.choice(["src/auth/login.ts", "src/auth/callback.ts"])
    telemetry_file = rng.choice(["src/telemetry/logger.ts", "src/telemetry/formatter.ts"])
    return [
        event(session_id, start_timestamp, 1, "read_file", f"read {auth_file} to fix the oauth callback mismatch", "", "success"),
        event(session_id, start_timestamp + 10, 2, "llm_call", f"plan a narrow fix for the oauth callback bug in {auth_file}", "auth flow looks brittle", "success"),
        event(session_id, start_timestamp + 21, 3, "write_file", f"patch {auth_file} around the callback parser", "", "success", auth_file),
        event(session_id, start_timestamp + 33, 4, "read_file", f"inspect {telemetry_file} because the auth trace output is noisy", "", "success"),
        event(session_id, start_timestamp + 44, 5, "run_command", "npm run lint telemetry logger", "logger warnings", "success"),
        event(session_id, start_timestamp + 56, 6, "write_file", f"refactor formatter decisions in {telemetry_file}", "", "success", telemetry_file),
        event(session_id, start_timestamp + 69, 7, "read_file", f"review {telemetry_file} to tighten console output instead of returning to auth", "", "success"),
    ]


def failure_events(session_id: str, start_timestamp: int, rng: random.Random) -> list[dict[str, Any]]:
    file_path = rng.choice(["src/payments/retry.ts", "src/infra/queue.ts", "src/worker/runner.ts"])
    commands = [
        "npm test payments",
        "npm test payments -- --runInBand",
        "npm test payments -- --verbose",
        "npm test queue-worker -- --runInBand",
    ]
    return [
        event(session_id, start_timestamp, 1, "run_command", commands[0], "timeout", "failure"),
        event(session_id, start_timestamp + 11, 2, "run_command", commands[1], "timeout", "failure"),
        event(session_id, start_timestamp + 22, 3, "llm_call", "why do the tests keep timing out after every retry", "suggest another retry", "failure"),
        event(session_id, start_timestamp + 34, 4, "run_command", commands[2], "timeout", "failure"),
        event(session_id, start_timestamp + 45, 5, "read_file", f"inspect {file_path} for retry jitter", "", "success"),
        event(session_id, start_timestamp + 58, 6, "run_command", rng.choice(commands), "timeout", "failure"),
    ]


def apply_noise(events: list[dict[str, Any]], scenario: str, rng: random.Random) -> list[dict[str, Any]]:
    noisy = copy.deepcopy(events)

    if len(noisy) >= 3:
        noisy[2]["timestamp"] = noisy[0]["timestamp"] - rng.randint(3, 15)

    if len(noisy) >= 5:
        noisy[4]["step"] = noisy[3]["step"]

    if len(noisy) >= 4:
        metadata_index = 3 if scenario == "failure" else len(noisy) - 1
        noisy[metadata_index] = dict(noisy[metadata_index])
        noisy[metadata_index].pop("metadata", None)

    duplicate_index = 1 if scenario == "loop" else min(len(noisy) - 1, 2)
    noisy.insert(duplicate_index + 1, copy.deepcopy(noisy[duplicate_index]))

    return noisy


def interleave_sessions(session_payloads: list[list[dict[str, Any]]], rng: random.Random) -> list[dict[str, Any]]:
    queues = [list(payload) for payload in session_payloads]
    stream: list[dict[str, Any]] = []

    while any(queues):
        candidates = [index for index, queue in enumerate(queues) if queue]
        chosen = rng.choice(candidates)
        stream.append(queues[chosen].pop(0))

    return stream


def post_stream(events: list[dict[str, Any]], config: SimulatorConfig) -> int:
    url = f"{config.base_url}{config.endpoint}"
    failures = 0

    for event_payload in events:
        request = urllib.request.Request(
            url,
            data=json.dumps(event_payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            with urllib.request.urlopen(request) as response:
                body = response.read().decode("utf-8")
                print(body)
        except urllib.error.URLError as error:
            failures += 1
            print(
                f"failed to POST event for {event_payload.get('session_id')}: {error}",
                file=sys.stderr,
            )

        if config.delay_ms:
            time.sleep(config.delay_ms / 1000)

    return 1 if failures else 0


def event(
    session_id: str,
    timestamp: int,
    step: int,
    action: str,
    input_text: str,
    output_text: str,
    status: str,
    file_path: str | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "session_id": session_id,
        "timestamp": timestamp,
        "step": step,
        "action": action,
        "input": input_text,
        "output": output_text,
        "metadata": {
            "status": status,
        },
    }

    if file_path:
        payload["metadata"]["file"] = file_path

    return payload


if __name__ == "__main__":
    raise SystemExit(main())
