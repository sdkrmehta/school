import { useState } from 'react';
import {
  TOPPER_PLACEHOLDER_LABELS,
  isPopulatedTopper,
  type TopperEntry,
} from '../../data/classToppers';

interface TopperCardProps {
  entry: TopperEntry;
  fallbackYearLabel?: string;
}

export default function TopperCard({ entry, fallbackYearLabel }: TopperCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const populated = isPopulatedTopper(entry);

  const displayName = entry.studentName.trim() || TOPPER_PLACEHOLDER_LABELS.studentName;
  const displayPercentage =
    entry.percentageOrMarks.trim() || TOPPER_PLACEHOLDER_LABELS.percentageOrMarks;
  const displayYear =
    entry.academicYear.trim() ||
    fallbackYearLabel ||
    TOPPER_PLACEHOLDER_LABELS.academicYear;

  const fallbackSvgDataUrl =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#F1EFEA"/><text x="400" y="300" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#16213E">${TOPPER_PLACEHOLDER_LABELS.photoLabel}</text></svg>`
    );

  return (
    <article
      className={`topper-card pos-${entry.position}`}
      data-topper-id={entry.id}
      data-slot-number={entry.slotNumber}
    >
      <div className="topper-photo-wrap">
        <img
          src={imgFailed ? fallbackSvgDataUrl : entry.photo}
          alt={entry.photoAlt}
          width="400"
          height="400"
          loading="lazy"
          decoding="async"
          className="topper-photo"
          onError={() => setImgFailed(true)}
        />
        <span className={`position-badge pos-${entry.position}`}>
          {entry.positionLabel}
        </span>
        <span className="slot-id-badge">Slot {String(entry.slotNumber).padStart(2, '0')}</span>
      </div>

      <div className="topper-card-body">
        <div className="topper-class-row">
          <span className="topper-class-pill">{entry.className}</span>
          {!populated && <span className="topper-template-pill">Template Slot</span>}
        </div>

        <h3 className={`topper-student-name ${!entry.studentName.trim() ? 'is-placeholder' : ''}`}>
          {displayName}
        </h3>

        <dl className="topper-details">
          <div className="topper-detail-row">
            <dt>Score / %</dt>
            <dd className={!entry.percentageOrMarks.trim() ? 'is-placeholder' : 'topper-score-val'}>
              {displayPercentage}
            </dd>
          </div>
          <div className="topper-detail-row">
            <dt>Session</dt>
            <dd className={!entry.academicYear.trim() ? 'is-placeholder' : ''}>
              {displayYear}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
