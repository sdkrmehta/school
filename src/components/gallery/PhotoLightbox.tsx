import { useEffect, useState } from 'react';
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

const FALLBACK_IMAGE = '/images/school/school-campus-overview.webp';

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

  useEffect(() => {
    if (!isOpen || photos.length === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight') {
        onSelectIndex((activeIndex + 1) % photos.length);
      } else if (event.key === 'ArrowLeft') {
        onSelectIndex((activeIndex - 1 + photos.length) % photos.length);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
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
      <div className="gallery-lightbox-shell" onClick={(e) => e.stopPropagation()}>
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
              type="button"
              className="gallery-lightbox-close"
              onClick={onClose}
              aria-label="Close photograph viewer"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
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
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}

          <img
            src={displaySrc}
            alt={currentPhoto.altText || currentPhoto.title}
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
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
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
