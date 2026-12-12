import { Shell } from "@/components/Shell";
import Admin from "@/components/Admin";
export default async function Page() {
  return (
    <Shell title="Studio administration">
      <Admin />
    </Shell>
  );
}
