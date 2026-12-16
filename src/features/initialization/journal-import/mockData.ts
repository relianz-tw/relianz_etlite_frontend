import { PENDING_OPTION_ID, type DetectedColumn, type ImportVoucher, type JournalLine, type ParsedImport, type SubjectQuestion } from './types';

/**
 * TODO: 整份是假資料，後端匯入 API 上線後由 useJournalImport 改打 API，本檔連同呼叫處一起刪除。
 * 欄位格式照樣本檔（會計事務所匯出的日記帳 .xlsx）：
 *   年度、傳票號碼、序號、傳票種類、日期（民國 7 碼）、會計項目（只有代號，沒有名稱）、客戶供應商代號、
 *   摘要（「發票號碼 - 品名」）、借/貸（1 借、2 貸）、金額（正數）、憑證類別、列印註記、稅額。
 * 沒有「商業名稱」欄（公司名稱在檔名），借貸也不是兩個金額欄，所以欄位用途以「借/貸＋金額」為準。
 * 科目名稱是示意用的，正式版以官方科目清單（api/subjects.ts）依代號查名稱。
 */

/** 示意科目名稱（代號 → 名稱） */
export const MOCK_SUBJECT_NAMES: Record<string, string> = {
  '111201': '銀行存款 國泰內科 營運用',
  '111202': '銀行存款 中信定存',
  '1130': '應收帳款',
  '1290': '進項稅額',
  '2130': '應付帳款',
  '2290': '銷項稅額',
  '4100': '銷貨收入',
  '6310': '交通費',
  '6330': '油料費',
  '6350': '交際費',
  '6390': '雜項支出',
  '6420': '折舊',
  '1580': '累計折舊',
};

/** 銀行存款科目（子科目）代號：有這些科目的傳票歸為銀行交易 */
const BANK_CODES = new Set(['111201', '111202']);

/** 沒把握的科目，改用白話題問使用者（選項附對應科目，永遠有「待分類」） */
const QUESTIONS: SubjectQuestion[] = [
  {
    subjectCode: '6350',
    subjectName: '交際費',
    options: [
      { id: 'entertain', label: '客戶應酬、餽贈', hint: '對應科目：交際費', suggested: true },
      { id: 'meal', label: '員工餐點、聚餐', hint: '對應科目：伙食費' },
      { id: PENDING_OPTION_ID, label: '暫不確定，先歸入「待分類」', hint: '之後可於日記帳頁調整' },
    ],
  },
  {
    subjectCode: '6390',
    subjectName: '雜項支出',
    options: [
      { id: 'stationery', label: '辦公文具、耗材', hint: '對應科目：文具用品', suggested: true },
      { id: 'misc', label: '其他日常小額支出', hint: '對應科目：雜項費用' },
      { id: PENDING_OPTION_ID, label: '暫不確定，先歸入「待分類」', hint: '之後可於日記帳頁調整' },
    ],
  },
];

const COLUMNS: DetectedColumn[] = [
  { header: '年度', samples: ['115', '115', '115'], role: 'ignore' },
  { header: '傳票號碼', samples: ['11020001', '11070001', '11170001'], role: 'voucherNo' },
  { header: '序號', samples: ['', '', ''], role: 'ignore' },
  { header: '傳票種類', samples: ['3', '3', '3'], role: null },
  { header: '日期', samples: ['1151102', '1151107', '1151117'], role: 'date' },
  { header: '會計項目', samples: ['6310', '1290', '2130'], role: 'subject' },
  { header: '客戶供應商代號', samples: ['', '', ''], role: null },
  { header: '摘要', samples: ['GV71486878 - 停車費', 'HW42018607 - 停車費', 'HM71567406 - 九五無鉛汽油'], role: 'summary' },
  { header: '借/貸', samples: ['1', '1', '2'], role: 'drcr' },
  { header: '金額', samples: ['467', '23', '490'], role: 'amount' },
  { header: '憑證類別', samples: ['', '', ''], role: 'ignore' },
  { header: '列印註記', samples: ['N', 'N', 'N'], role: 'ignore' },
  { header: '稅額', samples: ['', '', ''], role: 'ignore' },
];

/** 固定種子的偽亂數，讓每次辨識的假資料一致（方便重現問題） */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const EXPENSE_NOTES = ['停車費', '九五無鉛汽油', '汽車臨停', '高鐵票'];

function buildVouchers(): ImportVoucher[] {
  const random = createRandom(20261214);
  const vouchers: ImportVoucher[] = [];
  const dayCounter = new Map<string, number>();
  const invoiceNo = () => `${String.fromCharCode(65 + Math.floor(random() * 26))}${String.fromCharCode(65 + Math.floor(random() * 26))}${String(Math.floor(random() * 1e8)).padStart(8, '0')}`;
  const line = (subjectCode: string, side: JournalLine['side'], amount: number, summary: string): JournalLine => ({ subjectCode, side, amount, summary });

  // 民國 114/07 – 115/12 共 18 個月，每月約 50 張；開帳基準日之前的會被排除（見 analyze 的期間判斷）
  for (let m = 0; m < 18; m++) {
    const year = 2025 + Math.floor((6 + m) / 12);
    const month = ((6 + m) % 12) + 1;
    for (let i = 0; i < 50; i++) {
      const day = 1 + Math.floor(random() * 28);
      const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const seq = (dayCounter.get(dateKey) ?? 0) + 1;
      dayCounter.set(dateKey, seq);
      const voucherNo = `${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}${String(seq).padStart(4, '0')}`;
      const roll = random();
      const inv = invoiceNo();
      let lines: JournalLine[];
      if (roll < 0.55) {
        const note = `${inv} - ${EXPENSE_NOTES[Math.floor(random() * EXPENSE_NOTES.length)]}`;
        const net = 20 + Math.floor(random() * 1500);
        const tax = Math.round(net * 0.05);
        lines = [line(roll < 0.3 ? '6310' : '6330', 'debit', net, note), line('1290', 'debit', tax, note), line('2130', 'credit', net + tax, note)];
      } else if (roll < 0.8) {
        const note = `${inv} - 影片拍攝剪接`;
        const total = 5000 + Math.floor(random() * 90000);
        const tax = Math.round((total / 1.05) * 0.05);
        lines = [line('1130', 'debit', total, note), line('2290', 'credit', tax, note), line('4100', 'credit', total - tax, note)];
      } else if (roll < 0.88) {
        const amount = 3000 + Math.floor(random() * 50000);
        const isReceipt = random() < 0.6;
        lines = isReceipt
          ? [line(random() < 0.7 ? '111201' : '111202', 'debit', amount, '客戶匯款'), line('1130', 'credit', amount, '客戶匯款')]
          : [line('2130', 'debit', amount, '付款給供應商'), line('111201', 'credit', amount, '付款給供應商')];
      } else if (roll < 0.94) {
        const note = `${inv} - ${random() < 0.5 ? '客戶餐敘' : '文具與雜物'}`;
        const net = 200 + Math.floor(random() * 4000);
        const tax = Math.round(net * 0.05);
        lines = [line(random() < 0.5 ? '6350' : '6390', 'debit', net, note), line('1290', 'debit', tax, note), line('2130', 'credit', net + tax, note)];
      } else {
        const amount = 1000 + Math.floor(random() * 9000);
        lines = [line('6420', 'debit', amount, '月折舊'), line('1580', 'credit', amount, '月折舊')];
      }
      vouchers.push({ voucherNo, date: dateKey, lines });
    }
  }

  // 刻意放入問題資料：每 37 張一張借貸不平衡、每 151 張缺日期，供畫面測試
  vouchers.forEach((v, idx) => {
    if (idx % 37 === 36) v.lines[v.lines.length - 1].amount += 100 + (idx % 5) * 450;
    else if (idx % 151 === 150) v.date = '';
  });
  return vouchers;
}

export function buildMockImport(fileName: string, fileSize: number): ParsedImport {
  const vouchers = buildVouchers();
  const usedCodes = new Set(vouchers.flatMap(v => v.lines.map(l => l.subjectCode)));
  const pendingCodes = new Set(QUESTIONS.map(q => q.subjectCode));
  const mb = fileSize / (1024 * 1024);
  return {
    fileName,
    fileSizeLabel: mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(fileSize / 1024))} KB`,
    columns: COLUMNS,
    vouchers,
    questions: QUESTIONS.filter(q => usedCodes.has(q.subjectCode)),
    autoMappedSubjectCount: [...usedCodes].filter(code => !pendingCodes.has(code)).length,
    bankSubjects: [...usedCodes].filter(code => BANK_CODES.has(code)).map(code => ({ code, name: MOCK_SUBJECT_NAMES[code] })),
  };
}

export { BANK_CODES };
