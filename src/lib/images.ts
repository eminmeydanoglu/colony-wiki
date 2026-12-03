'use client';

// Shrink big photos in the browser before upload: at most 2000 px on the long side and about 1.5 MB.

const MAX_SIDE = 2000;
const TARGET = 1.5 * 1024 * 1024;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Resim okunamadı'));
    };
    img.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareImage(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error('Yalnız PNG, JPEG, GIF ya da WebP.');
  if (file.type === 'image/gif') {
    if (file.size > 4 * 1024 * 1024) throw new Error('GIF 4 MB’den büyük.');
    return file;
  }
  const img = await loadImage(file);
  const side = Math.max(img.naturalWidth, img.naturalHeight);
  if (side <= MAX_SIDE && file.size <= TARGET) return file;
  const scale = Math.min(1, MAX_SIDE / side);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  for (const q of [0.86, 0.78, 0.68, 0.56]) {
    let blob = await toBlob(canvas, 'image/webp', q);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', q);
    if (blob && (blob.size <= TARGET || q === 0.56)) {
      if (blob.size > 4 * 1024 * 1024) throw new Error('Resim küçültülemedi (4 MB üstü).');
      return blob;
    }
  }
  throw new Error('Resim küçültülemedi.');
}
