import { notFound } from "next/navigation";

import { SessionDetail } from "@/components/session-detail";
import { monitoringStore } from "@/lib/monitoring/store";

export const dynamic = "force-dynamic";

type SessionPageProps = {
  params: Promise<{ sessionId: string }>;
};

export default async function SessionPage({ params }: SessionPageProps) {
  const { sessionId } = await params;
  const session = monitoringStore.getSession(decodeURIComponent(sessionId));

  if (!session) {
    notFound();
  }

  return (
    <main className="shell">
      <a className="back-link" href="/">
        Back to sessions
      </a>
      <SessionDetail session={session} />
    </main>
  );
}
