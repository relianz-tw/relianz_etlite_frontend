/**
 * 台灣地址比對：判斷兩份文件上的地址是不是同一個地方。
 *
 * 直接比字串會一直誤報——同一個地址在不同文件上常寫成「十樓 / 10樓」「臺 / 台」「六段 / 6段」。
 * 所以先比郵遞區號（不同行政區就一定不是同一個地址），同區再比正規化後的字串。
 * 郵遞區號由 GET /ael/tool/postal 查得（見 @/api/postal），目前只回 3 碼，
 * 同區不同路會是同一碼，故不能只靠郵遞區號判斷。
 */

/** 中文數字字面值；地址裡的段／樓／號不會超過 99，故只處理到兩位數 */
const CN_DIGIT: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

/** 中文數字轉阿拉伯數字（1～99）：十→10、十五→15、二十→20、二十一→21 */
function cnToArabic(text: string): string {
  const tenIndex = text.indexOf('十');
  if (tenIndex === -1) return String(CN_DIGIT[text] ?? text);
  // 「十」在開頭時十位數是 1（十樓 = 10 樓）；在結尾時個位數是 0（二十樓 = 20 樓）
  const tens = tenIndex === 0 ? 1 : CN_DIGIT[text[tenIndex - 1]] ?? 1;
  const ones = tenIndex === text.length - 1 ? 0 : CN_DIGIT[text[tenIndex + 1]] ?? 0;
  return String(tens * 10 + ones);
}

/**
 * 正規化地址，讓寫法差異不影響比對：全形轉半形、臺→台、去開頭的郵遞區號、
 * 段巷弄號樓室前的中文數字轉阿拉伯數字、之→-、去掉所有空白。
 * 不處理「地下一樓／B1」這類非數字樓層寫法，那種情況會落到「不一致」由使用者自己確認。
 */
export function normalizeAddress(value: string): string {
  return value
    .trim()
    .replace(/[！-～]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/臺/g, '台')
    .replace(/^\d{3,6}/, '')
    .replace(/[一二三四五六七八九十]+(?=[段巷弄號樓室])/g, cnToArabic)
    .replace(/之/g, '-')
    .replace(/\s/g, '');
}

export interface AddressWithPostal {
  address: string;
  /** 郵遞區號查詢結果（@/api/postal） */
  postal: string;
  correct: boolean;
}

/** 兩個地址是否算同一個地方 */
export function isSameAddress(a: AddressWithPostal, b: AddressWithPostal): boolean {
  // 兩邊都查得到郵遞區號且不同碼：不同行政區，一定不是同一個地址
  if (a.correct && b.correct && a.postal !== b.postal) return false;
  return normalizeAddress(a.address) === normalizeAddress(b.address);
}
