function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadBitmapOrImage(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((bmp) => ({
      source: bmp,
      width: bmp.width,
      height: bmp.height,
      close: () => bmp.close?.()
    }));
  }
  return readFileAsDataUrl(file).then(
    (dataUrl) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () =>
          resolve({
            source: img,
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
            close: () => {}
          });
        img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
        img.src = dataUrl;
      })
  );
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to encode image.'));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeVariant(loaded, maxWidth, maxHeight, quality) {
  const scale = Math.min(1, maxWidth / loaded.width, maxHeight / loaded.height);
  const targetW = Math.max(1, Math.round(loaded.width * scale));
  const targetH = Math.max(1, Math.round(loaded.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { alpha: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(loaded.source, 0, 0, targetW, targetH);

  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  let format = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', Math.min(0.92, quality + 0.06));
    format = 'jpeg';
  }
  if (!blob) throw new Error('Image compression failed.');

  const dataUrl = await blobToDataUrl(blob);
  return { dataUrl, bytes: blob.size, format, mimeType: blob.type, width: targetW, height: targetH };
}

/**
 * Resize, strip EXIF/metadata via canvas redraw, and compress uploaded images to WebP
 * across full, preview, and thumbnail sizes. Falls back safely if browser decoding fails.
 */
export async function optimizeImageFile(file, kind = 'product') {
  if (!file) throw new Error('No file provided.');
  const baseName = String(file.name || 'image').replace(/\.[^.]+$/, '');

  try {
    const loaded = await loadBitmapOrImage(file);
    try {
      if (kind === 'banner') {
        const full = await encodeVariant(loaded, 1600, 720, 0.84);
        const preview = await encodeVariant(loaded, 800, 360, 0.78);
        const savedPercent = file.size > 0 ? Math.max(0, Math.round((1 - full.bytes / file.size) * 100)) : 0;
        return {
          filename: `${baseName}.${full.format === 'webp' ? 'webp' : 'jpg'}`,
          mimeType: full.mimeType,
          format: full.format,
          width: full.width,
          height: full.height,
          fullBase64: full.dataUrl,
          previewBase64: preview.dataUrl,
          thumbBase64: null,
          originalBytes: file.size,
          fullBytes: full.bytes,
          previewBytes: preview.bytes,
          thumbBytes: 0,
          savedPercent
        };
      }

      const full = await encodeVariant(loaded, 1200, 1200, 0.82);
      const preview = await encodeVariant(loaded, 480, 480, 0.76);
      const thumb = await encodeVariant(loaded, 280, 280, 0.72);
      const savedPercent = file.size > 0 ? Math.max(0, Math.round((1 - full.bytes / file.size) * 100)) : 0;

      return {
        filename: `${baseName}.${full.format === 'webp' ? 'webp' : 'jpg'}`,
        mimeType: full.mimeType,
        format: full.format,
        width: full.width,
        height: full.height,
        fullBase64: full.dataUrl,
        previewBase64: preview.dataUrl,
        thumbBase64: thumb.dataUrl,
        originalBytes: file.size,
        fullBytes: full.bytes,
        previewBytes: preview.bytes,
        thumbBytes: thumb.bytes,
        savedPercent
      };
    } finally {
      loaded.close();
    }
  } catch {
    const raw = await readFileAsDataUrl(file);
    return {
      filename: file.name || 'image.jpg',
      mimeType: file.type || 'image/jpeg',
      format: 'original',
      width: 0,
      height: 0,
      fullBase64: raw,
      previewBase64: null,
      thumbBase64: null,
      originalBytes: file.size,
      fullBytes: file.size,
      previewBytes: 0,
      thumbBytes: 0,
      savedPercent: 0
    };
  }
}

