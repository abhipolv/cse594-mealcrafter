// Shown at once while 08 or 09 loads (for example after "Plan a dinner" on 13),
// so a tap never looks like it did nothing.
import { MealsProgress } from "./finding-meals";

export default function Loading() {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-16 pb-8">
      <MealsProgress text="One moment..." detail={null} />
    </main>
  );
}
