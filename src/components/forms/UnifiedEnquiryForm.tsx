import React, { useEffect, useMemo, useState } from 'react';
import PrivacyConsentNotice, { PRIVACY_NOTICE_VERSION } from './PrivacyConsentNotice';
import TurnstileWidget from './TurnstileWidget';

export type EnquirySection = 'ADMISSION' | 'HOSTEL' | 'TRANSPORT' | 'GENERAL';

interface UnifiedEnquiryFormProps {
  defaultSections?: EnquirySection[];
  idPrefix?: string;
  turnstileSiteKey?: string;
  turnstileDevBypass?: boolean;
}

interface SectionOption {
  id: EnquirySection;
  label: string;
  description: string;
}

const SECTION_OPTIONS: SectionOption[] = [
  {
    id: 'ADMISSION',
    label: 'Admissions (Nursery – Class VIII)',
    description: 'Enrollment, seat availability & registration',
  },
  {
    id: 'HOSTEL',
    label: 'Hostel Boarding (Class I – Class VIII)',
    description: 'Residential quarters, meals & warden supervision',
  },
  {
    id: 'TRANSPORT',
    label: 'School Bus Transportation',
    description: 'Daily village pickup stops & route availability',
  },
  {
    id: 'GENERAL',
    label: 'General Enquiry / Campus Visit',
    description: 'Fee queries, campus tour & office helpdesk',
  },
];

const GRADES = [
  'Nursery',
  'LKG',
  'UKG',
  'Class I',
  'Class II',
  'Class III',
  'Class IV',
  'Class V',
  'Class VI',
  'Class VII',
  'Class VIII',
] as const;

const PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

function normalizeSections(sections: EnquirySection[]): EnquirySection[] {
  const valid = new Set<EnquirySection>(['ADMISSION', 'HOSTEL', 'TRANSPORT', 'GENERAL']);
  return Array.from(new Set(sections.filter((s) => valid.has(s))));
}

function getDefaultGrade(sections: EnquirySection[]): string {
  if (sections.includes('ADMISSION')) return 'Nursery';
  return 'Class I';
}

export default function UnifiedEnquiryForm({
  defaultSections = ['ADMISSION'],
  idPrefix = 'enq',
  turnstileSiteKey,
  turnstileDevBypass = false,
}: UnifiedEnquiryFormProps) {
  const initialSectionsKey = defaultSections.join(',');
  const initialSections = useMemo(
    () => normalizeSections(defaultSections),
    [initialSectionsKey]
  );

  const [sections, setSections] = useState<EnquirySection[]>(initialSections);
  const [form, setForm] = useState({
    parentName: '',
    phone: '',
    email: '',
    relationship: 'Father',
    city: '',
    state: 'Jharkhand',
    studentName: '',
    grade: getDefaultGrade(initialSections),
    academicYear: '2025-2026',
    dateOfBirth: '',
    gender: '',
    previousSchool: '',
    comments: '',
    hostelDetails: '',
    transportDetails: '',
    subject: '',
    message: '',
    consentAccepted: false,
    guardianConfirmed: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [submittedInfo, setSubmittedInfo] = useState<{
    referenceId: string;
    sections: EnquirySection[];
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  // Sync section selection when navigating directly to #hostel / #transport or ?section=
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paramSection = params.get('section')?.trim().toUpperCase();
    const hash = window.location.hash.replace('#', '').toUpperCase();

    if (paramSection === 'HOSTEL' || hash === 'HOSTEL') {
      setSections(['HOSTEL']);
    } else if (paramSection === 'TRANSPORT' || hash === 'TRANSPORT') {
      setSections(['TRANSPORT']);
    } else if (paramSection === 'ADMISSION' || hash === 'APPLY') {
      setSections(['ADMISSION']);
    } else if (paramSection === 'GENERAL' || hash === 'CONTACT') {
      setSections(['GENERAL']);
    }
  }, []);

  const hasAdmission = sections.includes('ADMISSION');
  const hasHostel = sections.includes('HOSTEL');
  const hasTransport = sections.includes('TRANSPORT');
  const hasGeneral = sections.includes('GENERAL');
  const hasStudentSection = hasAdmission || hasHostel || hasTransport;

  const toggleSection = (section: EnquirySection) => {
    setSubmittedInfo(null);
    const nextSections = sections.includes(section)
      ? sections.filter((item) => item !== section)
      : [...sections, section];
    setSections(nextSections);

    const nextHasStudent =
      nextSections.includes('ADMISSION') ||
      nextSections.includes('HOSTEL') ||
      nextSections.includes('TRANSPORT');

    setErrors((prev) => {
      const copy = { ...prev };
      delete copy.sections;
      if (!nextSections.includes('HOSTEL')) delete copy.hostelDetails;
      if (!nextSections.includes('TRANSPORT')) delete copy.transportDetails;
      if (!nextSections.includes('GENERAL')) {
        delete copy.subject;
        delete copy.message;
      }
      if (!nextSections.includes('ADMISSION') && !nextSections.includes('GENERAL')) {
        delete copy.email;
      }
      if (!nextHasStudent) {
        delete copy.studentName;
        delete copy.guardianConfirmed;
      }
      return copy;
    });
  };

  const privacyPurpose = useMemo(() => {
    if (sections.length === 0) {
      return 'We collect your contact and enquiry details solely to respond to your selected school enquiry section(s).';
    }
    const labels: string[] = [];
    if (hasAdmission) labels.push('admission evaluation');
    if (hasHostel) labels.push('hostel seat verification');
    if (hasTransport) labels.push('school bus route planning');
    if (hasGeneral) labels.push('general school office assistance');
    return `We collect your enquiry details strictly for ${labels.join(', ')} and parent communication.`;
  }, [sections.length, hasAdmission, hasHostel, hasTransport, hasGeneral]);

  const validateClient = (): Record<string, string> => {
    const next: Record<string, string> = {};

    if (sections.length === 0) {
      next.sections = 'Please select at least one enquiry section above.';
    }
    if (form.parentName.trim().length < 2) {
      next.parentName = hasStudentSection
        ? 'Parent / Guardian full name is required.'
        : 'Please enter your full name.';
    }
    if (!PHONE_REGEX.test(form.phone.trim().replace(/\s+/g, ''))) {
      next.phone = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210).';
    }

    const emailTrimmed = form.email.trim();
    const emailRequired = hasAdmission || hasGeneral;
    if (emailRequired && !emailTrimmed) {
      next.email = 'Please enter a valid email address.';
    } else if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      next.email = 'Please enter a valid email address.';
    }

    if (hasStudentSection && form.studentName.trim().length < 2) {
      next.studentName = 'Student full name is required (at least 2 characters).';
    }
    if (hasHostel && form.hostelDetails.trim().length < 5) {
      next.hostelDetails = 'Please describe your boarding needs or village/block.';
    }
    if (hasTransport && form.transportDetails.trim().length < 5) {
      next.transportDetails = 'Please specify your village, locality, or preferred pickup landmark.';
    }
    if (hasGeneral) {
      if (form.subject.trim().length < 3) {
        next.subject = 'Please enter a short subject.';
      }
      if (form.message.trim().length < 10) {
        next.message = 'Please enter a message of at least 10 characters.';
      }
    }

    if (!form.consentAccepted) {
      next.consentAccepted = 'Please acknowledge the Privacy Notice to submit your enquiry.';
    }
    if (hasStudentSection && !form.guardianConfirmed) {
      next.guardianConfirmed =
        'Parent or lawful guardian confirmation is required for student enquiries.';
    }

    return next;
  };

  const resetFormState = () => {
    setForm({
      parentName: '',
      phone: '',
      email: '',
      relationship: 'Father',
      city: '',
      state: 'Jharkhand',
      studentName: '',
      grade: getDefaultGrade(initialSections),
      academicYear: '2025-2026',
      dateOfBirth: '',
      gender: '',
      previousSchool: '',
      comments: '',
      hostelDetails: '',
      transportDetails: '',
      subject: '',
      message: '',
      consentAccepted: false,
      guardianConfirmed: false,
    });
    setSections(initialSections);
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError('');

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sections,
          parentName: form.parentName.trim(),
          phone: form.phone.trim().replace(/\s+/g, ''),
          email: form.email.trim() || undefined,
          relationship: form.relationship,
          city: hasAdmission ? form.city.trim() || null : null,
          state: form.state,
          studentName: hasStudentSection ? form.studentName.trim() : null,
          grade: hasStudentSection ? form.grade : 'Class I',
          academicYear: form.academicYear,
          dateOfBirth: hasAdmission ? form.dateOfBirth || null : null,
          gender: hasAdmission ? form.gender || null : null,
          previousSchool: hasAdmission ? form.previousSchool.trim() || null : null,
          comments: hasAdmission ? form.comments.trim() || null : null,
          hostelDetails: hasHostel ? form.hostelDetails.trim() : null,
          transportDetails: hasTransport ? form.transportDetails.trim() : null,
          subject: hasGeneral ? form.subject.trim() : null,
          message: hasGeneral ? form.message.trim() : null,
          consentAccepted: form.consentAccepted,
          guardianConfirmed: hasStudentSection ? form.guardianConfirmed : false,
          privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
          turnstileToken: turnstileToken || undefined,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        if (data?.errors && typeof data.errors === 'object') {
          const fieldErrs: Record<string, string> = {};
          for (const [key, msgs] of Object.entries(data.errors)) {
            if (Array.isArray(msgs) && msgs.length > 0) {
              fieldErrs[key] = String(msgs[0]);
            }
          }
          setErrors(fieldErrs);
        }
        setServerError(data?.error || 'Unable to submit enquiry. Please verify your inputs.');
        setTurnstileToken('');
        setTurnstileReset((n) => n + 1);
        return;
      }

      setSubmittedInfo({
        referenceId: data.referenceId || String(data.id || '').slice(0, 8).toUpperCase(),
        sections: Array.isArray(data.sections) ? data.sections : sections,
        message:
          data.message ||
          'Thank you for writing to S.B. Public School. Our office team will respond shortly.',
      });
      resetFormState();
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } catch {
      setServerError('Network error while submitting your enquiry. Please try again.');
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedInfo) {
    return (
      <div className="school-form-success" role="status" aria-live="polite">
        <h3>Enquiry Submitted Successfully</h3>
        <p>{submittedInfo.message}</p>
        <p>
          Reference ID: <strong>{submittedInfo.referenceId}</strong> &bull; Selected Sections:{' '}
          <strong>
            {submittedInfo.sections
              .map((sec) => SECTION_OPTIONS.find((opt) => opt.id === sec)?.label || sec)
              .join(', ')}
          </strong>
        </p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setSubmittedInfo(null)}
        >
          Submit Another Enquiry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {serverError && (
        <div className="school-form-alert" role="alert">
          {serverError}
        </div>
      )}

      {/* ── 1. Multi-Section Selector ───────────────────────── */}
      <fieldset
        className="enquiry-sections-fieldset"
        aria-describedby={errors.sections ? `${idPrefix}-sections-err` : undefined}
      >
        <legend className="enquiry-sections-legend">
          Select What Your Enquiry Is For (Choose one or more) <span aria-hidden="true">*</span>
        </legend>

        <div className="enquiry-section-grid">
          {SECTION_OPTIONS.map((option) => {
            const checked = sections.includes(option.id);
            const checkboxId = `${idPrefix}-sec-${option.id.toLowerCase()}`;
            return (
              <label
                key={option.id}
                htmlFor={checkboxId}
                className={`enquiry-section-card ${checked ? 'selected' : ''}`}
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  name="sections"
                  value={option.id}
                  checked={checked}
                  onChange={() => toggleSection(option.id)}
                />
                <div>
                  <span className="enquiry-section-title">{option.label}</span>
                  <span className="enquiry-section-desc">{option.description}</span>
                </div>
              </label>
            );
          })}
        </div>

        {errors.sections && (
          <span id={`${idPrefix}-sections-err`} className="form-error-msg" role="alert">
            {errors.sections}
          </span>
        )}
      </fieldset>

      <div className="school-form-grid">
        {/* ── 2. Contact / Guardian Details ──────────────────── */}
        <div className="form-group">
          <label htmlFor={`${idPrefix}-parentName`} className="form-label">
            {hasStudentSection ? 'Parent / Guardian Full Name' : 'Your Full Name'}{' '}
            <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${idPrefix}-parentName`}
            name="parentName"
            type="text"
            className={`form-input ${errors.parentName ? 'error' : ''}`}
            value={form.parentName}
            onChange={(e) => setForm({ ...form, parentName: e.target.value })}
            aria-invalid={Boolean(errors.parentName)}
            aria-describedby={errors.parentName ? `${idPrefix}-parentName-err` : undefined}
            maxLength={100}
            required
          />
          {errors.parentName && (
            <span id={`${idPrefix}-parentName-err`} className="form-error-msg" role="alert">
              {errors.parentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-phone`} className="form-label">
            Mobile Number <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${idPrefix}-phone`}
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={15}
            placeholder="9876543210"
            className={`form-input ${errors.phone ? 'error' : ''}`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? `${idPrefix}-phone-err` : `${idPrefix}-phone-hint`}
            required
          />
          <span id={`${idPrefix}-phone-hint`} className="form-hint">
            10-digit Indian mobile number
          </span>
          {errors.phone && (
            <span id={`${idPrefix}-phone-err`} className="form-error-msg" role="alert">
              {errors.phone}
            </span>
          )}
        </div>

        <div className={`form-group ${hasAdmission ? '' : 'school-form-full'}`}>
          <label htmlFor={`${idPrefix}-email`} className="form-label">
            {hasAdmission || hasGeneral ? (
              <>
                Email Address <span aria-hidden="true">*</span>
              </>
            ) : (
              'Email Address (Optional)'
            )}
          </label>
          <input
            id={`${idPrefix}-email`}
            name="email"
            type="email"
            className={`form-input ${errors.email ? 'error' : ''}`}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${idPrefix}-email-err` : undefined}
            maxLength={254}
            required={hasAdmission || hasGeneral}
          />
          {errors.email && (
            <span id={`${idPrefix}-email-err`} className="form-error-msg" role="alert">
              {errors.email}
            </span>
          )}
        </div>

        {hasAdmission && (
          <div className="form-group">
            <label htmlFor={`${idPrefix}-relationship`} className="form-label">
              Relationship to Student
            </label>
            <select
              id={`${idPrefix}-relationship`}
              name="relationship"
              className="form-select"
              value={form.relationship}
              onChange={(e) => setForm({ ...form, relationship: e.target.value })}
            >
              <option value="Father">Father</option>
              <option value="Mother">Mother</option>
              <option value="Guardian">Guardian</option>
              <option value="Other">Other</option>
            </select>
          </div>
        )}

        {/* ── 3. Student Details (Admissions / Hostel / Bus) ─── */}
        {hasStudentSection && (
          <>
            <div className="school-form-full">
              <h4 className="enquiry-subsection-heading">Student Details</h4>
            </div>

            <div className="form-group">
              <label htmlFor={`${idPrefix}-studentName`} className="form-label">
                Student Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${idPrefix}-studentName`}
                name="studentName"
                type="text"
                className={`form-input ${errors.studentName ? 'error' : ''}`}
                value={form.studentName}
                onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                aria-invalid={Boolean(errors.studentName)}
                aria-describedby={errors.studentName ? `${idPrefix}-studentName-err` : undefined}
                maxLength={100}
                required
              />
              {errors.studentName && (
                <span id={`${idPrefix}-studentName-err`} className="form-error-msg" role="alert">
                  {errors.studentName}
                </span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor={`${idPrefix}-grade`} className="form-label">
                Class / Grade <span aria-hidden="true">*</span>
              </label>
              <select
                id={`${idPrefix}-grade`}
                name="grade"
                className="form-select"
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              {hasHostel && (
                <span className="form-hint">
                  Residential hostel boarding is offered for Class I to Class VIII.
                </span>
              )}
            </div>
          </>
        )}

        {/* ── 4. Admission-Specific Optional Fields ──────────── */}
        {hasAdmission && (
          <>
            <div className="form-group">
              <label htmlFor={`${idPrefix}-dob`} className="form-label">
                Date of Birth (Optional)
              </label>
              <input
                id={`${idPrefix}-dob`}
                name="dateOfBirth"
                type="date"
                className="form-input"
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label htmlFor={`${idPrefix}-gender`} className="form-label">
                Gender (Optional)
              </label>
              <select
                id={`${idPrefix}-gender`}
                name="gender"
                className="form-select"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="">Select (Optional)</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor={`${idPrefix}-city`} className="form-label">
                Village / Town / Locality (Optional)
              </label>
              <input
                id={`${idPrefix}-city`}
                name="city"
                type="text"
                className="form-input"
                placeholder="e.g. Arki / Khunti"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                maxLength={100}
              />
            </div>

            <div className="form-group">
              <label htmlFor={`${idPrefix}-prevSchool`} className="form-label">
                Previous School (If Transferring)
              </label>
              <input
                id={`${idPrefix}-prevSchool`}
                name="previousSchool"
                type="text"
                className="form-input"
                placeholder="Name of previous school (optional)"
                value={form.previousSchool}
                onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                maxLength={150}
              />
            </div>

            <div className="form-group school-form-full">
              <label htmlFor={`${idPrefix}-comments`} className="form-label">
                Admission Questions or Notes (Optional)
              </label>
              <textarea
                id={`${idPrefix}-comments`}
                name="comments"
                rows={2}
                className="form-textarea"
                placeholder="Any specific academic or admission questions..."
                maxLength={1000}
                value={form.comments}
                onChange={(e) => setForm({ ...form, comments: e.target.value })}
              />
            </div>
          </>
        )}

        {/* ── 5. Hostel Boarding Section ─────────────────────── */}
        {hasHostel && (
          <div className="form-group school-form-full">
            <label htmlFor={`${idPrefix}-hostelDetails`} className="form-label">
              Hostel Location &amp; Boarding Requirements <span aria-hidden="true">*</span>
            </label>
            <textarea
              id={`${idPrefix}-hostelDetails`}
              name="hostelDetails"
              rows={3}
              placeholder="Please share your village/town name, boys/girls wing preference, or any dietary/medical notes."
              className={`form-textarea ${errors.hostelDetails ? 'error' : ''}`}
              value={form.hostelDetails}
              onChange={(e) => setForm({ ...form, hostelDetails: e.target.value })}
              aria-invalid={Boolean(errors.hostelDetails)}
              aria-describedby={errors.hostelDetails ? `${idPrefix}-hostelDetails-err` : undefined}
              maxLength={1000}
              required
            />
            {errors.hostelDetails && (
              <span id={`${idPrefix}-hostelDetails-err`} className="form-error-msg" role="alert">
                {errors.hostelDetails}
              </span>
            )}
          </div>
        )}

        {/* ── 6. School Bus Transport Section ────────────────── */}
        {hasTransport && (
          <div className="form-group school-form-full">
            <label htmlFor={`${idPrefix}-transportDetails`} className="form-label">
              Bus Pickup Locality / Village / Stop Landmark <span aria-hidden="true">*</span>
            </label>
            <textarea
              id={`${idPrefix}-transportDetails`}
              name="transportDetails"
              rows={3}
              placeholder="e.g. Arki Block Office Chowk or Birbanki Road Junction"
              className={`form-textarea ${errors.transportDetails ? 'error' : ''}`}
              value={form.transportDetails}
              onChange={(e) => setForm({ ...form, transportDetails: e.target.value })}
              aria-invalid={Boolean(errors.transportDetails)}
              aria-describedby={
                errors.transportDetails ? `${idPrefix}-transportDetails-err` : undefined
              }
              maxLength={1000}
              required
            />
            {errors.transportDetails && (
              <span id={`${idPrefix}-transportDetails-err`} className="form-error-msg" role="alert">
                {errors.transportDetails}
              </span>
            )}
          </div>
        )}

        {/* ── 7. General / Contact Message Section ───────────── */}
        {hasGeneral && (
          <>
            <div className="school-form-full">
              <h4 className="enquiry-subsection-heading">General Enquiry Message</h4>
            </div>

            <div className="form-group school-form-full">
              <label htmlFor={`${idPrefix}-subject`} className="form-label">
                Subject <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${idPrefix}-subject`}
                name="subject"
                type="text"
                placeholder="e.g. Fee structure query or campus visit request"
                className={`form-input ${errors.subject ? 'error' : ''}`}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                aria-invalid={Boolean(errors.subject)}
                aria-describedby={errors.subject ? `${idPrefix}-subject-err` : undefined}
                maxLength={150}
                required
              />
              {errors.subject && (
                <span id={`${idPrefix}-subject-err`} className="form-error-msg" role="alert">
                  {errors.subject}
                </span>
              )}
            </div>

            <div className="form-group school-form-full">
              <label htmlFor={`${idPrefix}-message`} className="form-label">
                Your Message <span aria-hidden="true">*</span>
              </label>
              <textarea
                id={`${idPrefix}-message`}
                name="message"
                rows={4}
                className={`form-textarea ${errors.message ? 'error' : ''}`}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? `${idPrefix}-message-err` : undefined}
                maxLength={2000}
                required
              />
              {errors.message && (
                <span id={`${idPrefix}-message-err`} className="form-error-msg" role="alert">
                  {errors.message}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <PrivacyConsentNotice
        idPrefix={idPrefix}
        purpose={privacyPurpose}
        requireGuardianConfirmation={hasStudentSection}
        consentAccepted={form.consentAccepted}
        guardianConfirmed={form.guardianConfirmed}
        onConsentChange={(checked) => setForm({ ...form, consentAccepted: checked })}
        onGuardianChange={(checked) => setForm({ ...form, guardianConfirmed: checked })}
        consentError={errors.consentAccepted}
        guardianError={errors.guardianConfirmed}
      />

      <TurnstileWidget
        siteKey={turnstileSiteKey}
        action="unified_enquiry"
        devBypass={turnstileDevBypass}
        onToken={setTurnstileToken}
        onExpire={() => setTurnstileToken('')}
        resetCounter={turnstileReset}
      />

      <button type="submit" className="btn btn-crimson" disabled={submitting}>
        {submitting ? 'Submitting Enquiry...' : 'Submit Enquiry'}
      </button>
    </form>
  );
}
