"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { saveProfile } from "@/lib/data/profile";
import { logEvent } from "@/lib/events-server";

/** G08: the user confirms their roommates agreed to fridge photos being analyzed. */
export async function giveConsent() {
  const user = await requireUser();
  await saveProfile(user.id, { fridgeConsentAt: new Date() });
  await logEvent(user.id, "consent", "G08", { answer: "agreed", next: "photo" });
  redirect("/add/scan?mode=photo");
}

export async function chooseTyped() {
  const user = await requireUser();
  await logEvent(user.id, "consent", "G08", { answer: "typed_instead" });
  redirect("/add/scan?mode=typed");
}
