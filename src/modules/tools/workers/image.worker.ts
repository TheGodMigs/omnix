import {
  IMAGE_FORMATS,
  fitWithin,
  type ConvertRequest,
  type ConvertResult,
} from '../engines/image';
import { serveWorker } from './client';

serveWorker({
  convert: async (request: ConvertRequest): Promise<ConvertResult> => {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(new Blob([request.bytes], { type: request.type }), {
        imageOrientation: 'from-image',
      });
    } catch {
      throw new Error(
        'This image couldn’t be read. It may be damaged or in an unsupported format.',
      );
    }
    const size = fitWithin(bitmap.width, bitmap.height, request.maxWidth, request.maxHeight);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing isn’t available in this browser.');
    const format = IMAGE_FORMATS[request.format];
    if (request.format === 'jpeg') {
      // JPEG has no transparency: flatten onto white instead of black.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size.width, size.height);
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    const blob = await canvas.convertToBlob({
      type: format.mime,
      quality: format.lossy ? request.quality : undefined,
    });
    if (blob.type !== format.mime) {
      throw new Error(`This browser can’t create ${format.label} images. Choose another format.`);
    }
    return { bytes: await blob.arrayBuffer(), ...size };
  },
});
