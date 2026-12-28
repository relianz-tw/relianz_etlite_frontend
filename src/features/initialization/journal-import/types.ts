/**
 * 存進開帳草稿的日記帳匯入進度：只放「目前在哪一步＋批次參照」。
 * 傳票（可能數十萬列）、欄位對應、補正、科目選擇都由後端批次保存（見 @/api/journalImport），
 * 換裝置或重新整理後靠 batchId 向後端還原，草稿裡不放這些資料。
 */
export interface JournalImportDraft {
  stage: 'upload' | 'review' | 'confirm';
  batchId: string | null;
}

export const EMPTY_JOURNAL_IMPORT_DRAFT: JournalImportDraft = {
  stage: 'upload',
  batchId: null,
};
