import { Shell } from "@/components/Shell";
export default function Terms() {
  return (
    <Shell title="Terms and refunds">
      <article className="panel prose">
        <h2>Sharing a celebration</h2>
        <p>
          Only upload photos and messages you have permission to share. Obtain
          consent from everyone pictured and a parent or guardian for a minor.
          You retain ownership and give WishHour permission to store, review and
          display your submissions for this celebration.
        </p>
        <p>
          Keep the live and guest links within your intended audience. Anyone
          with a link can open it. Selecting the homepage feature gives
          permission to list the approved celebration publicly during its live
          time.
        </p>
        <h2>Moderation and music</h2>
        <p>
          Photos, names, messages and guest wishes are reviewed before display.
          Abusive, intimate, unlawful or non-consensual material may be
          rejected. Use Report on a live or memory page to request review. Music
          comes from the supplied royalty-free catalogue.
        </p>
        <h2>Bookings and refunds</h2>
        <p>
          Prices are shown in INR before payment. We hold your selected hour
          for up to 20 minutes. A captured payment confirmed after the hold ends is
          queued for a full refund. Cancel in My bookings at least 24 hours
          before the start for a full refund. Later bookings are ineligible for
          self-service cancellation.
        </p>
        <h2>Memory pages</h2>
        <p>
          Viewing continues for seven days after the celebration, or with no
          scheduled expiry if permanent memory was purchased. Guest
          contributions close at the end of the booked interval.
        </p>
      </article>
    </Shell>
  );
}
