import { Shell } from "@/components/Shell";
import { Dashboard } from "@/components/account";
import { requireUser } from "@/lib/db";
export default async function Page() {
  await requireUser();
  return (
    <Shell title="My bookings">
      <Dashboard />
    </Shell>
  );
}
