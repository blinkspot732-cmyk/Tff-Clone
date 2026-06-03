async function compressOnce(source: File | Blob, maxWidth: number, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(source);
    img.onload = () => {
      const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('No canvas context')); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => { if (blob) resolve(blob); else reject(new Error('Compression failed')); },
        'image/webp',
        quality,
      );
      URL.revokeObjectURL(url);
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = url;
  });
}

/**
 * Compress an image to WebP with a target of <500 KB.
 * Progressively reduces quality and dimensions until target is met.
 */
export async function compressImage(file: File, maxWidth = 1024, quality = 0.85): Promise<Blob> {
  const TARGET_KB = 500;
  let blob = await compressOnce(file, maxWidth, quality);
  if (blob.size <= TARGET_KB * 1024) return blob;

  // Reduce quality progressively
  for (const q of [0.75, 0.65, 0.55, 0.45]) {
    blob = await compressOnce(file, maxWidth, q);
    if (blob.size <= TARGET_KB * 1024) return blob;
  }

  // Also reduce dimensions
  let w = Math.min(maxWidth, 800);
  for (const q of [0.65, 0.55, 0.45, 0.35]) {
    w = Math.round(w * 0.8);
    blob = await compressOnce(file, w, q);
    if (blob.size <= TARGET_KB * 1024) return blob;
  }

  return blob; // Return best effort even if still over limit
}

/** Compress avatar to WebP < 200 KB */
export async function compressAvatar(file: File): Promise<Blob> {
  const TARGET_KB = 200;
  let blob = await compressOnce(file, 400, 0.9);
  if (blob.size <= TARGET_KB * 1024) return blob;
  for (const [w, q] of [[400, 0.75], [300, 0.65], [200, 0.55]] as [number, number][]) {
    blob = await compressOnce(file, w, q);
    if (blob.size <= TARGET_KB * 1024) return blob;
  }
  return blob;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function createObjectURL(blob: Blob): string {
  return URL.createObjectURL(blob);
}
