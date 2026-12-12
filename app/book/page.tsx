import { Shell } from "@/components/Shell";
import Calendar from "@/components/Calendar";
export default async function Page() {
  return (
    <Shell title="Find their birthday hour.">
      <Calendar />
    </Shell>
  );
}
