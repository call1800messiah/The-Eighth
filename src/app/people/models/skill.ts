export interface Skill {
  attributeOne?: string;
  attributeTwo?: string;
  attributeThree?: string;
  /** The rule's category (rules.metadata.category), for grouping. */
  category?: string;
  /** BE of a combat technique, e.g. "BE-2". */
  encumbrance?: string;
  id: string
  name: string;
  value: number;
}
