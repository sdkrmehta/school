import React, { useState } from 'react';

export default function ContactForm() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [responseMsg, setResponseMsg] = useState('');

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!formData.fullName.trim() || formData.fullName.trim().length < 2) {
      errs.fullName = 'Please enter your full name.';
    }
    const phoneClean = formData.phone.replace(/[\s-]/g, '');
    if (!/^[6-9]\d{9}$/.test(phoneClean)) {
      errs.phone = 'Please enter a valid 10-digit mobile number.';
    }
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!formData.subject.trim() || formData.subject.trim().length < 3) {
      errs.subject = 'Subject is required.';
    }
    if (!formData.message.trim() || formData.message.trim().length < 10) {
      errs.message = 'Message must be at least 10 characters long.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setStatus('submitting');
    setResponseMsg('');

    try {
      const res = await fetch('/api/enquiries/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setStatus('success');
        setResponseMsg('Thank you for contacting S.B. Public School. Your message has been received and our office team will respond shortly.');
        setFormData({ fullName: '', email: '', phone: '', subject: '', message: '' });
      } else {
        setStatus('error');
        setResponseMsg(data.error || 'Failed to send message. Please try again.');
      }
    } catch (err) {
      setStatus('error');
      setResponseMsg('Network connection error. Please try again later.');
    }
  };

  return (
    <div className="contact-form-container">
      {status === 'success' ? (
        <div className="contact-success-banner">
          <div className="success-icon">✓</div>
          <h3>Message Sent Successfully</h3>
          <p>{responseMsg}</p>
          <button type="button" className="btn btn-primary" onClick={() => setStatus('idle')}>
            Send Another Message
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {status === 'error' && <div className="form-alert-error">{responseMsg}</div>}

          <div className="form-group">
            <label htmlFor="contactFullName" className="form-label">
              Full Name <span className="required">*</span>
            </label>
            <input
              type="text"
              id="contactFullName"
              name="fullName"
              className={`form-input ${errors.fullName ? 'error' : ''}`}
              value={formData.fullName}
              onChange={handleChange}
              placeholder="e.g. Anand Kumar"
              required
            />
            {errors.fullName && <span className="form-error-msg">{errors.fullName}</span>}
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="contactPhone" className="form-label">
                Mobile Number <span className="required">*</span>
              </label>
              <input
                type="tel"
                id="contactPhone"
                name="phone"
                className={`form-input ${errors.phone ? 'error' : ''}`}
                value={formData.phone}
                onChange={handleChange}
                placeholder="10-digit mobile"
                maxLength={10}
                required
              />
              {errors.phone && <span className="form-error-msg">{errors.phone}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="contactEmail" className="form-label">
                Email Address <span className="required">*</span>
              </label>
              <input
                type="email"
                id="contactEmail"
                name="email"
                className={`form-input ${errors.email ? 'error' : ''}`}
                value={formData.email}
                onChange={handleChange}
                placeholder="name@domain.com"
                required
              />
              {errors.email && <span className="form-error-msg">{errors.email}</span>}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="contactSubject" className="form-label">
              Subject <span className="required">*</span>
            </label>
            <input
              type="text"
              id="contactSubject"
              name="subject"
              className={`form-input ${errors.subject ? 'error' : ''}`}
              value={formData.subject}
              onChange={handleChange}
              placeholder="e.g. Admission Enquiry, Campus Visit, Document Verification"
              required
            />
            {errors.subject && <span className="form-error-msg">{errors.subject}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="contactMessage" className="form-label">
              Message <span className="required">*</span>
            </label>
            <textarea
              id="contactMessage"
              name="message"
              className={`form-textarea ${errors.message ? 'error' : ''}`}
              rows={4}
              value={formData.message}
              onChange={handleChange}
              placeholder="How can we assist you?"
              required
            ></textarea>
            {errors.message && <span className="form-error-msg">{errors.message}</span>}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%' }}
            disabled={status === 'submitting'}
          >
            {status === 'submitting' ? 'Sending Message...' : 'Send Message to School Office'}
          </button>
        </form>
      )}

      <style>{`
        .contact-form-container {
          background-color: #FFFFFF;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-xl);
          padding: 2.25rem;
          box-shadow: var(--shadow-sm);
        }
        .form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem;
        }
        .form-alert-error {
          padding: 0.75rem 1rem;
          border-radius: var(--radius-md);
          background-color: #FEF2F2;
          border: 1px solid #FCA5A5;
          color: #B91C1C;
          margin-bottom: 1.25rem;
          font-size: 0.88rem;
        }
        .contact-success-banner {
          text-align: center;
          padding: 2.5rem 1rem;
        }
        .success-icon {
          width: 56px;
          height: 56px;
          border-radius: 50%;
          background-color: #ECFDF5;
          color: #059669;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.8rem;
          margin: 0 auto 1.2rem;
          font-weight: bold;
        }
        @media (max-width: 640px) {
          .contact-form-container {
            padding: 1.5rem;
          }
          .form-row-2 {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
