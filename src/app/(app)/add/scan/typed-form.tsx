"use client";
// G09 "Type it in": one row per food, each with its own place (fridge,
// freezer or pantry) picked inside the same box. Enter adds a row; pasting a
// list fills one row per line.
import { useActionState, useRef, useState, type KeyboardEvent } from "react";
import { addTyped, type TypedState } from "./actions";
import { Icon } from "@/components/icons";

const PLACES = [
  ["raw", "Fridge"],
  ["frozen", "Freezer"],
  ["pantry", "Pantry"],
] as const;
type Place = (typeof PLACES)[number][0];
type Row = { key: number; text: string; place: Place };

const MAX_ROWS = 40;
const EXAMPLES = ["eggs x12", "frozen peas", "2 cups rice"];

export function TypedForm() {
  const [state, action, pending] = useActionState<TypedState, FormData>(addTyped, {});
  const nextKey = useRef(1);
  const inputs = useRef(new Map<number, HTMLInputElement>());
  const [rows, setRows] = useState<Row[]>([{ key: 0, text: "", place: "raw" }]);
  const filled = rows.some((r) => r.text.trim());

  function focusLater(key: number) {
    requestAnimationFrame(() => inputs.current.get(key)?.focus());
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  /** Inserts rows after `afterKey`, each with the place of that row unless given. */
  function insertAfter(afterKey: number, texts: string[], place?: Place) {
    const i = rows.findIndex((r) => r.key === afterKey);
    const made = texts.map((text) => ({ key: nextKey.current++, text, place: place ?? rows[i]?.place ?? "raw" }));
    setRows((all) => {
      const at = all.findIndex((r) => r.key === afterKey);
      return [...all.slice(0, at + 1), ...made, ...all.slice(at + 1)].slice(0, MAX_ROWS);
    });
    if (made.length) focusLater(made[made.length - 1].key);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>, row: Row, index: number) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (row.text.trim()) insertAfter(row.key, [""]);
    } else if (e.key === "Backspace" && row.text === "" && rows.length > 1) {
      e.preventDefault();
      const prev = rows[index - 1] ?? rows[index + 1];
      setRows((all) => all.filter((r) => r.key !== row.key));
      if (prev) focusLater(prev.key);
    }
  }

  return (
    <form action={action} className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold">One food per row</span>
        <span className="text-[14px] text-ink-2">Add an amount if you like: &quot;eggs x12&quot;, &quot;2 cups rice&quot;. Pick where each one is kept.</span>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li
            key={row.key}
            className="field flex items-center gap-2 !pr-1 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ink"
          >
            <input
              ref={(el) => {
                if (el) inputs.current.set(row.key, el);
                else inputs.current.delete(row.key);
              }}
              name="text"
              value={row.text}
              aria-label={`Food ${index + 1}`}
              placeholder={index < EXAMPLES.length ? EXAMPLES[index] : "Another food"}
              maxLength={100}
              autoCapitalize="sentences"
              autoComplete="off"
              enterKeyHint="next"
              className="min-h-[48px] min-w-0 flex-1 bg-transparent text-[16px]"
              // The whole row shows the focus ring (focus-within), so the input does not draw its own.
              style={{ outline: "none" }}
              onChange={(e) => update(row.key, { text: e.target.value })}
              onKeyDown={(e) => onKeyDown(e, row, index)}
              onPaste={(e) => {
                const lines = e.clipboardData.getData("text").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                if (lines.length < 2) return;
                e.preventDefault();
                update(row.key, { text: row.text ? `${row.text} ${lines[0]}` : lines[0] });
                insertAfter(row.key, lines.slice(1));
              }}
            />
            <label className="relative flex shrink-0 items-center">
              <span className="sr-only">Where is food {index + 1} kept?</span>
              <select
                name="place"
                value={row.place}
                onChange={(e) => update(row.key, { place: e.target.value as Place })}
                className="min-h-[44px] appearance-none rounded-lg bg-fill py-0 pr-7 pl-3 text-[14px] font-semibold"
              >
                {PLACES.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
              <Icon name="chevron-right" size={14} className="pointer-events-none absolute right-2 rotate-90" />
            </label>
          </li>
        ))}
      </ul>
      {rows.length < MAX_ROWS && (
        <button
          type="button"
          className="btn btn-sm self-start"
          onClick={() => insertAfter(rows[rows.length - 1].key, [""], rows[rows.length - 1].place)}
        >
          <Icon name="plus" size={16} />
          Add another
        </button>
      )}
      {state.error && (
        <p role="alert" className="text-[15px] font-semibold">
          {state.error}
        </p>
      )}
      <div className="action-bar mt-auto">
        <button type="submit" disabled={pending || !filled} className="btn-primary w-full">
          {pending ? "Adding..." : "Add to my fridge"}
        </button>
      </div>
    </form>
  );
}
