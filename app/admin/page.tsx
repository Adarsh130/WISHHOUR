import { Shell } from "@/components/Shell";
import Admin from "@/components/Admin";
import { requireAdmin } from "@/lib/db";
export default async function Page() {
  await requireAdmin();
  return (
    <Shell title="Studio administration">
      <Admin />
    </Shell>
  );
}
