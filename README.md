# Agent Monitoring System

Local monitoring system for AI development agents. It ingests noisy event streams, normalizes and analyzes them per session, detects loops/drift/failure patterns, and exposes the results through a minimal Next.js dashboard.

## Stack

- Next.js app router for the UI and JSON API
- Shared TypeScript processing layer for normalization, metrics, and issue detection
- In-memory event store for low-friction local debugging
- Python 3 CLI simulator for generating realistic multi-session traffic
- Vitest + Testing Library for behavior-level tests

## Setup

1. Install dependencies:

```bash
npm install
```

2. Start the app:

```bash
npm run dev
```

3. In another terminal, emit traffic:

```bash
python3 agent.py --scenario loop --session-count 3 --base-url http://localhost:3000
```

4. Open `http://localhost:3000`.

## API

### `POST /api/events`

Accepts the event shape from the prompt. The handler is intentionally forgiving:

- missing fields are normalized to safe defaults
- invalid `action` values become `unknown`
- missing `metadata.status` becomes `unknown`
- exact duplicate events are accepted but ignored for storage
- late arrivals are retained and reordered on read

Example:

```bash
curl -X POST http://localhost:3000/api/events \
  -H 'content-type: application/json' \
  -d '{
    "session_id":"demo-1",
    "timestamp":1710000000000,
    "step":1,
    "action":"read_file",
    "input":"read src/app/page.tsx",
    "output":"",
    "metadata":{"status":"success"}
  }'
```

### `GET /api/sessions`

Returns all sessions with health status, metrics, issues, and insight summaries.

### `GET /api/sessions/:sessionId`

Returns the full analyzed session, including the sorted event timeline.

## Simulator

The simulator supports the required scenarios:

```bash
python3 agent.py --scenario normal --dry-run
python3 agent.py --scenario loop --session-count 2 --dry-run
python3 agent.py --scenario drift --dry-run
python3 agent.py --scenario failure --dry-run
```

Notes:

- `--dry-run` prints newline-delimited JSON events instead of posting them
- `--session-count` creates multiple concurrent sessions
- sessions are interleaved by default
- generated traffic includes duplicates, repeated step numbers, missing metadata, and late timestamps

## Architecture

### Data flow

1. `POST /api/events` parses the request and forwards it to the shared store.
2. The store normalizes the event, computes a fingerprint, and ignores exact duplicates.
3. Sessions retain all deduplicated normalized events in memory.
4. When the UI or session API reads a session, the analysis layer sorts events, computes metrics, detects issues, and generates summaries.

### Storage choice

This build uses an in-memory singleton store.

Why:

- fastest path to a working local system
- deterministic tests with no external services
- very cheap read/write path for high-frequency local bursts

Trade-off:

- state disappears on restart
- not suitable for multi-instance production deployment
- no historical persistence or query indexing

If this were moving beyond local debugging, the first upgrade would be a durable append-only event table plus per-session materialized summaries.

### Real-time vs batch

This implementation is near-real-time, not batch:

- ingestion is synchronous and cheap
- analysis is recomputed on read from the in-memory session bucket
- that keeps write logic simple while still making the UI reflect new events immediately after refresh

Trade-off:

- repeated reads recompute session analysis
- acceptable for local/demo scale, but not ideal for long-running or very large sessions

## Detection logic

The detectors use weighted heuristics instead of exact string matching.

### Loop detection

Signals:

- repeated action families in the recent window
- repeated focus target such as the same file/path
- semantic overlap between tokenized events
- low novelty in recent tokens

Reasoning:

- real loops are rarely byte-for-byte duplicates
- an agent often bounces between the same file, command, and question with slight wording changes
- the score therefore combines focus repetition, action repetition, similarity, and novelty instead of relying on equality

### Drift detection

Signals:

- weak token overlap between the early and late halves of a session
- late-phase internal coherence
- high share of new late-phase tokens
- some action-mix divergence

Reasoning:

- drift should look like a coherent pivot, not random noise
- low early/late overlap alone is not enough; the later phase also needs to look intentional

### Failure detection

Signals:

- longest consecutive failure streak
- failure rate across status-bearing events

Reasoning:

- repeated retries with no successful recovery are the clearest operational failure pattern
- the detector marks sessions as failing when failures cluster or dominate the session

## Edge-case handling

- Out-of-order events: sorted by `timestamp`, then `step`, then ingest sequence
- Duplicate events: exact duplicates collapse via normalized fingerprints
- Duplicate step numbers: preserved; step numbers are treated as hints, not unique keys
- Missing metadata: normalized to `status: "unknown"`
- Partial events: accepted with safe defaults like `unknown-session`
- Bursts: ingestion is constant-time per event and avoids blocking work beyond normalization + dedupe
- Mixed streams: the store keeps isolated buckets per `session_id`

## Verification

Run the full test suite:

```bash
npm test
```

Build the app:

```bash
npm run build
```

## Trade-offs

- No database or background worker yet. That keeps the project small, but limits durability and horizontal scale.
- No authentication or multi-user concerns. This is focused on local agent debugging.
- The heuristics are intentionally explainable. A richer production system could add embeddings or sequence models, but this version favors transparency and testability.
# Sploink-Assignment
