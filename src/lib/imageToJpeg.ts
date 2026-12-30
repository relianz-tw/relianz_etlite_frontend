import { loadImage } from '@/lib/imageCrop';

// 用無損品質：表格的細線被 JPEG 雜訊破壞後，後端的線偵測會失準
// （實測同一張照片 quality 0.92 只定位到 150 欄，quality 1.0 有 221 欄）
const JPEG_QUALITY = 1;

function getExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function toJpgName(name: string): string {
  return name.replace(/\.[^.]+$/, '') + '.jpg';
}

/** 壓縮用的設定：長邊 2500px 約等於 A4 以 210dpi 掃描，證件上的小字仍讀得清楚 */
const COMPRESS_MAX_EDGE = 2500;
const COMPRESS_QUALITY = 0.85;

/** 用 canvas 重新輸出成 JPG；maxEdge 有給時長邊超過才等比縮小，不放大 */
async function drawToJpegBlob(file: File, quality: number, maxEdge = Infinity): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context 建立失敗');
    // JPEG 不支援透明，先鋪白底，避免透明區域轉出來變黑
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('圖片轉檔輸出失敗');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function heicToJpegBlob(file: File): Promise<Blob> {
  // heic2any 載入時會存取 window，改在使用時動態載入，避免 SSR 報錯並減少首屏 bundle
  const { default: heic2any } = await import('heic2any');
  const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: JPEG_QUALITY });
  return Array.isArray(result) ? result[0] : result;
}

/**
 * 將使用者上傳的圖片統一轉成 JPG File：jpg 原檔回傳，png／heic／heif 轉檔。
 * 瀏覽器對 HEIC 常給空的 file.type，所以一律用副檔名判斷。
 * 失敗時拋出 Error（heic2any 本身 reject 的是 {code, message}，這裡統一包成 Error）。
 */
export async function toJpegFile(file: File): Promise<File> {
  const ext = getExtension(file.name);
  if (ext === 'jpg' || ext === 'jpeg') return file;

  try {
    const blob = ext === 'png' ? await drawToJpegBlob(file, JPEG_QUALITY) : await heicToJpegBlob(file);
    return new File([blob], toJpgName(file.name), { type: 'image/jpeg' });
  } catch (err) {
    const reason = err instanceof Error ? err.message : (err as { message?: string })?.message;
    throw new Error(reason ? `圖片轉檔失敗：${reason}` : '圖片轉檔失敗');
  }
}

/**
 * 上傳前壓縮圖片，一律輸出 JPG（png／heic 轉檔，jpg 也會重新壓縮）；jpg 壓完沒有變小就沿用原檔。
 * 只給不需要定位表格線的文件用（如登記文件）；申報書要偵測細線，維持用 toJpegFile 的無損轉檔。
 */
export async function compressToJpegFile(file: File): Promise<File> {
  const ext = getExtension(file.name);
  // 瀏覽器畫不出 HEIC，先轉成 JPG 再壓
  const source = ext === 'heic' || ext === 'heif' ? await toJpegFile(file) : file;
  try {
    const blob = await drawToJpegBlob(source, COMPRESS_QUALITY, COMPRESS_MAX_EDGE);
    if (ext !== 'png' && blob.size >= source.size) return source;
    return new File([blob], toJpgName(source.name), { type: 'image/jpeg' });
  } catch {
    // 圖片讀不出來時瀏覽器只給 Event、沒有原因可顯示
    throw new Error('圖片無法讀取，請確認檔案是否損壞');
  }
}
