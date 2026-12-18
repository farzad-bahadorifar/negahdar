async function loadImageFallback(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('load failed'));
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImage(file: Blob, maxDimension = 1280) {
  const canvas = document.createElement('canvas');
  let bitmap: ImageBitmap | null = null;
  try {
    let source: CanvasImageSource;
    let width: number;
    let height: number;
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        const img = await loadImageFallback(file);
        source = img;
        width = img.naturalWidth || img.width;
        height = img.naturalHeight || img.height;
      }
    } else {
      const img = await loadImageFallback(file);
      source = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw Error('پردازش تصویر ممکن نیست');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap?.close();
  }
  let url = canvas.toDataURL('image/webp', 0.75);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.75);
  const dataBase64 = url.split(',')[1];
  const mimeType = url.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  return { mimeType, dataBase64, sizeBytes: atob(dataBase64).length } as const;
}

export async function compressAssetPhoto(file: Blob): Promise<string> {
  const { mimeType, dataBase64 } = await compressImage(file, 800);
  return `data:${mimeType};base64,${dataBase64}`;
}

export function assetPhotoSrc(photoBase64?: string): string {
  if (!photoBase64) return '';
  return photoBase64.startsWith('data:') ? photoBase64 : `data:image/jpeg;base64,${photoBase64}`;
}
