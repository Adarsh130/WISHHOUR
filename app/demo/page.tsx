import Spotlight from "@/components/Spotlight";
export const metadata = { robots: { index: false, follow: false } };
export default async function Page() {
  return <Spotlight demo />;
}
