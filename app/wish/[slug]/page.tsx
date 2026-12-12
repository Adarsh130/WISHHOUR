import { Shell } from "@/components/Shell";
import Editor from "@/components/Editor";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Shell title="Leave a birthday wish.">
      <Editor id={slug} guest />
    </Shell>
  );
}
