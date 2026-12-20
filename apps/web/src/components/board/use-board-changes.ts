'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardResponse } from '@grace/contracts';
import { toast } from 'sonner';
import { NO_CHANGES, diffBoard, hasRowChanges, type BoardChanges } from '@/components/common/poll-change';

const FLASH_MS = 2600;
export const BOARD_TOAST_ID = 'board-revision';

/**
 * Turns background poll results into short-lived "recently changed" id sets and one passive toast per
 * observed revision change. It cannot say who changed the board, so the copy does not either.
 */
export function useBoardChanges() {
  const [changes, setChanges] = useState<BoardChanges>(NO_CHANGES);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onBackgroundUpdate = useCallback((previous: BoardResponse, next: BoardResponse) => {
    const diff = diffBoard(previous, next);
    if (diff.revisionChanged) {
      toast(`Board updated (planning version ${diff.revision}).`, { id: BOARD_TOAST_ID, description: 'Changed rows are highlighted.' });
    }
    if (!hasRowChanges(diff)) return;
    setChanges(diff);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setChanges(NO_CHANGES), FLASH_MS);
  }, []);

  return { changes, onBackgroundUpdate };
}
