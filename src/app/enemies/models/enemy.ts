import type { Stats } from '@the-eighth/stat-blocks';

import type { AccessControlledItem } from '../../core/models/access-controlled-item';

export type EnemyStatus = 'draft' | 'published';

/** An enemy type as players see it (the revealed_enemies view). */
export interface RevealedEnemy {
  id: string;
  name: string;
  category: string | null;
  image: string | null;
}

export interface Enemy extends AccessControlledItem {
  id: string;
  name: string;
  category: string | null;
  /** Public URL of the image, sized for display. */
  image: string | null;
  /** Image id of the cover, when one is set. */
  imageId?: string;
  /** The base of a variant; null for a base. */
  parentId: string | null;
  /** What is stored: the whole stat block, or a variant's overrides. */
  ownStats: Stats;
  /** The stat block to show and use: a variant's base merged with its overrides. */
  stats: Stats;
  /** Paths where a variant differs from its base (see diffStats); empty for a base. */
  differs: string[];
  status: EnemyStatus;
  owner: string | null;
  /** For the access indicator; the rows are in document_access. */
  collection: 'enemies';
  access: string[];
  base?: Pick<Enemy, 'id' | 'name' | 'stats'>;
  variants: Enemy[];
}

export type { RuleChoice } from '../../shared/models/rule-choice';
