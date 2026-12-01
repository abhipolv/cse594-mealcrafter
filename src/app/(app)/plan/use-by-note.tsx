import { relativeDay } from "@/lib/time";
import { Icon } from "@/components/icons";

/** Under a day picker: which food would be past its use-by date on the marked days. Planning there is still allowed. */
export function UseByNote({ late, today }: { late: { name: string; useBy: string }[]; today: string }) {
  return (
    <p className="mt-3 flex items-start gap-2 text-[14px] text-ink-2">
      <Icon name="alert" size={18} className="mt-px shrink-0 text-ink" />
      <span>
        Days marked with the warning sign come after a use-by date:{" "}
        {late.map((f) => `${f.name.toLowerCase()} (use by ${relativeDay(f.useBy, today)})`).join(", ")}. You can still pick them.
      </span>
    </p>
  );
}
