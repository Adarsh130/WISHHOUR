import { Shell } from "@/components/Shell";
import Editor from "@/components/Editor";
import { requireUser } from "@/lib/db";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireUser();
  return (
    <Shell title="Add photos & a birthday wish">
      <Editor id={id} />
    </Shell>
  );
}
