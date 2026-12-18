const VAULT_STORAGE_KEY = 'shahvpn_encrypted_vault_v1';
const SETTINGS_STORAGE_KEY = 'shahvpn_preferences_v1';

interface EncryptedVaultEnvelope {
  version: number;
  salt: string;
  iv: string;
  cipherText: string;
  updatedAt: number;
  nodeCount: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function saveEncryptedVault(
  passphrase: string,
  payload: unknown,
  nodeCount: number
): Promise<EncryptedVaultEnvelope> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('رمز عبور خزانه باید حداقل ۴ کاراکتر باشد.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  const envelope: EncryptedVaultEnvelope = {
    version: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    cipherText: bytesToBase64(new Uint8Array(cipherBuffer)),
    updatedAt: Date.now(),
    nodeCount,
  };
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
  return envelope;
}

export async function loadEncryptedVault<T>(passphrase: string): Promise<T> {
  const raw = localStorage.getItem(VAULT_STORAGE_KEY);
  if (!raw) {
    throw new Error('هنوز خزانه‌ی رمزنگاری‌شده‌ای ذخیره نشده است.');
  }
  const envelope = JSON.parse(raw) as EncryptedVaultEnvelope;
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const cipherBytes = base64ToBytes(envelope.cipherText);
  const key = await deriveAesKey(passphrase, salt);
  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    return JSON.parse(decoded) as T;
  } catch {
    throw new Error('رمز عبور خزانه نادرست است یا داده‌ها تغییر کرده‌اند.');
  }
}

export function getVaultMetadata(): { exists: boolean; updatedAt: number | null; nodeCount: number } {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return { exists: false, updatedAt: null, nodeCount: 0 };
    const env = JSON.parse(raw) as EncryptedVaultEnvelope;
    return {
      exists: Boolean(env.cipherText),
      updatedAt: env.updatedAt ?? null,
      nodeCount: env.nodeCount ?? 0,
    };
  } catch {
    return { exists: false, updatedAt: null, nodeCount: 0 };
  }
}

export function wipeEncryptedVault(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
}

export function savePreferences(prefs: unknown): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function loadPreferences<T>(fallback: T): T {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}
