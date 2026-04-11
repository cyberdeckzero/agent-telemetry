import { NextResponse } from "next/server";

import { monitoringStore } from "@/lib/monitoring/store";

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

export async function GET(_request: Request, context: RouteContext): Promise<NextResponse> {
  const { sessionId } = await context.params;
  const session = monitoringStore.getSession(sessionId);

  if (!session) {
    return NextResponse.json(
      {
        error: `Unknown session: ${sessionId}`,
      },
      { status: 404 },
    );
  }

  return NextResponse.json({
    session,
  });
}
