import type { Notice } from './notice-banner';

/** What a command card needs from its page: the token, a way to re-read, and a way to report. */
export type PageActions = {
  token: string;
  /** Re-read the page data from the server. Always await this after a mutation or conflict. */
  refresh: () => Promise<void>;
  notify: (notice: Notice) => void;
};
