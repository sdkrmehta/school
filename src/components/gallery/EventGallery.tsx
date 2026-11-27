import { useEffect, useMemo, useState } from 'react';
import type { EventSlug, GalleryEventSection } from '../../data/eventGallery';
import EventSection from './EventSection';
import PhotoLightbox from './PhotoLightbox';
import './EventGallery.css';

interface EventGalleryProps {
  sections: GalleryEventSection[];
}

type FilterSlug = 'ALL' | EventSlug;

export default function EventGallery({ sections }: EventGalleryProps) {
  const [selectedSlug, setSelectedSlug] = useState<FilterSlug>('ALL');
  const [lightboxState, setLightboxState] = useState<{
    section: GalleryEventSection | null;
    photoIndex: number;
  }>({ section: null, photoIndex: 0 });

  const totalPhotoCount = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.photos.length, 0),
    [sections]
  );

  // Sync deep-link anchor hashes (#event-<slug>) cleanly when navigated from homepage previews
  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#event-')) {
      const slug = hash.replace('#event-', '') as EventSlug;
      const targetExists = sections.some((s) => s.slug === slug);
      if (targetExists) {
        const element = document.getElementById(`event-${slug}`);
        if (element) {
          requestAnimationFrame(() => {
            element.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }
      }
    }
  }, [sections]);

  const visibleSections = useMemo(() => {
    if (selectedSlug === 'ALL') return sections;
    return sections.filter((section) => section.slug === selectedSlug);
  }, [sections, selectedSlug]);

  const openPhoto = (section: GalleryEventSection, photoIndex: number) => {
    setLightboxState({ section, photoIndex });
  };

  const closeLightbox = () => {
    setLightboxState({ section: null, photoIndex: 0 });
  };

  return (
    <div className="event-gallery-root">
      {/* Event Filter & Navigation Bar */}
      <nav className="event-filter-bar" aria-label="Filter gallery by school event">
        <button
          type="button"
          className={`event-filter-pill ${selectedSlug === 'ALL' ? 'is-active' : ''}`}
          onClick={() => setSelectedSlug('ALL')}
          aria-pressed={selectedSlug === 'ALL'}
        >
          <span>All Events</span>
          <span className="pill-count">{totalPhotoCount}</span>
        </button>

        {sections.map((section) => {
          const isActive = selectedSlug === section.slug;
          return (
            <button
              key={section.slug}
              type="button"
              className={`event-filter-pill ${isActive ? 'is-active' : ''}`}
              onClick={() => setSelectedSlug(section.slug)}
              aria-pressed={isActive}
            >
              <span>{section.title}</span>
              <span className="pill-count">{section.photos.length}</span>
            </button>
          );
        })}
      </nav>

      {/* Event Sections */}
      {visibleSections.length === 0 ? (
        <div className="event-empty-state">
          <p>No event photographs are available for this selection yet.</p>
        </div>
      ) : (
        <div className="event-sections-stack">
          {visibleSections.map((section) => {
            const canonicalIndex = sections.findIndex((s) => s.slug === section.slug) + 1;
            return (
              <EventSection
                key={section.slug}
                section={section}
                eventNumber={canonicalIndex}
                onPhotoClick={openPhoto}
              />
            );
          })}
        </div>
      )}

      {/* Event Scoped Lightbox */}
      <PhotoLightbox
        isOpen={Boolean(lightboxState.section)}
        photos={lightboxState.section?.photos ?? []}
        activeIndex={lightboxState.photoIndex}
        eventTitle={lightboxState.section?.title ?? ''}
        eventPeriod={lightboxState.section?.periodLabel}
        onClose={closeLightbox}
        onSelectIndex={(index) =>
          setLightboxState((prev) => ({ ...prev, photoIndex: index }))
        }
      />
    </div>
  );
}
