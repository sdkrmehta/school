import React, { useState } from 'react';
import TurnstileWidget from './TurnstileWidget';

const INITIAL_STATE = {
  fullName: '',
  email: '',
  phone: '',
  subject: '',
  message: '',
};

const PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export default function ContactForm() {
  const [form, setForm] = useState(INITIAL_STATE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const validateClient = () => {
    const next: Record<string, string> = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!PHONE_REGEX.test(form.phone.trim().replace(/\s+/g, ''))) {
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (form.subject.trim().length < 3) next.subject = 'Please enter a short subject.';
    if (form.message.trim().length < 10) {
      next.message = 'Please enter a message of at least 10 characters.';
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
      const res = await fetch('/api/enquiries/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          phone: form.phone.trim().replace(/\s+/g, ''),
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
        setServerError(data?.error || 'Unable to send your message right now.');
        setTurnstileToken('');
        setTurnstileReset((n) => n + 1);
        return;
      }

      setSubmitted(true);
      setForm(INITIAL_STATE);
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } catch {
      setServerError('Network error while submitting form. Please try again.');
      setTurnstileToken('');
      setTurnstileReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="school-form-success" role="status" aria-live="polite">
        <h3>Message Sent Successfully</h3>
        <p>
          Thank you for writing to S.B. Public School. Our office team will get back to you shortly during school working hours.
        </p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setSubmitted(false)}
        >
          Send Another Message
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
          <label htmlFor="cnt-fullName" className="form-label">
            Your Full Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="cnt-fullName"
            name="fullName"
            type="text"
            className={`form-input ${errors.fullName ? 'error' : ''}`}
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? 'cnt-fullName-err' : undefined}
            maxLength={100}
            required
          />
          {errors.fullName && (
            <span id="cnt-fullName-err" className="form-error-msg" role="alert">
              {errors.fullName}
            </span>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="cnt-phone" className="form-label">
            Mobile Number <span aria-hidden="true">*</span>
          </label>
          <input
            id="cnt-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={15}
            placeholder="9876543210"
            className={`form-input ${errors.phone ? 'error' : ''}`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'cnt-phone-err' : 'cnt-phone-hint'}
            required
          />
          <span id="cnt-phone-hint" className="form-hint">10-digit Indian mobile number</span>
          {errors.phone && (
            <span id="cnt-phone-err" className="form-error-msg" role="alert">
              {errors.phone}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="cnt-email" className="form-label">
            Email Address <span aria-hidden="true">*</span>
          </label>
          <input
            id="cnt-email"
            name="email"
            type="email"
            className={`form-input ${errors.email ? 'error' : ''}`}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'cnt-email-err' : undefined}
            maxLength={254}
            required
          />
          {errors.email && (
            <span id="cnt-email-err" className="form-error-msg" role="alert">
              {errors.email}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="cnt-subject" className="form-label">
            Subject <span aria-hidden="true">*</span>
          </label>
          <input
            id="cnt-subject"
            name="subject"
            type="text"
            placeholder="e.g. Fee structure query or campus visit request"
            className={`form-input ${errors.subject ? 'error' : ''}`}
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            aria-invalid={Boolean(errors.subject)}
            aria-describedby={errors.subject ? 'cnt-subject-err' : undefined}
            maxLength={150}
            required
          />
          {errors.subject && (
            <span id="cnt-subject-err" className="form-error-msg" role="alert">
              {errors.subject}
            </span>
          )}
        </div>

        <div className="form-group school-form-full">
          <label htmlFor="cnt-message" className="form-label">
            Your Message <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="cnt-message"
            name="message"
            rows={4}
            className={`form-textarea ${errors.message ? 'error' : ''}`}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? 'cnt-message-err' : undefined}
            maxLength={2000}
            required
          />
          {errors.message && (
            <span id="cnt-message-err" className="form-error-msg" role="alert">
              {errors.message}
            </span>
          )}
        </div>
      </div>

      <TurnstileWidget
        onToken={setTurnstileToken}
        onExpire={() => setTurnstileToken('')}
        resetCounter={turnstileReset}
      />

      <button type="submit" className="btn btn-primary" disabled={submitting}>
        {submitting ? 'Sending Message...' : 'Send Message'}
      </button>
    </form>
  );
}
