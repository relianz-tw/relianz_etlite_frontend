'use client';

import { useRef, useState } from 'react';
import { deleteDraftFile, downloadDraftFile, uploadDraftFile } from '@/api/initializationDraft';
import { blobToFile } from '@/lib/blobToFile';
import { ApiError } from '@/lib/errors';
import { IDENTIFY_MAX_SIZE_MB } from '../reports';
import { useInitialization } from '../state/InitializationContext';
import { toUploadFile } from './registrationUpload';

/**
 * 登記文件的存檔：開帳期間可預覽、更換，開帳完成後由後端保留（每種留最新的一份）。
 * 開帳期間用 state.registrationFileIds 找檔案；草稿清掉後由後端的 docType 辨認是哪一份。
 */
export function useRegistrationFiles() {
  const { state, dispatch } = useInitialization();
  const stateRef = useRef(state);
  stateRef.current = state;
  const [errors, setErrors] = useState<Record<string, string>>({});
  // 這次進頁面後選的檔案：不必等存到雲端就能預覽；重新整理後才改從雲端下載
  const [localFiles, setLocalFiles] = useState<Record<string, File | undefined>>({});
  // 每份文件最後一次操作的序號：上傳途中又換檔或刪除時，先前那次的結果要作廢
  const latestRef = useRef<Record<string, number>>({});

  const begin = (docCode: string) => {
    const seq = (latestRef.current[docCode] ?? 0) + 1;
    latestRef.current[docCode] = seq;
    setErrors(prev => ({ ...prev, [docCode]: '' }));
    setLocalFiles(prev => ({ ...prev, [docCode]: undefined }));
    return seq;
  };
  // 換檔時刪不掉舊檔不影響使用者，開帳完成時後端只留最新的一份
  const discard = (fileId?: string) => {
    if (fileId) deleteDraftFile(fileId).catch(() => {});
  };

  const attach = async (docCode: string, original: File) => {
    const seq = begin(docCode);
    const previousId = stateRef.current.registrationFileIds[docCode];
    dispatch({ type: 'SET_REGISTRATION_FILE', payload: { docType: docCode, fileName: original.name } });
    try {
      const file = await toUploadFile(original);
      if (latestRef.current[docCode] === seq) setLocalFiles(prev => ({ ...prev, [docCode]: file }));
      if (file.size > IDENTIFY_MAX_SIZE_MB * 1024 * 1024) throw new Error(`檔案超過 ${IDENTIFY_MAX_SIZE_MB}MB`);
      const meta = await uploadDraftFile(file, 'REGISTRATION', undefined, docCode);
      if (latestRef.current[docCode] !== seq) discard(meta.fileId);
      else dispatch({ type: 'SET_REGISTRATION_FILE_ID', payload: { docType: docCode, fileId: meta.fileId } });
    } catch (error) {
      if (latestRef.current[docCode] === seq) {
        // 後端的存檔錯誤是儲存空間的技術說明，對使用者沒有幫助；前端自己擋下的（太大、讀不出來）才附原因
        const reason = error instanceof Error && !(error instanceof ApiError) ? `${error.message}，` : '';
        setErrors(prev => ({ ...prev, [docCode]: `${reason}這份檔案沒有存到雲端，請重新上傳` }));
      }
    } finally {
      discard(previousId);
    }
  };

  const remove = (docCode: string) => {
    begin(docCode);
    discard(stateRef.current.registrationFileIds[docCode]);
    dispatch({ type: 'SET_REGISTRATION_FILE', payload: { docType: docCode, fileName: null } });
  };

  const canPreview = (docCode: string) => !!localFiles[docCode] || !!state.registrationFileIds[docCode];

  const open = async (docCode: string): Promise<File> => {
    const local = localFiles[docCode];
    if (local) return local;
    const { registrationFileIds, registrationFiles } = stateRef.current;
    const blob = await downloadDraftFile(registrationFileIds[docCode]);
    // 圖片存的是壓縮後的 JPG，檔名仍是使用者原本的，類型以後端回傳為準
    const file = blobToFile(blob, registrationFiles[docCode]);
    return blob.type.startsWith('image/') ? new File([blob], file.name, { type: blob.type }) : file;
  };

  return { attach, remove, canPreview, open, errorOf: (docCode: string) => errors[docCode] ?? '' };
}
