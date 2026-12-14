import Link from "next/link";
import { Cake, ArrowUpRight, UserRound } from "lucide-react";
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="WishHour home">
      <span className="brand-icon">
        <Cake size={24} />
      </span>
      Wish<span>Hour</span>
    </Link>
  );
}
export function Nav() {
  return (
    <header>
      <div className="wrap nav">
        <Brand />
        <nav aria-label="Main navigation">
          <Link href="/#book">Book an hour</Link>
          <Link href="/studio">Photos & wishes</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="/demo">Live demo</Link>
          <Link href="/#faq">FAQ</Link>
        </nav>
        <Link className="account" href="/dashboard">
          <UserRound size={15} /> My bookings
        </Link>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="wrap">
      <Brand />
      <span>Made for birthdays, wherever you are.</span>
      <Link href="/terms">
        Terms and refunds <ArrowUpRight size={13} />
      </Link>
    </footer>
  );
}
export function Shell({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <>
      <Nav />
      <main className="wrap inner">
        <h1>{title}</h1>
        {children}
      </main>
      <Footer />
    </>
  );
}
