import type { Notice } from '@/components/common/notice-banner';

/** Everything a board panel needs to run a command and report back. Panels never fetch on their own. */
export type ActionContext = {
  token: string;
  /** Name of the operation currently running, or null. Conflicting buttons are disabled while set. */
  busy: string | null;
  onBusy: (operation: string | null) => void;
  /** Re-read the board from the server. Always await this after a mutation or conflict. */
  refresh: () => Promise<void>;
  notify: (notice: Notice) => void;
  names: { point: (id: string) => string; shelter: (id: string) => string };
};
