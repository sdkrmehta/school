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

const INITIAL_STATE = {
  studentName: '',
  grade: 'Class I',
  parentName: '',
  phone: '',
  email: '',
  details: '',
};

const PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export default function TransportForm() {
  const [form, setForm] = useState(INITIAL_STATE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const validateClient = () => {
    const next: Record<string, string> = {};
    if (form.studentName.trim().length < 2) next.studentName = 'Student name is required.';
    if (form.parentName.trim().length < 2) next.parentName = 'Parent/Guardian name is required.';
    if (!PHONE_REGEX.test(form.phone.trim().replace(/\s+/g, ''))) {
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (form.details.trim().length < 5) {
      next.details = 'Please specify your village, locality, or preferred pickup landmark.';
    }
    return next;
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError('');

    const nextErr = validateClient();
    if (Object.keys(nextErr).length > 0) {
      setErrors(nextErr);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const res = await fetch('/api/enquiries/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facilityType: 'TRANSPORT',
          studentName: form.studentName,
          grade: form.grade,
          parentName: form.parentName,
          phone: form.phone.trim().replace(/\s+/g, ''),
          email: form.email.trim() || undefined,
          details: form.details,
          turnstileToken: turnstileToken || undefined,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        if (data?.errors) {
          const fieldErrs: Record<string, string> = {};
          for (const [k, v] of Object.entries(data.errors)) {
            if (Array.isArray(v) && v.length > 0) fieldErrs[k] = String(v[0]);
          }
          setErrors(fieldErrs);
        }
        setServerError(data?.error || 'Unable to submit transport enquiry right now.');
        setTurnstileToken('');
        setTurnstileReset((n) => n + 1);
        return;
      }

      setSubmitted(true);
      setForm(INITIAL_STATE);
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } catch {
      setServerError('Network error while submitting transport enquiry.');
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="school-form-success" role="status" aria-live="polite">
        <h3>Transport Enquiry Received</h3>
        <p>
          Thank you for submitting your school bus route enquiry. Our Transport Coordinator will confirm stop availability and timing.
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setSubmitted(false)}>
          Submit Another Transport Enquiry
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
          <label htmlFor="trn-studentName" className="form-label">
            Student Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="trn-studentName"
            name="studentName"
            type="text"
            className={`form-input ${errors.studentName ? 'error' : ''}`}
            value={form.studentName}
            onChange={(e) => setForm({ ...form, studentName: e.target.value })}
            aria-invalid={Boolean(errors.studentName)}
            aria-describedby={errors.studentName ? 'trn-studentName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.studentName && (
            <span id="trn-studentName-err" className="form-error-msg" role="alert">
              {errors.studentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="trn-grade" className="form-label">
            Class / Grade <span aria-hidden="true">*</span>
          </label>
          <select
            id="trn-grade"
            name="grade"
            className="form-select"
            value={form.grade}
            onChange={(e) => setForm({ ...form, grade: e.target.value })}
          >
            {GRADES.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="trn-parentName" className="form-label">
            Parent / Guardian Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="trn-parentName"
            name="parentName"
            type="text"
            className={`form-input ${errors.parentName ? 'error' : ''}`}
            value={form.parentName}
            onChange={(e) => setForm({ ...form, parentName: e.target.value })}
            aria-invalid={Boolean(errors.parentName)}
            aria-describedby={errors.parentName ? 'trn-parentName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.parentName && (
            <span id="trn-parentName-err" className="form-error-msg" role="alert">
              {errors.parentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="trn-phone" className="form-label">
            Mobile Number <span aria-hidden="true">*</span>
          </label>
          <input
            id="trn-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={15}
            placeholder="9876543210"
            className={`form-input ${errors.phone ? 'error' : ''}`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'trn-phone-err' : 'trn-phone-hint'}
            required
          />
          <span id="trn-phone-hint" className="form-hint">10-digit Indian mobile number</span>
          {errors.phone && (
            <span id="trn-phone-err" className="form-error-msg" role="alert">
              {errors.phone}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="trn-email" className="form-label">Email Address (Optional)</label>
          <input
            id="trn-email"
            name="email"
            type="email"
            className={`form-input ${errors.email ? 'error' : ''}`}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'trn-email-err' : undefined}
            maxLength={254}
          />
          {errors.email && (
            <span id="trn-email-err" className="form-error-msg" role="alert">
              {errors.email}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="trn-details" className="form-label">
            Pickup Locality / Village / Stop Landmark <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="trn-details"
            name="details"
            rows={3}
            placeholder="e.g. Arki Block Office Chowk or Birbanki Road Junction"
            className={`form-textarea ${errors.details ? 'error' : ''}`}
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
            aria-invalid={Boolean(errors.details)}
            aria-describedby={errors.details ? 'trn-details-err' : undefined}
            maxLength={1000}
            required
          />
          {errors.details && (
            <span id="trn-details-err" className="form-error-msg" role="alert">
              {errors.details}
            </span>
          )}
        </div>
      </div>

      <TurnstileWidget
        onToken={setTurnstileToken}
        onExpire={() => setTurnstileToken('')}
        resetCounter={turnstileReset}
      />

      <button type="submit" className="btn btn-saffron" disabled={submitting}>
        {submitting ? 'Submitting Enquiry...' : 'Enquire for Bus Route Allocation'}
      </button>
    </form>
  );
}
