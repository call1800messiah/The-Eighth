import { EnemySchema } from '../types';

/** The-eighth's DSA 4 schema, as migration 021 stores it in rules_config.enemy_schema. Specs only. */
export const dsa4: EnemySchema = {
  fields: [
    { key: 'mu', label: 'MU', type: 'number' },
    { key: 'kl', label: 'KL', type: 'number' },
    { key: 'in', label: 'IN', type: 'number' },
    { key: 'ch', label: 'CH', type: 'number' },
    { key: 'ff', label: 'FF', type: 'number' },
    { key: 'ge', label: 'GE', type: 'number' },
    { key: 'ko', label: 'KO', type: 'number' },
    { key: 'kk', label: 'KK', type: 'number' },
    { key: 'ini', label: 'INI', type: 'dice' },
    { key: 'lep', label: 'LE', type: 'number' },
    { key: 'aup', label: 'AU', type: 'number' },
    { key: 'asp', label: 'AE', type: 'number' },
    { key: 'rs', label: 'RS', type: 'number' },
    { key: 'mr', label: 'MR', type: 'number' },
    { key: 'gs', label: 'GS', type: 'text' },
    { key: 'size', label: 'Größenklasse', type: 'text' },
    {
      key: 'attacks', label: 'Angriffe', type: 'group', repeat: true, fields: [
        { key: 'name', label: 'Name', type: 'text' },
        { key: 'kind', label: 'Art', type: 'enum', values: ['nah', 'fern'] },
        { key: 'at', label: 'AT', type: 'number' },
        { key: 'pa', label: 'PA', type: 'number' },
        { key: 'tp', label: 'TP', type: 'dice' },
        { key: 'notes', label: 'Anmerkungen', type: 'text' },
      ],
    },
    { key: 'traits', label: 'Vor-/Nachteile', type: 'tags', categories: ['advantage', 'disadvantage'] },
    { key: 'feats', label: 'Sonderfertigkeiten', type: 'rule_refs', category: 'feat' },
    { key: 'skills', label: 'Talente', type: 'tags', categories: ['skill'] },
    { key: 'equipment', label: 'Ausrüstung', type: 'tags' },
    { key: 'special', label: 'Besonderheiten', type: 'markdown' },
    { key: 'source', label: 'Quelle', type: 'text' },
  ],
};
