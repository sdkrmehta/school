import { useEffect, useRef } from 'react';

interface TurnstileWidgetProps {
  siteKey?: string;
  action?: string;
  devBypass?: boolean;
  onToken: (token: string) => void;
  onExpire?: () => void;
  resetCounter?: number;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          action?: string;
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const BUILD_TIME_SITE_KEY = import.meta.env.PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY || '';

export default function TurnstileWidget({
  siteKey,
  action,
  devBypass = false,
  onToken,
  onExpire,
  resetCounter = 0,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const effectiveSiteKey = (siteKey || BUILD_TIME_SITE_KEY).trim();

  useEffect(() => {
    if (!effectiveSiteKey) return;

    const renderWidget = () => {
      if (!containerRef.current || !window.turnstile || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: effectiveSiteKey,
        ...(action ? { action } : {}),
        theme: 'light',
        callback: (token: string) => onToken(token),
        'expired-callback': () => {
          onToken('');
          onExpire?.();
        },
        'error-callback': () => {
          onToken('');
        },
      });
    };

    if (window.turnstile) {
      renderWidget();
      return () => {
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]'
    );

    if (existingScript) {
      existingScript.addEventListener('load', renderWidget);
      return () => {
        existingScript.removeEventListener('load', renderWidget);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.addEventListener('load', renderWidget);
    document.head.appendChild(script);

    return () => {
      script.removeEventListener('load', renderWidget);
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [effectiveSiteKey, action]);

  useEffect(() => {
    if (!effectiveSiteKey || resetCounter === 0) return;
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [effectiveSiteKey, resetCounter]);

  if (!effectiveSiteKey) {
    if (devBypass) {
      return (
        <p
          role="status"
          style={{
            fontSize: '0.85rem',
            color: 'var(--color-text-muted, #334155)',
            margin: '0.75rem 0',
          }}
        >
          Development CAPTCHA bypass mode active.
        </p>
      );
    }
    return (
      <p
        role="status"
        style={{
          fontSize: '0.85rem',
          color: '#991b1b',
          margin: '0.75rem 0',
        }}
      >
        Security verification widget is unavailable until Cloudflare Turnstile is configured.
      </p>
    );
  }

  return (
    <div style={{ margin: '0.75rem 0' }}>
      <div ref={containerRef} aria-label="Human verification widget" />
    </div>
  );
}
