import { EnemySchema } from '../types';

/** The-eighth's DSA 4 schema, as migration 019 stores it in rules_config.enemy_schema. Specs only. */
export const dsa4: EnemySchema = {
  fields: [
    { key: 'ini', label: 'INI', type: 'dice' },
    { key: 'lep', label: 'LE', type: 'number' },
    { key: 'aup', label: 'AU', type: 'number' },
    { key: 'asp', label: 'AE', type: 'number', optional: true },
    { key: 'rs', label: 'RS', type: 'number' },
    { key: 'mr', label: 'MR', type: 'number' },
    { key: 'gs', label: 'GS', type: 'text' },
    { key: 'gw', label: 'GW', type: 'number', optional: true },
    { key: 'size', label: 'Größenklasse', type: 'text', optional: true },
    {
      key: 'attacks', label: 'Angriffe', type: 'group', repeat: true, fields: [
        { key: 'name', label: 'Name', type: 'text' },
        { key: 'kind', label: 'Art', type: 'enum', values: ['nah', 'fern'] },
        { key: 'at', label: 'AT', type: 'number' },
        { key: 'pa', label: 'PA', type: 'number', optional: true },
        { key: 'tp', label: 'TP', type: 'dice' },
        { key: 'notes', label: 'Anmerkungen', type: 'text', optional: true },
      ],
    },
    { key: 'feats', label: 'Sonderfertigkeiten', type: 'rule_refs', category: 'feat' },
    { key: 'vulnerabilities', label: 'Verwundbarkeiten', type: 'tags' },
    { key: 'resistances', label: 'Resistenzen', type: 'tags' },
    { key: 'special', label: 'Besonderheiten', type: 'markdown' },
    { key: 'source', label: 'Quelle', type: 'text' },
  ],
};
