"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useEffect, useState } from "react";

export function TeamPhotoCarousel({ photos, teamNumber }: { photos: string[]; teamNumber: number | string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [expanded]);

  if (!photos.length)
    return (
      <div className="st-photo-empty">
        <strong>No pit photos yet</strong>
        <Link className="link" href="/scout/pit">
          Add one in pit scouting →
        </Link>
      </div>
    );

  const photoCount = photos.length;
  const displayedIndex = Math.min(activeIndex, photoCount - 1);
  const previous = () => setActiveIndex((index) => (index - 1 + photoCount) % photoCount);
  const next = () => setActiveIndex((index) => (index + 1) % photoCount);

  return (
    <figure className="st-photo">
      {/* Signed Supabase URLs cannot use the static Next image optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photos[displayedIndex]}
        alt={`${teamNumber} robot pit photo ${displayedIndex + 1} of ${photoCount}`}
      />
      <figcaption className="st-photo-bar">
        {photoCount > 1 && (
          <button type="button" onClick={previous} aria-label="Show previous robot photo">
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
        )}
        <span>
          {displayedIndex + 1} of {photoCount}
        </span>
        {photoCount > 1 && (
          <button type="button" onClick={next} aria-label="Show next robot photo">
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="st-photo-expand"
          onClick={() => setExpanded(true)}
          aria-label="Expand photo"
        >
          <Expand size={16} aria-hidden="true" />
        </button>
      </figcaption>
      {expanded && (
        <div
          className="st-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded robot photo for team ${teamNumber}`}
        >
          {/* Signed Supabase URLs cannot use the static Next image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photos[displayedIndex]}
            alt={`${teamNumber} robot pit photo ${displayedIndex + 1} of ${photoCount}`}
          />
          <div className="st-lightbox-bar">
            {photoCount > 1 && (
              <button type="button" onClick={previous} aria-label="Previous photo">
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
            )}
            <span aria-live="polite">
              Photo {displayedIndex + 1} of {photoCount}
            </span>
            {photoCount > 1 && (
              <button type="button" onClick={next} aria-label="Next photo">
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={() => setExpanded(false)} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </figure>
  );
}
