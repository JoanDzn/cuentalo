// Crop image/video to centered 320x320 square and compress as lightweight JPEG (~15-30 KB)
export function compressAvatarToDataUrl(source: HTMLImageElement | HTMLVideoElement): string {
  const size = 320;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo procesar la imagen.');

  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const minSide = Math.min(srcW, srcH);
  const sx = (srcW - minSide) / 2;
  const sy = (srcH - minSide) / 2;

  ctx.drawImage(source, sx, sy, minSide, minSide, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.82);
}
