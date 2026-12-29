import type { TextSize } from '../text-size';

export interface User {
  id: string;
  isGM: boolean;
  /** An agent such as Claude (role `assistant`): never a sharing target. */
  isAssistant?: boolean;
  name: string;
  /** Unset when the row has none (a database before migration 042). */
  textSize?: TextSize;
  viewStats?: boolean;
  viewLocation?: boolean;
  viewAncestry?: boolean;
  viewBanner: boolean;
  viewName: boolean;
  viewTitle: boolean;
}
