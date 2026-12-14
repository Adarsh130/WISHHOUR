import { Shell } from "@/components/Shell";
import { requireUser } from "@/lib/db";

export default async function Page({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  await requireUser();
  await params;
  return (
    <Shell title="Create your birthday page">
      <div className="panel form narrow">
        <p>This page builder is available in Phase 5.</p>
      </div>
    </Shell>
  );
}
