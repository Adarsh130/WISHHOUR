import { Shell } from "@/components/Shell";
import { Dashboard } from "@/components/account";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Shell title="Your checkout">
      <Dashboard id={id} />
    </Shell>
  );
}
