import { NextResponse } from "next/server";

import { monitoringStore } from "@/lib/monitoring/store";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    sessions: monitoringStore.listSessions(),
  });
}
