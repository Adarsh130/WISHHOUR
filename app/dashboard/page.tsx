import { Shell } from "@/components/Shell";
import { Dashboard } from "@/components/account";
export default async function Page() {
  return (
    <Shell title="My bookings">
      <Dashboard />
    </Shell>
  );
}
