"use client";
// Loading state for meal suggestions (08 Show meals, 09 Use it anyway and
// Try with more time, 13 Plan a dinner). A live suggester call takes several
// seconds, so the screen says what is happening instead of looking stuck.
import { useFormStatus } from "react-dom";

export function Spinner({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

export function MealsProgress({
  text = "Finding meals that fit your profile...",
  detail = "Every idea is checked against your food rules. This can take up to 20 seconds.",
}: {
  text?: string;
  detail?: string | null;
}) {
  return (
    <div role="status" className="note flex flex-col gap-2.5 !py-3.5">
      <p className="flex items-center gap-2 text-[15px] font-semibold">
        <Spinner />
        {text}
      </p>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div className="h-full w-full animate-pulse rounded-full bg-maize" />
      </div>
      {detail && <p className="text-[13px] text-ink-2">{detail}</p>}
    </div>
  );
}

/** Put inside a form: shows the progress panel while that form is being sent. */
export function FindingMeals() {
  const { pending } = useFormStatus();
  return pending ? <MealsProgress /> : null;
}
