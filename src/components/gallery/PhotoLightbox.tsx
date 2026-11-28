import { useEffect, useRef, useState } from 'react';
import type { EventPhoto } from '../../data/eventGallery';

interface PhotoLightboxProps {
  isOpen: boolean;
  photos: EventPhoto[];
  activeIndex: number;
  eventTitle: string;
  eventPeriod?: string;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
}

const FALLBACK_IMAGE = '/images/school/school-building.webp';

export default function PhotoLightbox({
  isOpen,
  photos,
  activeIndex,
  eventTitle,
  eventPeriod,
  onClose,
  onSelectIndex,
}: PhotoLightboxProps) {
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const shellRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen || photos.length === 0) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowRight') {
        onSelectIndex((activeIndex + 1) % photos.length);
        return;
      }
      if (event.key === 'ArrowLeft') {
        onSelectIndex((activeIndex - 1 + photos.length) % photos.length);
        return;
      }
      if (event.key === 'Tab' && shellRef.current) {
        const focusables = shellRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, activeIndex, photos.length, onClose, onSelectIndex]);

  if (!isOpen || photos.length === 0) return null;

  const safeIndex = Math.max(0, Math.min(activeIndex, photos.length - 1));
  const currentPhoto = photos[safeIndex];
  const displaySrc = failedSrcs[currentPhoto.id]
    ? currentPhoto.thumbnail && !failedSrcs[`${currentPhoto.id}-thumb`]
      ? currentPhoto.thumbnail
      : FALLBACK_IMAGE
    : currentPhoto.imageUrl || currentPhoto.thumbnail;

  const handleImageError = () => {
    if (!failedSrcs[currentPhoto.id]) {
      setFailedSrcs((prev) => ({ ...prev, [currentPhoto.id]: true }));
    } else if (!failedSrcs[`${currentPhoto.id}-thumb`]) {
      setFailedSrcs((prev) => ({ ...prev, [`${currentPhoto.id}-thumb`]: true }));
    }
  };

  const showPrev = () => onSelectIndex((safeIndex - 1 + photos.length) % photos.length);
  const showNext = () => onSelectIndex((safeIndex + 1) % photos.length);

  return (
    <div
      className="gallery-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${eventTitle} photograph ${safeIndex + 1} of ${photos.length}`}
      onClick={onClose}
    >
      <div
        ref={shellRef}
        className="gallery-lightbox-shell"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          touchStartX.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || photos.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const delta = endX - touchStartX.current;
          touchStartX.current = null;
          if (delta > 45) showPrev();
          else if (delta < -45) showNext();
        }}
      >
        <div className="gallery-lightbox-topbar">
          <div className="gallery-lightbox-meta">
            <span className="gallery-lightbox-event">{eventTitle}</span>
            {eventPeriod && <span className="gallery-lightbox-period">{eventPeriod}</span>}
          </div>

          <div className="gallery-lightbox-actions">
            <span className="gallery-lightbox-counter">
              {safeIndex + 1} / {photos.length}
            </span>
            <button
              ref={closeBtnRef}
              type="button"
              className="gallery-lightbox-close"
              onClick={onClose}
              aria-label="Close photograph viewer"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="gallery-lightbox-stage">
          {photos.length > 1 && (
            <button
              type="button"
              className="gallery-lightbox-nav gallery-lightbox-prev"
              onClick={showPrev}
              aria-label="Previous photograph"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}

          <img
            src={displaySrc}
            alt={currentPhoto.altText || currentPhoto.title}
            width="1200"
            height="800"
            className="gallery-lightbox-image"
            onError={handleImageError}
          />

          {photos.length > 1 && (
            <button
              type="button"
              className="gallery-lightbox-nav gallery-lightbox-next"
              onClick={showNext}
              aria-label="Next photograph"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          )}
        </div>

        <div className="gallery-lightbox-footer">
          <p className="gallery-lightbox-title">{currentPhoto.title}</p>
        </div>
      </div>
    </div>
  );
}
