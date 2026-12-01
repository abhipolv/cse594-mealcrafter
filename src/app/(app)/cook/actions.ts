"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { suggestMeals } from "@/lib/meals";
import { logEvent } from "@/lib/events-server";
import { MAX_MINUTES, MIN_MINUTES } from "./minutes";

export type CookState = { error?: string };


const Input = z.object({
  minutes: z.coerce.number().int().min(MIN_MINUTES).max(MAX_MINUTES),
  readyOnly: z.boolean(),
  allowReserved: z.boolean(),
  forDay: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
});

function parse(formData: FormData) {
  // A typed time (17) wins over the preset chips.
  const custom = String(formData.get("customMinutes") ?? "").trim();
  return Input.safeParse({
    minutes: custom || formData.get("minutes"),
    readyOnly: formData.get("readyOnly") === "on",
    allowReserved: formData.get("allowReserved") === "1",
    forDay: formData.get("forDay") ?? "",
  });
}

async function suggest(userId: string, data: z.infer<typeof Input>): Promise<string | null> {
  try {
    const r = await suggestMeals(userId, {
      minutes: data.minutes,
      readyOnly: data.readyOnly,
      allowReserved: data.allowReserved,
      forDay: data.forDay || undefined,
    });
    return r.suggestionId;
  } catch (err) {
    console.error("suggestMeals failed", err);
    return null;
  }
}

/** 08 "Show meals": asks for suggestions through the rule filter and opens 09 with the result. */
export async function findMeals(_prev: CookState, formData: FormData): Promise<CookState> {
  const user = await requireUser();
  const parsed = parse(formData);
  if (!parsed.success) return { error: `Pick how much time you have, from ${MIN_MINUTES} to ${MAX_MINUTES} minutes.` };
  const id = await suggest(user.id, parsed.data);
  if (!id) return { error: "I couldn't get meal ideas right now. Try again in a moment." };
  redirect(`/cook/results?s=${id}`);
}

/**
 * 09 "Use it anyway" and "Try with more time": runs the search again at once
 * with the changed setting, instead of going back to the 08 form.
 */
export async function rerunMeals(formData: FormData) {
  const user = await requireUser();
  const parsed = parse(formData);
  const back = String(formData.get("from") ?? "");
  if (!parsed.success) redirect("/cook");
  const target = String(formData.get("target") ?? "") === "more_time" ? "more_time" : "use_anyway";
  await logEvent(user.id, "tap", "09", { target, minutes: parsed.data.minutes, from: back });
  const id = await suggest(user.id, parsed.data);
  if (id) redirect(`/cook/results?s=${id}`);
  // Stay on the results the user was looking at, with a note that the new search failed.
  redirect(/^[0-9a-f-]{36}$/.test(back) ? `/cook/results?s=${back}&failed=1` : "/cook");
}
