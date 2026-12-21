export interface AllowedAttribute {
  displayStyle: 'bar' | 'number';
  /** 'main' for the base attributes shown as tiles (MU … KK). */
  group?: 'main';
  name: string;
  order?: number;
  rollType?: 'attribute' | 'skill';
  shortCode: string;
}
