import { Shell } from "@/components/Shell";
import Link from "next/link";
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
        <p>Open My bookings to find your spotlight and add photos and a birthday wish.</p>
        <Link className="btn primary" href="/dashboard">Open My bookings</Link>
      </div>
    </Shell>
  );
}
