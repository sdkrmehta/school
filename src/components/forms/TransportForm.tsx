import React, { useState } from 'react';

export default function TransportForm() {
  const [formData, setFormData] = useState({
    facilityType: 'TRANSPORT' as const,
    parentName: '',
    studentName: '',
    grade: 'Class I',
    phone: '',
    email: '',
    details: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [responseMsg, setResponseMsg] = useState('');

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!formData.parentName.trim()) errs.parentName = 'Parent name is required.';
    if (!formData.studentName.trim()) errs.studentName = 'Student name is required.';
    const phoneClean = formData.phone.replace(/[\s-]/g, '');
    if (!/^[6-9]\d{9}$/.test(phoneClean)) {
      errs.phone = 'Please enter a valid 10-digit mobile number.';
    }
    if (!formData.details.trim() || formData.details.trim().length < 5) {
      errs.details = 'Please specify pickup village, road junction, or landmark.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setStatus('submitting');
    try {
      const res = await fetch('/api/enquiries/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatus('success');
        setResponseMsg('Transport enquiry registered! The Transport Supervisor will verify bus route coverage for your location and contact you.');
        setFormData({ facilityType: 'TRANSPORT', parentName: '', studentName: '', grade: 'Class I', phone: '', email: '', details: '' });
      } else {
        setStatus('error');
        setResponseMsg(data.error || 'Failed to submit enquiry.');
      }
    } catch {
      setStatus('error');
      setResponseMsg('Connection error. Please try again or call the transport desk.');
    }
  };

  return (
    <div className="transport-form-card">
      {status === 'success' ? (
        <div className="success-box">
          <div className="icon">🚌</div>
          <h3>Transportation Enquiry Received</h3>
          <p>{responseMsg}</p>
          <button type="button" className="btn btn-primary" onClick={() => setStatus('idle')}>
            Submit Another Route Query
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          {status === 'error' && <div className="form-alert-error">{responseMsg}</div>}

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">Parent / Guardian Name *</label>
              <input
                type="text"
                className={`form-input ${errors.parentName ? 'error' : ''}`}
                value={formData.parentName}
                onChange={e => setFormData({ ...formData, parentName: e.target.value })}
                placeholder="Parent name"
                required
              />
              {errors.parentName && <span className="form-error-msg">{errors.parentName}</span>}
            </div>

            <div className="form-group">
              <label className="form-label">Student Name *</label>
              <input
                type="text"
                className={`form-input ${errors.studentName ? 'error' : ''}`}
                value={formData.studentName}
                onChange={e => setFormData({ ...formData, studentName: e.target.value })}
                placeholder="Student name"
                required
              />
              {errors.studentName && <span className="form-error-msg">{errors.studentName}</span>}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">Student Class / Grade *</label>
              <select
                className="form-select"
                value={formData.grade}
                onChange={e => setFormData({ ...formData, grade: e.target.value })}
              >
                {['Nursery', 'LKG', 'UKG', 'Class I', 'Class II', 'Class III', 'Class IV', 'Class V', 'Class VI', 'Class VII', 'Class VIII'].map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Contact Mobile Number *</label>
              <input
                type="tel"
                className={`form-input ${errors.phone ? 'error' : ''}`}
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                placeholder="10-digit mobile"
                maxLength={10}
                required
              />
              {errors.phone && <span className="form-error-msg">{errors.phone}</span>}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Requested Bus Stop, Village, or Nearest Landmark *</label>
            <textarea
              className={`form-textarea ${errors.details ? 'error' : ''}`}
              rows={3}
              value={formData.details}
              onChange={e => setFormData({ ...formData, details: e.target.value })}
              placeholder="e.g. Arki Main Chowk / Tamar Road More / Near Hospital; preferred morning boarding point..."
              required
            ></textarea>
            {errors.details && <span className="form-error-msg">{errors.details}</span>}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%' }}
            disabled={status === 'submitting'}
          >
            {status === 'submitting' ? 'Submitting Route Request...' : 'Check Route & Bus Availability'}
          </button>
        </form>
      )}

      <style>{`
        .transport-form-card {
          background: #FFFFFF;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-xl);
          padding: 2rem;
          box-shadow: var(--shadow-md);
        }
        .form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem;
        }
        .form-alert-error {
          padding: 0.75rem 1rem;
          background: #FEF2F2;
          color: #B91C1C;
          border-radius: var(--radius-md);
          margin-bottom: 1rem;
          font-size: 0.88rem;
        }
        .success-box {
          text-align: center;
          padding: 2.5rem 1rem;
        }
        .success-box .icon {
          font-size: 2.5rem;
          margin-bottom: 1rem;
        }
        @media (max-width: 640px) {
          .form-row-2 {
            grid-template-columns: 1fr;
          }
          .transport-form-card {
            padding: 1.25rem;
          }
        }
      `}</style>
    </div>
  );
}
