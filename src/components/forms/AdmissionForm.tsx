import React, { useState } from 'react';
import TurnstileWidget from './TurnstileWidget';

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
];

const INITIAL_FORM = {
  studentName: '',
  applyingForGrade: 'Nursery',
  academicYear: '2025-2026',
  dateOfBirth: '',
  gender: '',
  parentName: '',
  relationship: 'Father',
  email: '',
  phone: '',
  alternatePhone: '',
  city: '',
  state: 'Jharkhand',
  previousSchool: '',
  isHostelRequired: false,
  isTransportRequired: false,
  comments: '',
};

const PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export default function AdmissionForm() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const validateClient = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (form.studentName.trim().length < 2) {
      next.studentName = 'Please enter the student full name (at least 2 characters).';
    }
    if (form.parentName.trim().length < 2) {
      next.parentName = 'Please enter parent or guardian full name.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!PHONE_REGEX.test(form.phone.trim().replace(/\s+/g, ''))) {
      next.phone = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210).';
    }
    return next;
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
      const payload = {
        ...form,
        phone: form.phone.trim().replace(/\s+/g, ''),
        alternatePhone: form.alternatePhone.trim().replace(/\s+/g, '') || null,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        previousSchool: form.previousSchool.trim() || null,
        city: form.city.trim() || null,
        comments: form.comments.trim() || null,
        turnstileToken: turnstileToken || undefined,
      };

      const res = await fetch('/api/enquiries/admission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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

      setSubmittedId(data.id || 'SUBMITTED');
      setForm(INITIAL_FORM);
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } catch {
      setServerError('Network error while connecting to Admissions server. Please try again.');
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedId) {
    return (
      <div className="school-form-success" role="status" aria-live="polite">
        <h3>Admission Enquiry Submitted Successfully</h3>
        <p>
          Thank you for your interest in S.B. Public School, Sindri, Arki. Your enquiry reference is{' '}
          <strong>{submittedId.slice(0, 8).toUpperCase()}</strong>. Our Admissions Office will contact you within 1–2 working days.
        </p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setSubmittedId(null)}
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

      <div className="school-form-grid">
        <div className="form-group">
          <label htmlFor="adm-studentName" className="form-label">
            Student Full Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="adm-studentName"
            name="studentName"
            type="text"
            className={`form-input ${errors.studentName ? 'error' : ''}`}
            value={form.studentName}
            onChange={(e) => setForm({ ...form, studentName: e.target.value })}
            aria-invalid={Boolean(errors.studentName)}
            aria-describedby={errors.studentName ? 'adm-studentName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.studentName && (
            <span id="adm-studentName-err" className="form-error-msg" role="alert">
              {errors.studentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="adm-grade" className="form-label">
            Applying For Grade <span aria-hidden="true">*</span>
          </label>
          <select
            id="adm-grade"
            name="applyingForGrade"
            className="form-select"
            value={form.applyingForGrade}
            onChange={(e) => setForm({ ...form, applyingForGrade: e.target.value })}
          >
            {GRADES.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="adm-dob" className="form-label">Date of Birth (Optional)</label>
          <input
            id="adm-dob"
            name="dateOfBirth"
            type="date"
            className="form-input"
            value={form.dateOfBirth}
            onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label htmlFor="adm-gender" className="form-label">Gender (Optional)</label>
          <select
            id="adm-gender"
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
          <label htmlFor="adm-parentName" className="form-label">
            Parent / Guardian Full Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="adm-parentName"
            name="parentName"
            type="text"
            className={`form-input ${errors.parentName ? 'error' : ''}`}
            value={form.parentName}
            onChange={(e) => setForm({ ...form, parentName: e.target.value })}
            aria-invalid={Boolean(errors.parentName)}
            aria-describedby={errors.parentName ? 'adm-parentName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.parentName && (
            <span id="adm-parentName-err" className="form-error-msg" role="alert">
              {errors.parentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="adm-relationship" className="form-label">Relationship</label>
          <select
            id="adm-relationship"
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

        <div className="form-group">
          <label htmlFor="adm-phone" className="form-label">
            Mobile Number <span aria-hidden="true">*</span>
          </label>
          <input
            id="adm-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={15}
            placeholder="9876543210"
            className={`form-input ${errors.phone ? 'error' : ''}`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'adm-phone-err' : 'adm-phone-hint'}
            required
          />
          <span id="adm-phone-hint" className="form-hint">10-digit Indian mobile number</span>
          {errors.phone && (
            <span id="adm-phone-err" className="form-error-msg" role="alert">
              {errors.phone}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="adm-email" className="form-label">
            Parent Email Address <span aria-hidden="true">*</span>
          </label>
          <input
            id="adm-email"
            name="email"
            type="email"
            className={`form-input ${errors.email ? 'error' : ''}`}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'adm-email-err' : undefined}
            maxLength={254}
            required
          />
          {errors.email && (
            <span id="adm-email-err" className="form-error-msg" role="alert">
              {errors.email}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="adm-city" className="form-label">Village / Town / Locality</label>
          <input
            id="adm-city"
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
          <label htmlFor="adm-prevSchool" className="form-label">Previous School (If Transferring)</label>
          <input
            id="adm-prevSchool"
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
            <label htmlFor="adm-hostel" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                id="adm-hostel"
                type="checkbox"
                checked={form.isHostelRequired}
                onChange={(e) => setForm({ ...form, isHostelRequired: e.target.checked })}
              />
              <span>Require Residential Hostel Boarding</span>
            </label>
            <label htmlFor="adm-transport" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                id="adm-transport"
                type="checkbox"
                checked={form.isTransportRequired}
                onChange={(e) => setForm({ ...form, isTransportRequired: e.target.checked })}
              />
              <span>Require School Bus Transportation</span>
            </label>
          </div>
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="adm-comments" className="form-label">Additional Questions or Notes</label>
          <textarea
            id="adm-comments"
            name="comments"
            rows={3}
            className="form-textarea"
            maxLength={1000}
            value={form.comments}
            onChange={(e) => setForm({ ...form, comments: e.target.value })}
          />
        </div>
      </div>

      <TurnstileWidget
        onToken={setTurnstileToken}
        onExpire={() => setTurnstileToken('')}
        resetCounter={turnstileReset}
      />

      <button type="submit" className="btn btn-crimson" disabled={submitting}>
        {submitting ? 'Submitting Enquiry...' : 'Submit Admission Enquiry'}
      </button>
    </form>
  );
}
