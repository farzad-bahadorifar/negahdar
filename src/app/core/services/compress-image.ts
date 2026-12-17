export async function compressImage(file: Blob) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw Error('پردازش تصویر ممکن نیست');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }
  let url = canvas.toDataURL('image/webp', 0.75);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.75);
  const dataBase64 = url.split(',')[1];
  const mimeType = url.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  return { mimeType, dataBase64, sizeBytes: atob(dataBase64).length } as const;
}
