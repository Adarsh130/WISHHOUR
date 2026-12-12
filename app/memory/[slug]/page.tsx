import Spotlight from "@/components/Spotlight";
export const metadata = { robots: { index: false, follow: false } };
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <Spotlight slug={(await params).slug} />;
}
