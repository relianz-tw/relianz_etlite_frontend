import { COMPANY_UUID } from '@/api/config';
import { getCurrentBatch } from '@/api/journalImport';
import { EMPTY_JOURNAL_IMPORT_DRAFT, type JournalImportDraft } from '@/features/initialization/journal-import/types';

/**
 * 日記帳頁的匯入進度：只記目前在哪一步與批次編號，內容都在後端。
 * 記在瀏覽器是為了記得停在哪一步；換裝置時由 resumeImportProgress 向後端查進行中的批次。
 * 依公司分開，切換公司不會接錯。
 */
const STORAGE_KEY = `easytax-journal-import:${COMPANY_UUID}`;

function loadImportProgress(): JournalImportDraft {
  try {
    const saved: Partial<JournalImportDraft> | null = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!saved || typeof saved.batchId !== 'string') return EMPTY_JOURNAL_IMPORT_DRAFT;
    const stage = saved.stage === 'review' || saved.stage === 'confirm' ? saved.stage : 'upload';
    return { batchId: saved.batchId, stage };
  } catch {
    return EMPTY_JOURNAL_IMPORT_DRAFT;
  }
}

export function saveImportProgress(progress: JournalImportDraft): void {
  try {
    if (progress.batchId) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 瀏覽器不允許儲存時只是重整後不能接續，不影響這次匯入
  }
}

/** 進頁面時要接續的進度：以後端進行中的批次為準，本機紀錄只用來回到原本那一步 */
export async function resumeImportProgress(): Promise<JournalImportDraft> {
  const local = loadImportProgress();
  try {
    const current = await getCurrentBatch();
    // 沒有進行中的批次時保留本機的：可能是離開期間在背景匯完了，要讓使用者看到完成畫面
    if (!current || current.status === 'IMPORTED' || current.batchId === local.batchId) return local;
    return { batchId: current.batchId, stage: current.status === 'ANALYZED' ? 'review' : 'upload' };
  } catch {
    // 查不到就用本機紀錄；真有進行中的批次，上傳時後端會擋下並帶回批次編號
    return local;
  }
}
