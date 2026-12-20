'use client';

import { useEffect } from 'react';

/**
 * Remember the element that had focus when this component mounted (the control that opened a dialog)
 * and give focus back to it when the component unmounts. Dialog forms unmount as soon as they close,
 * so the dialog library cannot do this itself.
 */
export function useReturnFocus(): void {
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
}
