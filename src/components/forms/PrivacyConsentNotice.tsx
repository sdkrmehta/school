export const PRIVACY_NOTICE_VERSION = '2026-12-v1';

interface PrivacyConsentNoticeProps {
  idPrefix: string;
  purpose: string;
  requireGuardianConfirmation: boolean;
  consentAccepted: boolean;
  guardianConfirmed?: boolean;
  onConsentChange: (checked: boolean) => void;
  onGuardianChange?: (checked: boolean) => void;
  consentError?: string;
  guardianError?: string;
}

export default function PrivacyConsentNotice({
  idPrefix,
  purpose,
  requireGuardianConfirmation,
  consentAccepted,
  guardianConfirmed = false,
  onConsentChange,
  onGuardianChange,
  consentError,
  guardianError,
}: PrivacyConsentNoticeProps) {
  const consentId = `${idPrefix}-privacy-consent`;
  const guardianId = `${idPrefix}-guardian-confirm`;

  return (
    <div
      className="school-form-full"
      style={{
        marginTop: '1rem',
        marginBottom: '0.75rem',
        padding: '1rem 1.125rem',
        border: '1px solid var(--color-border, #cbd5e1)',
        borderRadius: '8px',
        backgroundColor: '#f8fafc',
      }}
      data-notice-version={PRIVACY_NOTICE_VERSION}
    >
      <p
        style={{
          margin: '0 0 0.65rem',
          fontSize: '0.875rem',
          lineHeight: 1.55,
          color: 'var(--color-text, #0f172a)',
        }}
      >
        <strong>Privacy Notice (Notice {PRIVACY_NOTICE_VERSION}):</strong> {purpose} Submitted
        contact and student details are encrypted in storage, never sold or used for marketing, and
        retained only for the enquiry lifecycle described in our{' '}
        <a href="/privacy-policy" style={{ color: '#0f3d73', textDecoration: 'underline' }}>
          Privacy Policy
        </a>
        .
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        <label
          htmlFor={consentId}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.55rem',
            cursor: 'pointer',
            fontSize: '0.9rem',
            color: 'var(--color-text, #0f172a)',
          }}
        >
          <input
            id={consentId}
            type="checkbox"
            checked={consentAccepted}
            onChange={(e) => onConsentChange(e.target.checked)}
            aria-invalid={Boolean(consentError)}
            aria-describedby={consentError ? `${consentId}-err` : undefined}
            style={{ marginTop: '0.2rem', flexShrink: 0 }}
            required
          />
          <span>
            I have read the Privacy Notice and consent to S.B. Public School processing my
            submitted information for this enquiry. <span aria-hidden="true">*</span>
          </span>
        </label>
        {consentError && (
          <span id={`${consentId}-err`} className="form-error-msg" role="alert">
            {consentError}
          </span>
        )}

        {requireGuardianConfirmation && onGuardianChange && (
          <>
            <label
              htmlFor={guardianId}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.55rem',
                cursor: 'pointer',
                fontSize: '0.9rem',
                color: 'var(--color-text, #0f172a)',
              }}
            >
              <input
                id={guardianId}
                type="checkbox"
                checked={guardianConfirmed}
                onChange={(e) => onGuardianChange(e.target.checked)}
                aria-invalid={Boolean(guardianError)}
                aria-describedby={guardianError ? `${guardianId}-err` : undefined}
                style={{ marginTop: '0.2rem', flexShrink: 0 }}
                required
              />
              <span>
                I confirm that I am the parent or lawful guardian of the child and give verifiable
                parental consent to submit their details for this school enquiry.{' '}
                <span aria-hidden="true">*</span>
              </span>
            </label>
            {guardianError && (
              <span id={`${guardianId}-err`} className="form-error-msg" role="alert">
                {guardianError}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
