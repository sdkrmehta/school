import { getEnvVar, isProductionRuntime } from '../lib/runtimeEnv';
import { isWeakSecretValue } from '../lib/configValidation';

export const ENCRYPTED_PREFIX = 'enc:v1:';
const DEV_FALLBACK_PII_MATERIAL = 'sb-public-school-dev-only-nonprod-pii-key-material-32bytes';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    const x = i < aBytes.length ? aBytes[i] : 0;
    const y = i < bBytes.length ? bBytes[i] : 0;
    diff |= x ^ y;
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(data));
  return bytesToHex(new Uint8Array(digest));
}

function getRawEncryptionSecret(): string {
  const configured = getEnvVar('PII_ENCRYPTION_KEY')?.trim();
  const sessionSecret = getEnvVar('SESSION_SECRET')?.trim();

  if (isProductionRuntime()) {
    if (!configured || isWeakSecretValue(configured)) {
      throw new Error(
        '[CryptoService] CRITICAL: Valid PII_ENCRYPTION_KEY (min 32 chars, non-placeholder) is required in production.'
      );
    }
    if (sessionSecret && configured === sessionSecret) {
      throw new Error(
        '[CryptoService] CRITICAL: PII_ENCRYPTION_KEY must be distinct from SESSION_SECRET.'
      );
    }
    return configured;
  }

  return configured && configured.length >= 16 ? configured : DEV_FALLBACK_PII_MATERIAL;
}

async function deriveDomainKeyBytes(secret: string, contextLabel: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', baseKey, toArrayBuffer(encoder.encode(contextLabel)));
  return new Uint8Array(signature);
}

async function getAesKey(): Promise<CryptoKey> {
  const rawSecret = getRawEncryptionSecret();
  const keyBytes = await deriveDomainKeyBytes(rawSecret, 'sb-school:aes-256-gcm:v1');
  return crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function getHmacIndexKey(domain = 'sb-school:pii-blind-index:v1'): Promise<CryptoKey> {
  const dedicatedIndexKey = getEnvVar('PII_INDEX_KEY')?.trim();
  const material =
    dedicatedIndexKey && (!isProductionRuntime() || !isWeakSecretValue(dedicatedIndexKey))
      ? dedicatedIndexKey
      : getRawEncryptionSecret();
  const derivedBytes = await deriveDomainKeyBytes(material, domain);
  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(derivedBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

export function isEncryptedValue(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(ENCRYPTED_PREFIX);
}

export async function encryptString(plaintext: string): Promise<string> {
  if (plaintext.startsWith(ENCRYPTED_PREFIX)) {
    return plaintext;
  }
  const aesKey = await getAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
    aesKey,
    toArrayBuffer(encoded)
  );
  return `${ENCRYPTED_PREFIX}${bytesToBase64Url(iv)}:${bytesToBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptString(value: string): Promise<string> {
  if (!value.startsWith(ENCRYPTED_PREFIX)) {
    // Preserve backward compatibility for pre-existing legacy plaintext rows
    return value;
  }

  const rest = value.slice(ENCRYPTED_PREFIX.length);
  const sep = rest.indexOf(':');
  if (sep <= 0) {
    throw new Error('[CryptoService] Malformed encrypted value envelope.');
  }

  const iv = base64UrlToBytes(rest.slice(0, sep));
  const ciphertext = base64UrlToBytes(rest.slice(sep + 1));
  const aesKey = await getAesKey();

  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
    aesKey,
    toArrayBuffer(ciphertext)
  );
  return new TextDecoder().decode(plainBuffer);
}

export async function encryptOptionalString(value: string | null | undefined): Promise<string | null> {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return encryptString(trimmed);
}

export async function decryptOptionalString(value: string | null | undefined): Promise<string | null> {
  if (value === null || value === undefined) return null;
  if (!value) return '';
  return decryptString(value);
}

export function normalizeForBlindIndex(
  value: string,
  kind: 'email' | 'phone' | 'text' = 'text'
): string {
  const trimmed = value.trim();
  if (kind === 'email') {
    return trimmed.toLowerCase();
  }
  if (kind === 'phone') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
      return digits.slice(2);
    }
    return digits;
  }
  return trimmed.toLowerCase().replace(/\s+/g, ' ');
}

export async function computeBlindIndex(
  value: string | null | undefined,
  kind: 'email' | 'phone' | 'text' = 'text'
): Promise<string | null> {
  if (!value || !value.trim()) return null;
  const normalized = normalizeForBlindIndex(value, kind);
  if (!normalized) return null;

  const key = await getHmacIndexKey(`sb-school:blind-index:${kind}:v1`);
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    toArrayBuffer(new TextEncoder().encode(normalized))
  );
  return bytesToHex(new Uint8Array(mac));
}

export async function hashIpForPrivacy(ip: string | null | undefined): Promise<string | null> {
  if (!ip || !ip.trim()) return null;
  const key = await getHmacIndexKey('sb-school:ip-pseudonym:v1');
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    toArrayBuffer(new TextEncoder().encode(ip.trim()))
  );
  return bytesToHex(new Uint8Array(mac)).slice(0, 32);
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(enc.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, toArrayBuffer(enc.encode(message)));
  return bytesToHex(new Uint8Array(sig));
}
