import type { PDFDocument } from 'pdf-lib';

/** 開啟要拆的 PDF；有密碼保護或損毀時拋出可直接顯示的錯誤 */
export async function openPdf(file: File): Promise<PDFDocument> {
  // pdf-lib 體積不小，使用時才載入
  const { PDFDocument: Pdf } = await import('pdf-lib');
  let pdf: PDFDocument;
  try {
    pdf = await Pdf.load(await file.arrayBuffer(), { ignoreEncryption: true });
  } catch {
    throw new Error('PDF 無法讀取，請確認檔案是否損壞');
  }
  // pdf-lib 不會解密，拆出來會是壞檔，所以直接擋下
  if (pdf.isEncrypted) throw new Error('這份 PDF 有密碼保護，請先解除保護再上傳');
  return pdf;
}

/** 取出指定頁（頁碼從 1 起）另存成一份新的 PDF */
export async function extractPages(source: PDFDocument, pages: number[], fileName: string): Promise<File> {
  const { PDFDocument: Pdf } = await import('pdf-lib');
  const target = await Pdf.create();
  const copied = await target.copyPages(source, pages.map(page => page - 1));
  copied.forEach(page => target.addPage(page));
  // 複製一份讓型別收斂成一般 ArrayBuffer（pdf-lib 的型別可能是共用記憶體，File 不收）
  return new File([new Uint8Array(await target.save())], fileName, { type: 'application/pdf' });
}
