"use server";

import { z } from "zod";
import { db, HttpError, user } from "@/lib/db";
import { demoCheckout } from "@/lib/common";

type HoldSlotResult =
  | {
      ok: true;
      booking: {
        id: string;
        startsAt: string;
        expiresAt: string;
        amount: number;
      };
    }
  | { ok: false; error: string; signIn?: boolean };

export async function holdSlot(input: string): Promise<HoldSlotResult> {
  const parsed = z.iso.datetime().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Choose a valid start time." };
  }

  let buyer;
  try {
    buyer = await user();
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      return {
        ok: false,
        error: "Sign in with Google before reserving a time.",
        signIn: true,
      };
    }
    throw error;
  }
  const { data, error } = await db()
    .rpc(demoCheckout ? "hold_demo_slot" : "hold_slot", {
      p_buyer: buyer.id,
      p_start: parsed.data,
    })
    .single<{
      id: string;
      starts_at: string;
      expires_at: string;
      amount: number;
    }>();

  if (error) {
    if (error.code === "23505" || error.code === "23P01") {
      return {
        ok: false,
        error:
          "That hour was just booked. Refresh the calendar and choose another.",
      };
    }
    if (error.message.includes("SLOT_BLOCKED")) {
      return {
        ok: false,
        error: "That hour is unavailable. Choose another time.",
      };
    }
    if (error.message.includes("SLOT_OUT_OF_RANGE")) {
      return {
        ok: false,
        error: "Choose an available hour within the next 30 days.",
      };
    }
    if (error.message.includes("SLOT_IN_PAST")) {
      return {
        ok: false,
        error: "That hour has already started. Choose a future time.",
      };
    }
    console.error("WishHour slot hold", error.code, error.message);
    return {
      ok: false,
      error: "Could not hold that hour. Refresh the calendar and try again.",
    };
  }

  return {
    ok: true,
    booking: {
      id: data.id,
      startsAt: data.starts_at,
      expiresAt: data.expires_at,
      amount: data.amount,
    },
  };
}
