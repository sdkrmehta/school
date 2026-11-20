import React, { useState } from 'react';

const GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Class I', 'Class II', 'Class III', 'Class IV', 'Class V',
  'Class VI', 'Class VII', 'Class VIII'
];

export default function AdmissionForm() {
  const [formData, setFormData] = useState({
    studentName: '',
    applyingForGrade: 'Nursery',
    academicYear: '2025-2026',
    parentName: '',
    relationship: 'Father',
    phone: '',
    email: '',
    isHostelRequired: false,
    isTransportRequired: false,
    previousSchool: '',
    comments: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [responseMsg, setResponseMsg] = useState('');
  const [refId, setRefId] = useState('');

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!formData.studentName.trim() || formData.studentName.trim().length < 2) {
      errs.studentName = 'Please enter student full name (minimum 2 characters).';
    }
    if (!formData.parentName.trim() || formData.parentName.trim().length < 2) {
      errs.parentName = 'Please enter parent or guardian name.';
    }
    const phoneClean = formData.phone.replace(/[\s-]/g, '');
    if (!/^[6-9]\d{9}$/.test(phoneClean)) {
      errs.phone = 'Please enter a valid 10-digit mobile number.';
    }
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
      if (errors[name]) {
        setErrors(prev => ({ ...prev, [name]: '' }));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setStatus('submitting');
    setResponseMsg('');

    try {
      const res = await fetch('/api/enquiries/admission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setStatus('success');
        setRefId(data.id || '');
        setResponseMsg('Your admission enquiry has been successfully registered. The school admissions office will contact you within 1-2 working days.');
        setFormData({
          studentName: '',
          applyingForGrade: 'Nursery',
          academicYear: '2025-2026',
          parentName: '',
          relationship: 'Father',
          phone: '',
          email: '',
          isHostelRequired: false,
          isTransportRequired: false,
          previousSchool: '',
          comments: '',
        });
      } else {
        setStatus('error');
        setResponseMsg(data.error || 'Failed to submit enquiry. Please verify your information and try again.');
      }
    } catch (err: any) {
      setStatus('error');
      setResponseMsg('Network connection error. Please try again or contact the admissions helpline directly.');
    }
  };

  return (
    <div className="admission-form-card">
      {status === 'success' ? (
        <div className="submission-success-banner" role="alert">
          <div className="success-icon">
            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <h3>Enquiry Submitted Successfully</h3>
          <p>{responseMsg}</p>
          {refId && <div className="ref-badge">Enquiry Reference ID: <strong>{refId.slice(0, 8).toUpperCase()}</strong></div>}
          <button
            type="button"
            className="btn btn-outline"
            style={{ marginTop: '1.5rem' }}
            onClick={() => setStatus('idle')}
          >
            Submit Another Enquiry
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="form-grid">
          {status === 'error' && (
            <div className="form-alert-error" role="alert">
              <strong>Submission Error:</strong> {responseMsg}
            </div>
          )}

          <div className="form-row form-row-2">
            <div className="form-group">
              <label htmlFor="studentName" className="form-label">
                Student Full Name <span className="required">*</span>
              </label>
              <input
                type="text"
                id="studentName"
                name="studentName"
                className={`form-input ${errors.studentName ? 'error' : ''}`}
                value={formData.studentName}
                onChange={handleChange}
                placeholder="e.g. Aarav Sharma"
                required
              />
              {errors.studentName && <span className="form-error-msg">{errors.studentName}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="applyingForGrade" className="form-label">
                Grade / Class Applying For <span className="required">*</span>
              </label>
              <select
                id="applyingForGrade"
                name="applyingForGrade"
                className="form-select"
                value={formData.applyingForGrade}
                onChange={handleChange}
                required
              >
                {GRADES.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row form-row-2">
            <div className="form-group">
              <label htmlFor="parentName" className="form-label">
                Parent / Guardian Name <span className="required">*</span>
              </label>
              <input
                type="text"
                id="parentName"
                name="parentName"
                className={`form-input ${errors.parentName ? 'error' : ''}`}
                value={formData.parentName}
                onChange={handleChange}
                placeholder="e.g. Ramesh Sharma"
                required
              />
              {errors.parentName && <span className="form-error-msg">{errors.parentName}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="relationship" className="form-label">
                Relationship with Student
              </label>
              <select
                id="relationship"
                name="relationship"
                className="form-select"
                value={formData.relationship}
                onChange={handleChange}
              >
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Guardian">Guardian</option>
              </select>
            </div>
          </div>

          <div className="form-row form-row-2">
            <div className="form-group">
              <label htmlFor="phone" className="form-label">
                Mobile Number <span className="required">*</span>
              </label>
              <input
                type="tel"
                id="phone"
                name="phone"
                className={`form-input ${errors.phone ? 'error' : ''}`}
                value={formData.phone}
                onChange={handleChange}
                placeholder="10-digit mobile number"
                maxLength={10}
                required
              />
              {errors.phone && <span className="form-error-msg">{errors.phone}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="email" className="form-label">
                Email Address <span className="required">*</span>
              </label>
              <input
                type="email"
                id="email"
                name="email"
                className={`form-input ${errors.email ? 'error' : ''}`}
                value={formData.email}
                onChange={handleChange}
                placeholder="name@example.com"
                required
              />
              {errors.email && <span className="form-error-msg">{errors.email}</span>}
            </div>
          </div>

          <div className="form-group mb-3">
            <label className="form-label mb-2">Campus Facilities Required (Optional)</label>
            <div className="facility-checkbox-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
              <label className="checkbox-card" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.85rem 1rem', background: '#FFFFFF', border: '1px solid var(--color-border, #E2E8F0)', borderRadius: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  name="isHostelRequired"
                  checked={formData.isHostelRequired}
                  onChange={handleChange}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <strong style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-primary, #16213E)' }}>Hostel Boarding Required</strong>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted, #64748B)' }}>Residential care and supervised study for outstation students.</span>
                </div>
              </label>

              <label className="checkbox-card" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.85rem 1rem', background: '#FFFFFF', border: '1px solid var(--color-border, #E2E8F0)', borderRadius: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  name="isTransportRequired"
                  checked={formData.isTransportRequired}
                  onChange={handleChange}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <strong style={{ display: 'block', fontSize: '0.9rem', color: 'var(--color-primary, #16213E)' }}>School Bus Transport Required</strong>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted, #64748B)' }}>Daily bus pickup & drop across Arki & Khunti routes.</span>
                </div>
              </label>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="comments" className="form-label">
              Additional Questions / Requirements (Optional)
            </label>
            <textarea
              id="comments"
              name="comments"
              className="form-textarea"
              rows={3}
              value={formData.comments}
              onChange={handleChange}
              placeholder="Any specific academic questions, previous schooling details, or visiting appointment request..."
            ></textarea>
          </div>

          <div className="form-footer">
            <p className="privacy-notice">
              🔒 <strong>Privacy Assurance:</strong> Student and guardian details are stored securely and used solely for S.B. Public School admission communications. We never share contact details with external third parties.
            </p>

            <button
              type="submit"
              className="btn btn-crimson btn-lg"
              disabled={status === 'submitting'}
              style={{ width: '100%' }}
            >
              {status === 'submitting' ? 'Registering Enquiry...' : 'Submit Admission Enquiry'}
            </button>
          </div>
        </form>
      )}

      <style>{`
        .admission-form-card {
          background-color: #FFFFFF;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-xl);
          padding: 2.25rem;
          box-shadow: var(--shadow-md);
        }
        .form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem;
        }
        .facility-checkboxes {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
          margin-bottom: 1.5rem;
        }
        .checkbox-card {
          display: flex;
          align-items: flex-start;
          gap: 0.75rem;
          padding: 1rem;
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-md);
          background-color: var(--color-warm-bg);
          cursor: pointer;
          transition: border-color 0.2s;
        }
        .checkbox-card:hover {
          border-color: var(--color-crimson);
        }
        .checkbox-card input {
          margin-top: 3px;
          accent-color: var(--color-crimson);
          width: 18px;
          height: 18px;
        }
        .checkbox-card strong {
          display: block;
          font-size: 0.88rem;
          color: var(--color-primary);
        }
        .checkbox-card span {
          display: block;
          font-size: 0.78rem;
          color: var(--color-text-secondary);
          margin-top: 2px;
          line-height: 1.35;
        }
        .form-alert-error {
          padding: 0.85rem 1.1rem;
          border-radius: var(--radius-md);
          background-color: #FEF2F2;
          border: 1px solid #FCA5A5;
          color: #B91C1C;
          margin-bottom: 1.25rem;
          font-size: 0.88rem;
        }
        .submission-success-banner {
          text-align: center;
          padding: 2.5rem 1rem;
        }
        .success-icon {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          background-color: #ECFDF5;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1.25rem;
        }
        .submission-success-banner h3 {
          font-size: 1.5rem;
          color: #065F46;
          margin-bottom: 0.75rem;
        }
        .submission-success-banner p {
          max-width: 500px;
          margin: 0 auto 1.5rem;
          color: var(--color-text-secondary);
        }
        .ref-badge {
          display: inline-block;
          padding: 0.5rem 1.25rem;
          background: #F1EFEA;
          border-radius: var(--radius-full);
          font-size: 0.85rem;
          color: var(--color-primary);
        }
        .privacy-notice {
          font-size: 0.78rem;
          color: var(--color-text-muted);
          line-height: 1.5;
          margin-bottom: 1.25rem;
        }
        @media (max-width: 768px) {
          .admission-form-card {
            padding: 1.5rem;
          }
          .form-row-2,
          .facility-checkboxes {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
