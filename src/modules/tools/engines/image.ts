export const IMAGE_FORMATS = {
  jpeg: { mime: 'image/jpeg', extension: 'jpg', label: 'JPEG', lossy: true },
  png: { mime: 'image/png', extension: 'png', label: 'PNG', lossy: false },
  webp: { mime: 'image/webp', extension: 'webp', label: 'WebP', lossy: true },
  avif: { mime: 'image/avif', extension: 'avif', label: 'AVIF', lossy: true },
} as const;

export type ImageFormat = keyof typeof IMAGE_FORMATS;

export const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
];

/** Scales to fit inside the box, keeping aspect ratio and never enlarging. */
export function fitWithin(
  width: number,
  height: number,
  maxWidth: number | null,
  maxHeight: number | null,
): { width: number; height: number } {
  const scale = Math.min(1, maxWidth ? maxWidth / width : 1, maxHeight ? maxHeight / height : 1);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export type ConvertRequest = {
  bytes: ArrayBuffer;
  type: string;
  format: ImageFormat;
  /** 0.1–1, used for lossy formats. */
  quality: number;
  maxWidth: number | null;
  maxHeight: number | null;
};

export type ConvertResult = { bytes: ArrayBuffer; width: number; height: number };
