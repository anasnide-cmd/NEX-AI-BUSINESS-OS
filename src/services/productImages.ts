import { app } from '@/lib/firebase';

/**
 * Product photos. The photo is shrunk in the browser (longest side 1000 px, JPEG) so store
 * pages stay fast on mobile data, then uploaded to Firebase Storage under
 * products/{uid}/... (see storage.rules). Firebase Storage is loaded only when needed.
 */
const MAX_SIDE = 1000;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process this image.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not compress this image.'))), 'image/jpeg', 0.82);
  });
}

export async function uploadProductImage(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('This image is too large. Please choose one under 15 MB.');
  const blob = await shrinkImage(file);
  const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
  const storage = getStorage(app);
  const path = `products/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, blob, { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000' });
  return getDownloadURL(fileRef);
}
