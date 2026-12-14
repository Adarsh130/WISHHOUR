import { Shell } from "@/components/Shell";
import { Login } from "@/components/account";
export default async function Page() {
  return (
    <Shell title="Sign in to WishHour">
      <Login />
    </Shell>
  );
}
