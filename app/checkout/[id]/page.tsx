import { Shell } from "@/components/Shell";
import { Dashboard } from "@/components/account";
import { requireUser } from "@/lib/db";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireUser();
  return (
    <Shell title="Your checkout">
      <Dashboard id={id} />
    </Shell>
  );
}
