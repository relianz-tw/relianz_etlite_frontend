import { compressToJpegFile } from '@/lib/imageToJpeg';

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'heic', 'heif'];

/** HEIC 常拿到空的 file.type，圖片一律以副檔名判斷 */
export function isImageFile(file: File): boolean {
  return IMAGE_EXTENSIONS.includes(file.name.split('.').pop()?.toLowerCase() ?? '');
}

// 同一個檔案會同時拿去辨識和存檔，記住壓縮結果，避免壓兩次
const prepared = new WeakMap<File, Promise<File>>();

/** 登記文件實際送出的檔案：圖片壓縮成 JPG，PDF 原樣 */
export function toUploadFile(file: File): Promise<File> {
  if (!isImageFile(file)) return Promise.resolve(file);
  const cached = prepared.get(file);
  if (cached) return cached;
  const result = compressToJpegFile(file);
  prepared.set(file, result);
  return result;
}
