// G10 Scan results. Figma 96:1291. Track B. Update 4: the Finish button stays
// in view (sticky) instead of below the list; every scanned item can be
// opened to correct it, and the ones to check can be skipped. After team
// testing, only the items to check are listed open; the rest fold away.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { getItems } from "@/lib/data/items";
import { getProfile } from "@/lib/data/profile";
import { itemTitle, STATE_LABEL } from "@/lib/items";
import { formatMoment, today as todayIso } from "@/lib/time";
import { ScreenView } from "@/components/screen-view";
import { PageHeader } from "@/components/page-header";
import { ItemRow } from "@/components/item-row";
import { TrackLink } from "@/components/track-link";
import { Icon } from "@/components/icons";
import { FrameViewer, type FrameData } from "./frame-viewer";

/** A list that starts folded, so the screen shows the items to check first. */
function Fold({ label, open = false, children }: { label: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="group" open={open}>
      <summary className="section-label flex min-h-[44px] cursor-pointer list-none items-center gap-2">
        <Icon name="chevron-right" size={16} className="transition-transform group-open:rotate-90" />
        {label}
      </summary>
      <ul className="mt-1 flex flex-col gap-2">{children}</ul>
    </details>
  );
}

const SOURCE = { video: "your video", photo: "your photo", receipt: "your receipt", typed: "your list" } as const;

export default async function ResultsPage({ searchParams }: PageProps<"/add/results">) {
  const user = await requireUser();
  const scanId = (await searchParams).scan;
  if (typeof scanId !== "string" || !/^[0-9a-f-]{36}$/.test(scanId)) {
    const [latest] = await db
      .select({ id: schema.scans.id })
      .from(schema.scans)
      .where(and(eq(schema.scans.userId, user.id), eq(schema.scans.status, "done")))
      .orderBy(desc(schema.scans.createdAt))
      .limit(1);
    redirect(latest ? `/add/results?scan=${latest.id}` : "/add");
  }
  const [scan] = await db
    .select()
    .from(schema.scans)
    .where(and(eq(schema.scans.id, scanId), eq(schema.scans.userId, user.id)));
  if (!scan) notFound();

  const [all, media, profile] = await Promise.all([
    getItems(user.id),
    db
      .select({ id: schema.media.id, w: schema.media.width, h: schema.media.height })
      .from(schema.media)
      .where(and(eq(schema.media.scanId, scan.id), eq(schema.media.userId, user.id)))
      .orderBy(asc(schema.media.storagePath)),
    getProfile(user.id),
  ]);
  const items = all.filter((i) => i.scanId === scan.id && i.status !== "rejected" && i.status !== "used");
  const fresh = items.filter((i) => i.addedAt >= scan.createdAt);
  const updated = items.length - fresh.length;
  const toCheck = items.filter((i) => i.status === "needs_check");
  const added = items.filter((i) => i.status === "ready" || i.status === "reserved");
  const unclear = items.filter((i) => i.status === "unclear");
  const notMine = items.filter((i) => i.status === "not_mine");
  const found = items.length - unclear.length;
  const today = todayIso();
  // The first scan after setup finishes on Home, later ones on the fridge list.
  const [{ scans }] = await db
    .select({ scans: count() })
    .from(schema.scans)
    .where(and(eq(schema.scans.userId, user.id), eq(schema.scans.status, "done")));
  const firstRun = !!profile?.setupCompletedAt && scans <= 1;

  const frames: FrameData[] = media.map((m) => ({
    id: m.id,
    w: m.w ?? 4,
    h: m.h ?? 3,
    boxes: items
      .filter((i) => i.evidence.mediaId === m.id && i.evidence.box && i.status !== "unclear")
      .map((i) => ({ label: itemTitle(i), check: i.status === "needs_check", box: i.evidence.box! })),
  }));

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-2">
      <ScreenView code="G10" />
      <PageHeader
        back="/add"
        title={found === 1 ? "Found 1 item" : `Found ${found} items`}
        subtitle={`From ${SOURCE[scan.source]}, ${formatMoment(scan.createdAt)}.`}
      />

      {frames.length > 0 && <FrameViewer frames={frames} />}
      <section className={`card grid ${unclear.length > 0 ? "grid-cols-3" : "grid-cols-2"} gap-2 !py-3 text-center`} aria-label="Summary">
        <p className="flex flex-col">
          <span className="text-[22px] font-bold tabular-nums">{added.length}</span>
          <span className="text-[13px] text-ink-2">ready to cook</span>
        </p>
        <p className="flex flex-col">
          <span className="text-[22px] font-bold tabular-nums">{toCheck.length}</span>
          <span className="text-[13px] text-ink-2">to check first</span>
        </p>
        {unclear.length > 0 && (
          <p className="flex flex-col">
            <span className="text-[22px] font-bold text-ink-2 tabular-nums">{unclear.length}</span>
            <span className="text-[13px] text-ink-2">not added</span>
          </p>
        )}
        {updated > 0 && (
          <p className={`${unclear.length > 0 ? "col-span-3" : "col-span-2"} border-t border-line pt-2 text-[13px] text-ink-2`}>
            {updated} {updated === 1 ? "was" : "were"} already on your list and got the new photo.
          </p>
        )}
      </section>

      {toCheck.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="check">
          <h2 id="check" className="section-label">
            Needs your check
          </h2>
          <ul className="flex flex-col gap-2">
            {toCheck.map((i) => (
              <ItemRow key={i.id} item={i} today={today} detail={i.checkReason ?? STATE_LABEL[i.state]} right={<span className="chip-maize">Check</span>} />
            ))}
          </ul>
        </section>
      )}
      {added.length > 0 && (
        <Fold label={`Added: ${added.length} ${added.length === 1 ? "item" : "items"}`} open={toCheck.length === 0 && added.length <= 4}>
          {added.map((i) => (
            <ItemRow key={i.id} item={i} today={today} />
          ))}
        </Fold>
      )}
      {unclear.length > 0 && (
        <Fold label={`Couldn't see clearly: ${unclear.length}`}>
          {unclear.map((i) => (
            <ItemRow key={i.id} item={i} today={today} muted detail={i.evidence.where ?? "Not added to meals"} right={<span />} />
          ))}
        </Fold>
      )}
      {notMine.length > 0 && (
        <p className="text-[14px] text-ink-2">
          {notMine.length} {notMine.length === 1 ? "item was" : "items were"} marked &quot;not mine&quot; before, so I left {notMine.length === 1 ? "it" : "them"} out.
        </p>
      )}
      {items.length === 0 && (
        <p className="note">I didn&apos;t find any food. Try again with more light, closer to the shelves, or type your food in.</p>
      )}

      <div className="action-bar mt-auto flex flex-col gap-2">
        {toCheck.length > 0 ? (
          <>
            <TrackLink href="/check?from=/add/results" screen="G10" target="check" className="btn-primary w-full">
              Check {toCheck.length} {toCheck.length === 1 ? "item" : "items"} now
            </TrackLink>
            <TrackLink href={firstRun ? "/" : "/fridge"} screen="G10" target="finish_later" className="btn w-full">
              Finish, check later
            </TrackLink>
          </>
        ) : (
          <TrackLink href={firstRun ? "/" : "/fridge"} screen="G10" target="finish" className="btn-primary w-full">
            {items.length === 0 ? "Back" : "Finish"}
          </TrackLink>
        )}
        {items.length === 0 && (
          <Link href="/add" className="btn w-full">
            Try another way
          </Link>
        )}
      </div>
    </main>
  );
}
