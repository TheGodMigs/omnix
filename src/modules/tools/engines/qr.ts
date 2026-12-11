import QRCode from 'qrcode';
import { z } from 'zod';

export const QR_KINDS = ['url', 'text', 'wifi', 'contact'] as const;
export type QrKind = (typeof QR_KINDS)[number];
export type ErrorCorrection = 'L' | 'M' | 'Q' | 'H';

/** Escapes the characters the Wi-Fi QR format reserves: \ ; , : " */
export function escapeWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** Escapes vCard 3.0 text values. */
export function escapeVcard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

const url = z
  .string()
  .trim()
  .min(1, 'Enter a link.')
  .max(2000)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Enter a full link starting with https://');

export type QrFields = {
  url?: string;
  text?: string;
  ssid?: string;
  password?: string;
  security?: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
  name?: string;
  phone?: string;
  email?: string;
  organization?: string;
};

/** Builds the encoded string for each QR kind, or throws with a readable message. */
export function buildQrPayload(kind: QrKind, fields: QrFields): string {
  switch (kind) {
    case 'url': {
      const result = url.safeParse(fields.url ?? '');
      if (!result.success)
        throw new Error(result.error.issues[0]?.message ?? 'Enter a valid link.');
      return result.data;
    }
    case 'text': {
      const value = (fields.text ?? '').trim();
      if (!value) throw new Error('Enter some text.');
      if (value.length > 1500)
        throw new Error('Keep text under 1,500 characters so the code stays scannable.');
      return value;
    }
    case 'wifi': {
      const ssid = (fields.ssid ?? '').trim();
      if (!ssid) throw new Error('Enter the network name.');
      const security = fields.security ?? 'WPA';
      const password = fields.password ?? '';
      if (security !== 'nopass' && !password) throw new Error('Enter the network password.');
      const parts = [`T:${security}`, `S:${escapeWifi(ssid)}`];
      if (security !== 'nopass') parts.push(`P:${escapeWifi(password)}`);
      if (fields.hidden) parts.push('H:true');
      return `WIFI:${parts.join(';')};;`;
    }
    case 'contact': {
      const name = (fields.name ?? '').trim();
      if (!name) throw new Error('Enter a name.');
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeVcard(name)}`];
      if (fields.organization?.trim()) lines.push(`ORG:${escapeVcard(fields.organization.trim())}`);
      if (fields.phone?.trim()) lines.push(`TEL:${escapeVcard(fields.phone.trim())}`);
      if (fields.email?.trim()) lines.push(`EMAIL:${escapeVcard(fields.email.trim())}`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }
  }
}

export async function qrToSvg(payload: string, errorCorrection: ErrorCorrection): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    errorCorrectionLevel: errorCorrection,
    margin: 2,
  });
}

export async function qrToPngDataUrl(
  payload: string,
  errorCorrection: ErrorCorrection,
): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: errorCorrection,
    margin: 2,
    width: 1024,
  });
}

/** Decodes a base64 data URL into a Blob without a network fetch (CSP-safe). */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64 = ''] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header ?? '')?.[1] ?? 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
