// The rule filter: plain code, no AI. Every meal suggestion passes through
// checkMeal() before the user sees it. A meal is removed when
//   1. an ingredient name matches a keyword for one of the user's rules, or
//   2. an ingredient comes from an inventory item that may contain a ruled-out
//      tag, or
//   3. an ingredient comes from an item the user has not checked, or whose
//      contents are unknown while the user has any rule (we cannot verify it).
//      The recognizer marks single plain foods (eggs, a pepper) and readable
//      labels as contents_known; answering a review card should set it too.
//   4. an ingredient or the item it comes from names a word the user typed
//      under "+ Other" in setup (custom rules, matched as whole words).
// One exception to 1: when the user answered a review card for an item ("No
// tree nuts" on "Basil pesto"), the tag is recorded in evidence.clearedTags,
// and the keywords in that item's own name ("pesto") no longer count for that
// tag. Any other keyword in the ingredient name still removes the meal.
// This is what lets us claim N1 (zero rule violations) even when a model is wrong.
import { RULE_KEYWORDS, RULE_LABELS, type RuleTag } from "./taxonomy";

export type FilterIngredient = { name: string; itemId?: string };

export type FilterItem = {
  id: string;
  name: string;
  status: string;
  mayContain: RuleTag[];
  contentsKnown: boolean;
  /** Rule tags the user said this item does not have, on a review card. */
  evidence?: { clearedTags?: RuleTag[] };
};

export type FilterResult = { allowed: boolean; reasons: string[] };

function normalize(s: string): string {
  return ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

/** Words from `words` that appear as whole words (or phrases) in `text`. */
export function matchWords(text: string, words: readonly string[]): string[] {
  const hay = normalize(text);
  return words.filter((w) => normalize(w).trim() !== "" && hay.includes(normalize(w)));
}

/** Tags from `tags` whose keywords appear as whole words in `text`. */
export function matchTags(text: string, tags: readonly RuleTag[]): RuleTag[] {
  const hay = normalize(text);
  return tags.filter((tag) =>
    RULE_KEYWORDS[tag].some((kw) => hay.includes(normalize(kw))),
  );
}

function keywordsIn(text: string, tag: RuleTag): string[] {
  const hay = normalize(text);
  return RULE_KEYWORDS[tag].filter((kw) => hay.includes(normalize(kw)));
}

/** True when the user cleared `tag` for this item and it was not flagged again since. */
export function userCleared(item: Pick<FilterItem, "mayContain" | "contentsKnown" | "evidence">, tag: RuleTag): boolean {
  return item.contentsKnown && !item.mayContain.includes(tag) && (item.evidence?.clearedTags ?? []).includes(tag);
}

/**
 * Tags from `tags` that `text` names, leaving out the keywords of `item`'s own
 * name for tags the user cleared on that item.
 */
export function matchTagsExcept(text: string, tags: readonly RuleTag[], item?: Pick<FilterItem, "name" | "mayContain" | "contentsKnown" | "evidence">): RuleTag[] {
  return tags.filter((tag) => {
    const found = keywordsIn(text, tag);
    if (!item || !userCleared(item, tag)) return found.length > 0;
    const own = new Set(keywordsIn(item.name, tag));
    return found.some((kw) => !own.has(kw));
  });
}

const STATUS_REASON: Record<string, string> = {
  needs_check: "not checked yet",
  reserved: "saved for a planned meal",
  not_mine: "not yours",
  unclear: "not identified",
  rejected: "not in your fridge",
  used: "already used",
};

export function checkMeal(
  ingredients: FilterIngredient[],
  userTags: readonly RuleTag[],
  inventory: Map<string, FilterItem>,
  customWords: readonly string[] = [],
): FilterResult {
  const reasons: string[] = [];
  const hasRules = userTags.length > 0 || customWords.length > 0;

  for (const ing of ingredients) {
    const linked = ing.itemId ? inventory.get(ing.itemId) : undefined;
    for (const tag of matchTagsExcept(ing.name, userTags, linked)) {
      reasons.push(`${ing.name}: ${RULE_LABELS[tag].toLowerCase()}`);
    }
    for (const word of matchWords(ing.name, customWords)) {
      reasons.push(`${ing.name}: ${word.toLowerCase()}`);
    }

    if (!ing.itemId) continue;
    const item = inventory.get(ing.itemId);
    if (!item) {
      reasons.push(`${ing.name}: not in your fridge`);
      continue;
    }
    if (item.status !== "ready") {
      reasons.push(`${item.name}: ${STATUS_REASON[item.status] ?? "not available"}`);
      continue;
    }
    for (const tag of matchTagsExcept(item.name, userTags, item)) {
      reasons.push(`${item.name}: ${RULE_LABELS[tag].toLowerCase()}`);
    }
    for (const word of matchWords(item.name, customWords)) {
      reasons.push(`${item.name}: ${word.toLowerCase()}`);
    }
    for (const tag of item.mayContain.filter((t) => userTags.includes(t))) {
      reasons.push(`${item.name}: may contain ${RULE_LABELS[tag].toLowerCase()}`);
    }
    if (hasRules && !item.contentsKnown) {
      reasons.push(`${item.name}: ingredients unknown`);
    }
  }

  return { allowed: reasons.length === 0, reasons: [...new Set(reasons)] };
}
