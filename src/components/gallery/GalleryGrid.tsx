import React, { useState, useEffect, useCallback } from 'react';

export interface GalleryItem {
  id: string;
  title: string;
  caption?: string | null;
  category: string;
  imageUrl: string;
  thumbnail?: string | null;
  altText: string;
}

interface GalleryGridProps {
  initialImages: GalleryItem[];
}

const CATEGORIES = [
  { id: 'ALL', label: 'All Photos' },
  { id: 'HOSTEL', label: 'Hostel Facilities' },
  { id: 'TRANSPORT', label: 'Transportation' },
  { id: 'CAMPUS', label: 'Campus & Grounds' },
  { id: 'ACADEMICS', label: 'Academics & Labs' },
  { id: 'SPORTS', label: 'Sports & Games' },
  { id: 'ACTIVITIES', label: 'Events & Arts' },
];

export default function GalleryGrid({ initialImages }: GalleryGridProps) {
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const filteredImages = selectedCategory === 'ALL'
    ? initialImages
    : initialImages.filter(img => img.category.toUpperCase() === selectedCategory);

  const activeImage = activeIdx !== null ? filteredImages[activeIdx] : null;

  const handleNext = useCallback(() => {
    if (activeIdx === null) return;
    setActiveIdx((activeIdx + 1) % filteredImages.length);
  }, [activeIdx, filteredImages.length]);

  const handlePrev = useCallback(() => {
    if (activeIdx === null) return;
    setActiveIdx((activeIdx - 1 + filteredImages.length) % filteredImages.length);
  }, [activeIdx, filteredImages.length]);

  const handleClose = useCallback(() => {
    setActiveIdx(null);
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeIdx === null) return;
      if (e.key === 'Escape') handleClose();
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIdx, handleClose, handleNext, handlePrev]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (activeIdx !== null) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
  }, [activeIdx]);

  return (
    <div className="gallery-component">
      {/* Category Filter Tabs */}
      <div className="gallery-filters" role="tablist" aria-label="Photo Categories">
        {CATEGORIES.map(cat => (
          <button
            key={cat.id}
            role="tab"
            aria-selected={selectedCategory === cat.id}
            className={`filter-btn ${selectedCategory === cat.id ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filteredImages.length === 0 ? (
        <div className="gallery-empty">
          <p>No photos published in this category yet. Please check back soon!</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {filteredImages.map((img, idx) => (
            <div
              key={img.id}
              className="gallery-card"
              onClick={() => setActiveIdx(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setActiveIdx(idx)}
              aria-label={`View photo: ${img.title}`}
            >
              <div className="img-wrapper">
                <img
                  src={img.thumbnail || img.imageUrl}
                  alt={img.altText || img.title}
                  loading="lazy"
                  width="400"
                  height="266"
                />
                <div className="img-overlay">
                  <span className="overlay-icon">🔍</span>
                  <span className="overlay-badge">{img.category}</span>
                </div>
              </div>
              <div className="card-caption">
                <h4>{img.title}</h4>
                {img.caption && <p>{img.caption}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full-screen Lightbox Modal */}
      {activeImage && (
        <div className="lightbox-modal" role="dialog" aria-modal="true" aria-label={activeImage.title}>
          <div className="lightbox-backdrop" onClick={handleClose}></div>

          <div className="lightbox-content">
            <button className="lightbox-btn btn-close" onClick={handleClose} aria-label="Close modal">
              &times;
            </button>

            <button className="lightbox-btn btn-prev" onClick={handlePrev} aria-label="Previous photo">
              &#10094;
            </button>

            <div className="lightbox-image-box">
              <img
                src={activeImage.imageUrl}
                alt={activeImage.altText || activeImage.title}
                className="lightbox-img"
              />
              <div className="lightbox-info">
                <h3>{activeImage.title}</h3>
                {activeImage.caption && <p>{activeImage.caption}</p>}
                <span className="counter">
                  Photo {(activeIdx ?? 0) + 1} of {filteredImages.length}
                </span>
              </div>
            </div>

            <button className="lightbox-btn btn-next" onClick={handleNext} aria-label="Next photo">
              &#10095;
            </button>
          </div>
        </div>
      )}

      <style>{`
        .gallery-component {
          margin-top: 1rem;
        }
        .gallery-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          justify-content: center;
          margin-bottom: 2.5rem;
        }
        .filter-btn {
          padding: 0.55rem 1.2rem;
          border-radius: var(--radius-full);
          border: 1px solid var(--color-border);
          background: #FFFFFF;
          color: var(--color-text-secondary);
          font-family: var(--font-heading);
          font-size: 0.85rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .filter-btn:hover {
          border-color: var(--color-primary);
          color: var(--color-primary);
        }
        .filter-btn.active {
          background-color: var(--color-crimson);
          border-color: var(--color-crimson);
          color: #FFFFFF;
        }
        .gallery-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
          gap: 1.75rem;
        }
        .gallery-card {
          background: #FFFFFF;
          border-radius: var(--radius-lg);
          overflow: hidden;
          border: 1px solid var(--color-border-light);
          box-shadow: var(--shadow-sm);
          cursor: pointer;
          transition: transform 0.25s, box-shadow 0.25s;
        }
        .gallery-card:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow-lg);
        }
        .img-wrapper {
          position: relative;
          aspect-ratio: 3/2;
          overflow: hidden;
          background: #0F172A;
        }
        .img-wrapper img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.4s ease;
        }
        .gallery-card:hover .img-wrapper img {
          transform: scale(1.05);
        }
        .img-overlay {
          position: absolute;
          inset: 0;
          background: rgba(22, 33, 62, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.25s;
        }
        .gallery-card:hover .img-overlay {
          opacity: 1;
        }
        .overlay-icon {
          font-size: 2rem;
          filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5));
        }
        .overlay-badge {
          position: absolute;
          top: 12px;
          right: 12px;
          background: var(--color-crimson);
          color: #FFFFFF;
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 0.7rem;
          font-weight: 700;
          text-transform: uppercase;
        }
        .card-caption {
          padding: 1.1rem;
        }
        .card-caption h4 {
          font-size: 1rem;
          color: var(--color-primary);
          margin-bottom: 0.35rem;
        }
        .card-caption p {
          font-size: 0.82rem;
          color: var(--color-text-secondary);
          line-height: 1.45;
          margin: 0;
        }
        .gallery-empty {
          text-align: center;
          padding: 4rem 1rem;
          color: var(--color-text-muted);
        }

        /* Lightbox */
        .lightbox-modal {
          position: fixed;
          inset: 0;
          z-index: 3000;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .lightbox-backdrop {
          position: absolute;
          inset: 0;
          background: rgba(10, 15, 30, 0.92);
          backdrop-filter: blur(8px);
        }
        .lightbox-content {
          position: relative;
          z-index: 3001;
          max-width: 90vw;
          max-height: 90vh;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .lightbox-image-box {
          background: #000;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: var(--shadow-xl);
          max-width: 1000px;
          display: flex;
          flex-direction: column;
        }
        .lightbox-img {
          max-height: 70vh;
          width: auto;
          object-fit: contain;
          margin: 0 auto;
        }
        .lightbox-info {
          padding: 1.25rem 1.5rem;
          background: #16213E;
          color: #FFFFFF;
          position: relative;
        }
        .lightbox-info h3 {
          font-size: 1.2rem;
          color: #FFFFFF;
          margin-bottom: 0.25rem;
        }
        .lightbox-info p {
          font-size: 0.85rem;
          color: rgba(255, 255, 255, 0.75);
          margin-bottom: 0;
        }
        .counter {
          position: absolute;
          top: 1.25rem;
          right: 1.5rem;
          font-size: 0.75rem;
          color: var(--color-saffron);
          font-weight: 600;
        }
        .lightbox-btn {
          position: absolute;
          background: rgba(255, 255, 255, 0.15);
          color: #FFFFFF;
          border: none;
          width: 48px;
          height: 48px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.5rem;
          cursor: pointer;
          transition: background 0.2s;
        }
        .lightbox-btn:hover {
          background: var(--color-crimson);
        }
        .btn-close {
          top: -24px;
          right: -24px;
          font-size: 2rem;
          width: 40px;
          height: 40px;
        }
        .btn-prev {
          left: -60px;
        }
        .btn-next {
          right: -60px;
        }
        @media (max-width: 900px) {
          .btn-prev { left: 10px; }
          .btn-next { right: 10px; }
          .btn-close { top: 10px; right: 10px; }
        }
      `}</style>
    </div>
  );
}
