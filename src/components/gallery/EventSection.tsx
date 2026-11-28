import { useState } from 'react';
import type { EventPhoto, GalleryEventSection } from '../../data/eventGallery';

interface EventSectionProps {
  section: GalleryEventSection;
  eventNumber: number;
  onPhotoClick: (section: GalleryEventSection, photoIndex: number) => void;
}

const FALLBACK_IMAGE = '/images/school/school-building.webp';

export default function EventSection({ section, eventNumber, onPhotoClick }: EventSectionProps) {
  const [fallbackIds, setFallbackIds] = useState<Record<string, boolean>>({});

  const resolvePhotoSrc = (photo: EventPhoto) => {
    if (fallbackIds[photo.id]) {
      return FALLBACK_IMAGE;
    }
    return photo.thumbnail || photo.imageUrl || FALLBACK_IMAGE;
  };

  const handleImageError = (photoId: string) => {
    setFallbackIds((prev) => (prev[photoId] ? prev : { ...prev, [photoId]: true }));
  };

  return (
    <section
      id={`event-${section.slug}`}
      className="event-gallery-section"
      aria-labelledby={`event-heading-${section.slug}`}
    >
      <div className="event-section-header">
        <div className="event-section-title-group">
          <div className="event-section-badges">
            <span className="event-number-badge">
              Event {String(eventNumber).padStart(2, '0')}
            </span>
            {section.periodLabel && (
              <span className="event-period-badge">{section.periodLabel}</span>
            )}
            <span className="event-count-badge">
              {section.photos.length} {section.photos.length === 1 ? 'Photograph' : 'Photographs'}
            </span>
          </div>

          <h2 id={`event-heading-${section.slug}`} className="event-section-heading">
            {section.title}
          </h2>
          <p className="event-section-description">{section.description}</p>
        </div>
      </div>

      <div className="event-photo-grid" role="list">
        {section.photos.map((photo, index) => (
          <div key={photo.id} className="event-photo-tile" role="listitem">
            <button
              type="button"
              className="event-photo-button"
              onClick={() => onPhotoClick(section, index)}
              aria-label={`View ${photo.title} in lightbox`}
            >
              <img
                src={resolvePhotoSrc(photo)}
                alt={photo.altText || `${section.title} — ${photo.title}`}
                width="600"
                height="400"
                loading="lazy"
                decoding="async"
                className="event-photo-img"
                onError={() => handleImageError(photo.id)}
              />
              <span className="event-photo-hover-overlay" aria-hidden="true">
                <span className="event-photo-zoom-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M15 3h6v6" />
                    <path d="M9 21H3v-6" />
                    <path d="M21 3l-7 7" />
                    <path d="M3 21l7-7" />
                  </svg>
                </span>
              </span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
