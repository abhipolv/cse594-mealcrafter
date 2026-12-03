import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  RecognitionSchema,
  SuggestionSchema,
  type Recognition,
  type RecognizeInput,
  type SuggestedMeal,
  type SuggestInput,
} from "./types";
import type { ProviderResult } from "./index";

// Two ways to reach a model, same request format:
//   anthropic  : Anthropic's API directly (ANTHROPIC_API_KEY). Model ids like "claude-sonnet-5-5".
//   openrouter : OpenRouter's Anthropic-compatible endpoint (OPENROUTER_API_KEY).
//                Model ids like "anthropic/claude-sonnet-5.5" or "openai/gpt-6-luna",
//                so the model bake-off can try other vendors without code changes.
// AI_PROVIDER picks one; otherwise whichever key is set wins (Anthropic first).
const PROVIDER: "anthropic" | "openrouter" =
  process.env.AI_PROVIDER === "openrouter" ||
  (process.env.AI_PROVIDER !== "anthropic" && !process.env.ANTHROPIC_API_KEY && !!process.env.OPENROUTER_API_KEY)
    ? "openrouter"
    : "anthropic";

const client =
  PROVIDER === "openrouter"
    ? new Anthropic({ baseURL: "https://openrouter.ai/api", apiKey: null, authToken: process.env.OPENROUTER_API_KEY })
    : new Anthropic(); // reads ANTHROPIC_API_KEY

const DEFAULTS = {
  anthropic: { recognizer: "claude-opus-5-5", suggester: "claude-sonnet-5-5" },
  openrouter: { recognizer: "anthropic/claude-opus-5.5", suggester: "anthropic/claude-sonnet-5.5" },
}[PROVIDER];
const RECOGNIZER_MODEL = process.env.RECOGNIZER_MODEL || DEFAULTS.recognizer;
const SUGGESTER_MODEL = process.env.SUGGESTER_MODEL || DEFAULTS.suggester;

// Server-side refusal fallback (on by default for Opus 5.5 / Sonnet 5.5; Haiku
// has none). It re-runs a declined request on another model inside one call.
// Anthropic's API only; OpenRouter does not offer it.
function fallbackParams(model: string) {
  if (PROVIDER !== "anthropic" || model.startsWith("claude-haiku")) return {};
  return {
    betas: ["server-side-fallback-2026-07-01" as const],
    fallbacks: "default" as const,
  };
}

export class AiRefusalError extends Error {}

const RECOGNIZER_SYSTEM = `You are the food recognizer in MealCrafter, a meal planning app for students.
You receive photos of one person's refrigerator.
List the food items you can see. Your list will be shown to the user, who checks uncertain items before they are used in meals.

Rules:
- Precision matters more than completeness. An item listed that is not really there causes a failed meal. If you cannot tell what something is, put it in "unclear" instead of guessing a name.
- The same item often appears in several photos. List it once, using the image where it is clearest.
- Set confidence to "high" only when the item is plainly identifiable. Use "cant_see" for wrapped, opaque or hidden food.
- may_contain: list the rule tags the item could reasonably contain as it is normally made or sold (pesto -> tree_nuts, granola -> tree_nuts, sausage -> pork, gummy candy -> gelatin). Leave out tags that the food essentially never contains (ketchup has no peanuts, pork, gelatin or alcohol; plain rice has no milk).
- contents_known is true when a label is readable, when the food is a single plain ingredient (eggs, a bell pepper), or when the food as normally made could not contain any of the user's rule tags (ketchup or mustard for someone avoiding peanuts, pork, gelatin and alcohol). It is false only when the item could reasonably go either way for one of the user's rules (pesto and tree nuts, a sauce that may have wine, an unlabeled leftover).
- Every question costs the user a tap. Do not ask about things with an obvious answer.
- evidence_text: copy label text exactly as printed. Never invent text.
- check_reason: set it only when the user should confirm something that could reasonably go either way: low confidence in what the item is, contents that could plausibly break one of the user's rules, or unclear ownership in a shared fridge. Keep it to one short line. Otherwise null.
- Do not describe medication, supplements, or other private non-food items. Count them in skipped_private and nothing else.
- Never say whether food is safe to eat or spoiled.`;

function describeRules(tags: string[]) {
  return tags.length ? `The user's food rules (tags): ${tags.join(", ")}.` : "The user recorded no food rules.";
}

export async function liveRecognize(input: RecognizeInput): Promise<ProviderResult<Recognition>> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  input.images.forEach((img, i) => {
    content.push({ type: "text", text: `Image ${i}:` });
    content.push({
      type: "image",
      source: { type: "base64", media_type: img.mediaType, data: img.data.toString("base64") },
    });
  });
  content.push({
    type: "text",
    text: `${describeRules(input.ruleTags)} List the items.`,
  });

  const response = await client.beta.messages.parse({
    model: RECOGNIZER_MODEL,
    max_tokens: 16000,
    system: RECOGNIZER_SYSTEM,
    messages: [{ role: "user", content }],
    output_config: { format: betaZodOutputFormat(RecognitionSchema), effort: "medium" },
    ...fallbackParams(RECOGNIZER_MODEL),
  });

  if (response.stop_reason === "refusal") throw new AiRefusalError("The recognizer declined this image.");
  if (!response.parsed_output) throw new Error(`Recognizer returned no parsable output (${response.stop_reason})`);
  return { value: response.parsed_output, model: response.model };
}

const SUGGESTER_SYSTEM = `You are the meal suggester in MealCrafter, a meal planning app for students who cook with limited time and money.
Suggest simple dinners the user can cook tonight from the inventory given.

Rules:
- Use inventory items by their id (item_id). An ingredient not in the inventory gets item_id null and counts toward extra_cost_cents.
- Prefer items with the earliest use-by dates.
- Respect the time limit. Count pans honestly.
- Never use an ingredient that conflicts with the user's food rules. A separate check will remove any meal that does, so a conflicting meal is wasted.
- Keep steps short and concrete. No claims that food is safe or fresh.`;

export async function liveSuggest(input: SuggestInput): Promise<ProviderResult<SuggestedMeal[]>> {
  const inventory = input.inventory
    .map((i) => `- id=${i.id} | ${i.name}${i.quantity ? ` (${i.quantity})` : ""} | ${i.state}${i.useBy ? ` | use by ${i.useBy}` : ""}`)
    .join("\n");
  const prompt = `Time available: ${input.minutes} minutes.
${input.readyOnly ? "Use only food that is ready to cook now (nothing frozen)." : "Frozen food may be used if it can thaw in time."}
Food rules: ${input.ruleLabels.length ? input.ruleLabels.join(", ") : "none"}.
Suggest ${input.count} different meals.

Inventory:
${inventory}`;

  const response = await client.beta.messages.parse({
    model: SUGGESTER_MODEL,
    max_tokens: 16000,
    system: SUGGESTER_SYSTEM,
    messages: [{ role: "user", content: prompt }],
    output_config: { format: betaZodOutputFormat(SuggestionSchema), effort: "low" },
    ...fallbackParams(SUGGESTER_MODEL),
  });

  if (response.stop_reason === "refusal") throw new AiRefusalError("The suggester declined this request.");
  if (!response.parsed_output) throw new Error(`Suggester returned no parsable output (${response.stop_reason})`);
  return { value: response.parsed_output.meals, model: response.model };
}
