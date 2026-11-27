import rawPhotos from './eventGallery.json';

export interface EventPhoto {
  id: string;
  eventSlug: EventSlug;
  eventLabel: string;
  title: string;
  caption: string;
  imageUrl: string;
  thumbnail: string;
  altText: string;
  displayOrder: number;
  isFeatured: boolean;
  isPublished: boolean;
}

export type EventSlug =
  | 'independence-day'
  | 'mata-pita-pujan-divas'
  | 'saraswati-puja'
  | 'yoga-day';

export interface GalleryEventSection {
  slug: EventSlug;
  title: string;
  description: string;
  periodLabel: string;
  photos: EventPhoto[];
}

interface EventDefinition {
  slug: EventSlug;
  title: string;
  description: string;
  periodLabel: string;
}

const EVENT_DEFINITIONS: readonly EventDefinition[] = [
  {
    slug: 'independence-day',
    title: 'Independence Day Celebration',
    description:
      'Students and teachers gather in the school courtyard beneath festive tricolor bunting for morning assemblies, flag hoisting, and patriotic tributes. From young learners dressed as national heroes to shared floral displays of the Indian map, the celebration nurtures civic pride and respect for India’s heritage.',
    periodLabel: '2025–2026',
  },
  {
    slug: 'mata-pita-pujan-divas',
    title: 'Mata Pita Pujan Divas',
    description:
      'A cherished school celebration honoring parents, elders, and community bonds through cultural dances, stage presentations, and traditional reverence ceremonies. Students express heartfelt gratitude to their mothers and fathers while families and guests join together in values-based education.',
    periodLabel: '2025–2026',
  },
  {
    slug: 'saraswati-puja',
    title: 'Saraswati Puja',
    description:
      'Observed with devotion at the school campus, students and faculty offer pushpanjali prayers, perform traditional havan rituals, and gather before Maa Saraswati to seek blessings for wisdom and learning. The celebration unites children across all grades in shared prayer and cultural tradition.',
    periodLabel: '23 January 2026',
  },
  {
    slug: 'yoga-day',
    title: 'Yoga Day',
    description:
      'Morning yoga, pranayama, and guided meditation sessions practiced outdoors across the open green grounds in Sindri. Students and instructors come together for balanced posture drills and mindful breathing exercises that support healthy, disciplined daily habits.',
    periodLabel: '2026',
  },
] as const;

const allPhotos: EventPhoto[] = (rawPhotos as EventPhoto[]).filter((p) => p.isPublished);

export const EVENT_GALLERY_SECTIONS: GalleryEventSection[] = EVENT_DEFINITIONS.map((def) => ({
  ...def,
  photos: allPhotos
    .filter((photo) => photo.eventSlug === def.slug)
    .sort((a, b) => a.displayOrder - b.displayOrder),
}));

/**
 * Curated highlights from the real event folders & single school building
 * for the homepage Photo Gallery preview section.
 */
export interface HomeGalleryPreviewItem {
  label: string;
  imageUrl: string;
  altText: string;
  href: string;
}

export const HOME_GALLERY_PREVIEWS: HomeGalleryPreviewItem[] = [
  {
    label: 'Independence Day',
    imageUrl: '/images/gallery/events/independence-day/thumbs/20260815_093930.webp',
    altText: 'Independence Day celebration and flag hoisting gathering at S.B. Public School',
    href: '/gallery#event-independence-day',
  },
  {
    label: 'Mata Pita Pujan Divas',
    imageUrl: '/images/gallery/events/mata-pita-pujan-divas/thumbs/20251019_130606.webp',
    altText: 'Students performing cultural program during Mata Pita Pujan Divas at S.B. Public School',
    href: '/gallery#event-mata-pita-pujan-divas',
  },
  {
    label: 'Saraswati Puja',
    imageUrl: '/images/gallery/events/saraswati-puja/thumbs/20260123_113529.webp',
    altText: 'Students gathered in front of Maa Saraswati idol during Saraswati Puja celebration',
    href: '/gallery#event-saraswati-puja',
  },
  {
    label: 'Yoga Day',
    imageUrl: '/images/gallery/events/yoga-day/thumbs/20260621_064506.webp',
    altText: 'International Yoga Day outdoor breathing and posture session at S.B. Public School',
    href: '/gallery#event-yoga-day',
  },
  {
    label: 'Cultural Folk Dance',
    imageUrl: '/images/gallery/events/mata-pita-pujan-divas/thumbs/20251019_142845.webp',
    altText: 'Students performing traditional Jharkhand cultural dance on campus stage',
    href: '/gallery#event-mata-pita-pujan-divas',
  },
  {
    label: 'Morning Assembly',
    imageUrl: '/images/gallery/events/independence-day/thumbs/20260721_074921.webp',
    altText: 'Students lined up during morning assembly in front of S.B. Public School building',
    href: '/gallery#event-independence-day',
  },
];
