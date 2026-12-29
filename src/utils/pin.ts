import { getSetting, setSetting } from '../db';

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash only if running on insecure non-localhost HTTP
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function isPinEnabled(): Promise<boolean> {
  const enabled = await getSetting('pinEnabled', 'false');
  const hash = await getSetting('pinHash', '');
  return enabled === 'true' && hash.length > 0;
}

export async function setupPin(pin: string): Promise<void> {
  const salt = generateSalt();
  const hash = await sha256Hex(`${salt}:${pin}`);
  await setSetting('pinSalt', salt);
  await setSetting('pinHash', hash);
  await setSetting('pinEnabled', 'true');
  await setSetting('autoLockOnBackground', 'true');
}

export async function verifyPin(pin: string): Promise<boolean> {
  const salt = await getSetting('pinSalt', '');
  const storedHash = await getSetting('pinHash', '');
  if (!storedHash) return true;
  const candidate = await sha256Hex(`${salt}:${pin}`);
  return candidate === storedHash;
}

export async function disablePin(): Promise<void> {
  await setSetting('pinEnabled', 'false');
  await setSetting('pinHash', '');
  await setSetting('pinSalt', '');
}
