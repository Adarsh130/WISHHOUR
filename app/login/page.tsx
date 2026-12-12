import { Shell } from "@/components/Shell";
import { Login } from "@/components/account";
export default async function Page() {
  return (
    <Shell title="Welcome to WishHour.">
      <Login />
    </Shell>
  );
}
