"use client";
// Tap a photo crop to see the whole photo, with the item's box, full screen.
// Tap the photo to zoom in on the item; pinch zoom works as on any page.
// Used while checking items the recognizer was unsure about (G11, G13).
import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { Icon } from "./icons";

const ZOOM = 2.5;

export function ZoomPhoto({
  mediaId,
  width,
  height,
  box,
  name,
  children,
  className = "",
}: {
  mediaId: string;
  width: number;
  height: number;
  box?: { x: number; y: number; w: number; h: number };
  name: string;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  // The whole photo fits the screen below the top bar; the box is drawn in the same frame.
  const fit = `min(100vw, calc((100dvh - 64px) * ${width / height}))`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // When zoomed, start with the item in the middle of the screen.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !zoomed) return;
    const cx = box ? box.x + box.w / 2 : 0.5;
    const cy = box ? box.y + box.h / 2 : 0.5;
    el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2;
  }, [zoomed, box]);

  return (
    <>
      <button
        type="button"
        aria-label={`Enlarge the photo of ${name}`}
        onClick={() => {
          setZoomed(false);
          setOpen(true);
        }}
        className={`relative shrink-0 rounded-lg active:opacity-85 ${className}`}
      >
        {children}
        <span className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full bg-ink/80 text-paper" aria-hidden>
          <Icon name="plus" size={14} />
        </span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={`Photo of ${name}`} className="fixed inset-0 z-50 flex flex-col bg-ink text-paper">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full pr-4 pl-2 text-[15px] font-semibold active:bg-paper/10"
              autoFocus
            >
              <Icon name="chevron-left" size={22} />
              Back
            </button>
            <span className="text-[14px] text-paper/80">{zoomed ? "Tap to see all" : "Tap to zoom in"}</span>
          </div>
          <div ref={scroller} className="flex flex-1 overflow-auto">
            <button
              type="button"
              aria-label={zoomed ? "Zoom out" : "Zoom in on the item"}
              onClick={() => setZoomed((z) => !z)}
              className="relative m-auto shrink-0"
              style={{ width: zoomed ? `calc(${ZOOM} * ${fit})` : fit, aspectRatio: `${width} / ${height}` }}
            >
              <Image src={`/api/media/${mediaId}`} alt={`Photo where ${name} was seen`} fill unoptimized sizes="100vw" className="object-contain" />
              {box && (
                <span
                  aria-hidden
                  className="absolute rounded-[4px] border-2 border-dashed border-maize shadow-[0_0_0_1.5px_rgb(19_21_22/0.75)]"
                  style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}
                />
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
