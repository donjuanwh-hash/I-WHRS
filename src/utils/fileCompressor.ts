/**
 * Utilities for client-side image compression and document attachment handling
 */

export interface AttachmentData {
  dataUrl: string;
  name: string;
  type: 'image' | 'pdf';
  size: number;
  mimeType: string;
}

const MAX_FIREBASE_DOC_ATTACHMENT_SIZE = 750 * 1024; // 750 KB safe limit for Firestore 1MB doc ceiling

/**
 * Compress an image file client-side using HTML5 Canvas to ensure fast sync and stay under Firestore limits.
 */
export async function processImageFile(
  file: File,
  maxWidth = 1200,
  maxHeight = 1200,
  quality = 0.75
): Promise<AttachmentData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format file gambar tidak valid'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            maxHeight = Math.round(maxHeight);
            width = Math.round((img.width * maxHeight) / img.height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Canvas rendering context tidak didukung'));
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Convert to WebP or JPEG
        const outputMime = file.type === 'image/png' && file.size < 300 * 1024 ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, quality);
        const approxSize = Math.round((dataUrl.length * 3) / 4);

        resolve({
          dataUrl,
          name: file.name,
          type: 'image',
          size: approxSize,
          mimeType: outputMime,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Process a PDF document file, verifying size limits for Firestore document storage.
 */
export async function processPdfFile(file: File): Promise<AttachmentData> {
  if (file.size > MAX_FIREBASE_DOC_ATTACHMENT_SIZE) {
    throw new Error(
      `Ukuran dokumen PDF (${Math.round(file.size / 1024)} KB) melebihi batas aman sinkronisasi cloud (${Math.round(
        MAX_FIREBASE_DOC_ATTACHMENT_SIZE / 1024
      )} KB). Silakan gunakan PDF yang lebih ringkas atau kompres file PDF Anda terlebih dahulu.`
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file PDF'));
    reader.onload = () => {
      resolve({
        dataUrl: reader.result as string,
        name: file.name,
        type: 'pdf',
        size: file.size,
        mimeType: 'application/pdf',
      });
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Format bytes into human readable format (e.g. 145 KB, 1.2 MB)
 */
export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
