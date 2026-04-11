import { NextResponse } from "next/server";

import { monitoringStore } from "@/lib/monitoring/store";
import type { RawAgentEvent } from "@/lib/monitoring/types";

export async function POST(request: Request): Promise<NextResponse> {
  const body = await parseBody(request);
  const result = monitoringStore.ingest(body);

  return NextResponse.json(
    {
      accepted: !result.duplicate,
      duplicate: result.duplicate,
      session_id: result.session.sessionId,
      status: result.session.status,
      total_steps: result.session.metrics.totalSteps,
    },
    { status: 202 },
  );
}

async function parseBody(request: Request): Promise<RawAgentEvent> {
  try {
    const body = (await request.json()) as unknown;

    return typeof body === "object" && body !== null ? (body as RawAgentEvent) : {};
  } catch {
    return {};
  }
}
