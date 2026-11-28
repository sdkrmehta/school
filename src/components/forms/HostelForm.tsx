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
  grade: 'Class III',
  parentName: '',
  phone: '',
  email: '',
  details: '',
};

const PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export default function HostelForm() {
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
      next.details = 'Please describe boarding needs or your village/block.';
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
      const res = await fetch('/api/enquiries/hostel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facilityType: 'HOSTEL',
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
        setServerError(data?.error || 'Unable to submit hostel enquiry right now.');
        setTurnstileToken('');
        setTurnstileReset((n) => n + 1);
        return;
      }

      setSubmitted(true);
      setForm(INITIAL_STATE);
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } catch {
      setServerError('Network error while submitting hostel enquiry.');
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="school-form-success" role="status" aria-live="polite">
        <h3>Hostel Boarding Enquiry Received</h3>
        <p>
          Thank you for inquiring about residential hostel seats at S.B. Public School. Our Warden &amp; Admissions Desk will contact you shortly.
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setSubmitted(false)}>
          Submit Another Hostel Enquiry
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
          <label htmlFor="hst-studentName" className="form-label">
            Student Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="hst-studentName"
            name="studentName"
            type="text"
            className={`form-input ${errors.studentName ? 'error' : ''}`}
            value={form.studentName}
            onChange={(e) => setForm({ ...form, studentName: e.target.value })}
            aria-invalid={Boolean(errors.studentName)}
            aria-describedby={errors.studentName ? 'hst-studentName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.studentName && (
            <span id="hst-studentName-err" className="form-error-msg" role="alert">
              {errors.studentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="hst-grade" className="form-label">
            Class / Grade <span aria-hidden="true">*</span>
          </label>
          <select
            id="hst-grade"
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
          <label htmlFor="hst-parentName" className="form-label">
            Parent / Guardian Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="hst-parentName"
            name="parentName"
            type="text"
            className={`form-input ${errors.parentName ? 'error' : ''}`}
            value={form.parentName}
            onChange={(e) => setForm({ ...form, parentName: e.target.value })}
            aria-invalid={Boolean(errors.parentName)}
            aria-describedby={errors.parentName ? 'hst-parentName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.parentName && (
            <span id="hst-parentName-err" className="form-error-msg" role="alert">
              {errors.parentName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="hst-phone" className="form-label">
            Mobile Number <span aria-hidden="true">*</span>
          </label>
          <input
            id="hst-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={15}
            placeholder="9876543210"
            className={`form-input ${errors.phone ? 'error' : ''}`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'hst-phone-err' : 'hst-phone-hint'}
            required
          />
          <span id="hst-phone-hint" className="form-hint">10-digit Indian mobile number</span>
          {errors.phone && (
            <span id="hst-phone-err" className="form-error-msg" role="alert">
              {errors.phone}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="hst-email" className="form-label">Email Address (Optional)</label>
          <input
            id="hst-email"
            name="email"
            type="email"
            className={`form-input ${errors.email ? 'error' : ''}`}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'hst-email-err' : undefined}
            maxLength={254}
          />
          {errors.email && (
            <span id="hst-email-err" className="form-error-msg" role="alert">
              {errors.email}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="hst-details" className="form-label">
            Home Location &amp; Boarding Requirements <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="hst-details"
            name="details"
            rows={3}
            placeholder="Please share your village/town name, boys/girls wing requirement, or any dietary/medical notes."
            className={`form-textarea ${errors.details ? 'error' : ''}`}
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
            aria-invalid={Boolean(errors.details)}
            aria-describedby={errors.details ? 'hst-details-err' : undefined}
            maxLength={1000}
            required
          />
          {errors.details && (
            <span id="hst-details-err" className="form-error-msg" role="alert">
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

      <button type="submit" className="btn btn-crimson" disabled={submitting}>
        {submitting ? 'Submitting Enquiry...' : 'Request Hostel Seat Information'}
      </button>
    </form>
  );
}
