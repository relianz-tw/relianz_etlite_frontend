'use client';

import { StepPageHeader } from '@/components/initialization/StepPageHeader';
import Button from '@/components/ui/Button';
import { useCallback, useEffect } from 'react';
import { useInitialization } from '../state/InitializationContext';
import { ImportStageContent, StageIndicator, useImportNavigation } from './JournalImportFlow';
import type { JournalImportDraft } from './types';
import { useJournalImport } from './useJournalImport';

/**
 * 開帳精靈「日記帳匯入」（可整步跳過）。
 * 三步：上傳與辨識 → 檢查結果 → 確認匯入；流程與畫面和日記帳頁的匯入共用（見 JournalImportFlow），這裡只管精靈外殼。
 */
export function JournalImportPage() {
  const { state, dispatch } = useInitialization();
  const save = useCallback((patch: Partial<JournalImportDraft>) => dispatch({ type: 'SET_JOURNAL_IMPORT', payload: patch }), [dispatch]);
  const controller = useJournalImport({ saved: state.journalImport, save });
  const { stageIndex, current, busy, nav } = useImportNavigation(controller, {
    onExit: () => dispatch({ type: 'PREV_STEP' }),
    onDone: () => dispatch({ type: 'NEXT_STEP' }),
    uploadHint: '請先上傳日記帳檔案，沒有日記帳可按右上角「跳過此步驟」',
  });

  // 子步驟切換時捲回頂部（外層的 initialization-client 只在精靈步驟變動時處理）
  useEffect(() => {
    const scroller = document.getElementById('initialization-scroll');
    if (scroller) scroller.scrollTop = 0;
  }, [stageIndex]);

  return (
    <>
      <StepPageHeader
        kicker='日記帳匯入'
        title={current.title}
        badges={['客戶填寫', '可跳過']}
        titleAction={
          <Button variant='ghost' size='sm' onClick={() => dispatch({ type: 'NEXT_STEP' })} disabled={busy}>
            跳過此步驟
          </Button>
        }
        nav={nav}
      >
        <p className='text-sm leading-relaxed text-neutral-mid'>{current.description}</p>
        <StageIndicator current={stageIndex} />
      </StepPageHeader>
      {/* 日記帳匯入緊接在銀行帳戶之後，上一步就是新增銀行帳戶的地方 */}
      <ImportStageContent
        controller={controller}
        onAddBankAccount={() => dispatch({ type: 'PREV_STEP' })}
        addBankAccountHint='會回到上一步，新增後按「下一步」回來，目前的進度都會保留。'
      />
    </>
  );
}
