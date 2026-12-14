import { Shell } from "@/components/Shell";
import Calendar from "@/components/Calendar";
import { requireUser } from "@/lib/db";
export default async function Page() {
  await requireUser();
  return (
    <Shell title="Find their birthday hour.">
      <Calendar />
    </Shell>
  );
}
