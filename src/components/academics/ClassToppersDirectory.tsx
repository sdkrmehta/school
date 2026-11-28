import { useMemo, useState } from 'react';
import {
  isPopulatedTopper,
  type ClassToppersGroup,
  type TopperClassSlug,
} from '../../data/classToppers';
import TopperCard from './TopperCard';
import './ClassToppersDirectory.css';

interface ClassToppersDirectoryProps {
  groups: readonly ClassToppersGroup[];
  academicYears: readonly string[];
}

type ClassFilterValue = 'ALL' | TopperClassSlug;

export default function ClassToppersDirectory({
  groups,
  academicYears,
}: ClassToppersDirectoryProps) {
  const [selectedClass, setSelectedClass] = useState<ClassFilterValue>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  const populatedCountForYear = useMemo(() => {
    if (selectedYear === 'ALL') {
      return groups.reduce(
        (sum, group) => sum + group.positions.filter(isPopulatedTopper).length,
        0
      );
    }
    return groups.reduce(
      (sum, group) =>
        sum +
        group.positions.filter(
          (entry) => isPopulatedTopper(entry) && entry.academicYear === selectedYear
        ).length,
      0
    );
  }, [groups, selectedYear]);

  const visibleGroups = useMemo(() => {
    const byClass =
      selectedClass === 'ALL'
        ? groups
        : groups.filter((group) => group.classInfo.slug === selectedClass);

    if (selectedYear === 'ALL' || populatedCountForYear === 0) {
      return byClass;
    }

    return byClass.map((group) => ({
      ...group,
      positions: group.positions.map((entry) =>
        isPopulatedTopper(entry) && entry.academicYear !== selectedYear
          ? {
              ...entry,
              studentName: '',
              percentageOrMarks: '',
              academicYear: selectedYear,
            }
          : entry
      ),
    }));
  }, [groups, selectedClass, selectedYear, populatedCountForYear]);

  const totalVisibleSlots = useMemo(
    () => visibleGroups.reduce((sum, g) => sum + g.positions.length, 0),
    [visibleGroups]
  );

  return (
    <div className="toppers-directory">
      {/* Controls Bar: Academic Year Selector & Class Filter */}
      <div className="toppers-controls-panel">
        <div className="toppers-filter-header">
          <div className="year-selector-wrap">
            <label htmlFor="academicYearSelect" className="year-selector-label">
              Academic Year:
            </label>
            <select
              id="academicYearSelect"
              className="year-selector-input"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              <option value="ALL">All Academic Years (30 Slots)</option>
              {academicYears.map((yr) => (
                <option key={yr} value={yr}>
                  Session {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="toppers-summary-badge">
            Showing <strong>{visibleGroups.length}</strong>{' '}
            {visibleGroups.length === 1 ? 'Class' : 'Classes'} ({totalVisibleSlots} Topper Slots)
          </div>
        </div>

        <nav className="class-filter-pills" aria-label="Filter achievers by class">
          <button
            type="button"
            className={`class-pill ${selectedClass === 'ALL' ? 'is-active' : ''}`}
            onClick={() => setSelectedClass('ALL')}
            aria-pressed={selectedClass === 'ALL'}
          >
            All Classes ({groups.length})
          </button>

          {groups.map((group) => {
            const active = selectedClass === group.classInfo.slug;
            return (
              <button
                key={group.classInfo.slug}
                type="button"
                className={`class-pill ${active ? 'is-active' : ''}`}
                onClick={() => setSelectedClass(group.classInfo.slug)}
                aria-pressed={active}
              >
                {group.classInfo.name}
              </button>
            );
          })}
        </nav>

        {selectedYear !== 'ALL' && populatedCountForYear === 0 && (
          <div className="year-status-notice" role="status">
            Official topper results for <strong>{selectedYear}</strong> have not been entered yet.
            Displaying all 3 topper placeholder slots per class ready for data entry.
          </div>
        )}
      </div>

      {/* Class-by-Class Groups */}
      <div className="toppers-classes-stack">
        {visibleGroups.map((group) => (
          <section
            key={group.classInfo.slug}
            id={`class-${group.classInfo.slug}`}
            className="topper-class-section"
            aria-labelledby={`heading-${group.classInfo.slug}`}
          >
            <div className="topper-class-header">
              <div>
                <h2 id={`heading-${group.classInfo.slug}`} className="topper-class-heading">
                  {group.classInfo.name}
                </h2>
                <p className="topper-class-subheading">
                  1st Position, 2nd Position &amp; 3rd Position Topper Placeholders
                </p>
              </div>
              <span className="positions-count-pill">3 Topper Positions</span>
            </div>

            <div className="topper-positions-grid">
              {group.positions.map((entry) => (
                <TopperCard
                  key={entry.id}
                  entry={entry}
                  fallbackYearLabel={
                    selectedYear !== 'ALL' ? `Session ${selectedYear} (Pending)` : undefined
                  }
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
