import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Reads and writes campaign entities as the assistant user. Every query goes
 * through PostgREST with that user's session, so RLS (migration 013) is what
 * actually enforces "drafts only"; the checks here exist to give Claude a
 * useful message instead of a bare policy violation.
 */

export const ENTITY_TYPES = ['person', 'place', 'quest', 'note', 'enemy'] as const;
export type EntityType = typeof ENTITY_TYPES[number];
/** What Claude can read: the entities, plus images (read-only, never mentioned). */
export const READ_TYPES = [...ENTITY_TYPES, 'image'] as const;
export type ReadType = typeof READ_TYPES[number];

/** Image kinds as stored (image_kind enum) and how the app calls them. */
export const IMAGE_KINDS = {
  scene: 'Szene', portrait: 'Porträt', banner: 'Banner', location: 'Ort', combat_map: 'Kampfkarte', icon: 'Symbol', other: 'Sonstiges',
} as const;

/** Tables image_links.entity_type points at, and the column that names a row. */
const LINKED_TABLES: Record<string, { table: string; name: string }> = {
  person: { table: 'people', name: 'name' },
  place: { table: 'places', name: 'name' },
  quest: { table: 'quests', name: 'name' },
  note: { table: 'notes', name: 'title' },
  enemy: { table: 'enemies', name: 'name' },
  achievement: { table: 'achievements', name: 'name' },
  historic_event: { table: 'historic_events', name: 'content' },
};
export type DraftType = Exclude<EntityType, 'note'>;

const TABLES: Record<EntityType, string> = {
  person: 'people',
  place: 'places',
  quest: 'quests',
  note: 'notes',
  enemy: 'enemies',
};

const PATHS: Record<EntityType, string> = {
  person: '/people/',
  place: '/places/',
  quest: '/quests/',
  note: '/notes?note=',
  enemy: '/enemies/',
};

/** Info box kinds as stored (info_type enum) and how the app labels them. */
export const INFO_TYPES = {
  appearance: 'Erscheinungsbild',
  background: 'Hintergrund',
  character: 'Charakter',
  goals: 'Ziele',
  reward: 'Belohnung',
  note: 'Notizen',
} as const;
export type InfoType = keyof typeof INFO_TYPES;
export type Infos = Partial<Record<InfoType, string>>;

export const PLACE_TYPES = {
  barony: 'Baronie', castle: 'Burg', city: 'Stadt', forest: 'Wald', fortifiedYard: 'Wehrhof',
  hamlet: 'Weiler', island: 'Insel', landmass: 'Landmasse', ocean: 'Gewässer', place: 'Ort',
  principality: 'Fürstentum', ship: 'Schiff', shire: 'Grafschaft', state: 'Staat', town: 'Dorf',
} as const;

export const QUEST_TYPES = {
  main: 'Hauptqueste', scene: 'Szene', sub: 'Subquest', task: 'Aufgabe',
} as const;

/** Relations link_entities understands, and what they write. */
export const RELATIONS = {
  located_in: 'person → place: where the person can usually be found',
  part_of: 'place → place or quest → quest: the parent (region, castle, main quest, …)',
  has_parent: 'person → person: the second person is a parent of the first',
  has_child: 'person → person: the second person is a child of the first',
  has_partner: 'person → person',
  has_sibling: 'person → person',
} as const;
export type Relation = keyof typeof RELATIONS;

const RELATIONSHIP_TYPES: Partial<Record<Relation, string>> = {
  has_parent: 'parents',
  has_child: 'children',
  has_partner: 'partners',
  has_sibling: 'siblings',
};

export interface PersonFields {
  name?: string;
  title?: string | null;
  race?: string | null;
  culture?: string | null;
  profession?: string | null;
  birth_day?: number | null;
  birth_precision?: string | null;
  death_day?: number | null;
  death_precision?: string | null;
  /** Old free text, cleared whenever the structured date is written. */
  birthday_legacy?: null;
  birthyear_legacy?: null;
  deathday_legacy?: null;
  height?: number | null;
}

export interface PlaceFields {
  name?: string;
  type?: keyof typeof PLACE_TYPES;
  inhabitants?: string | null;
}

export interface QuestFields {
  name?: string;
  type?: keyof typeof QUEST_TYPES;
  description?: string | null;
}

export type DraftFields = PersonFields | PlaceFields | QuestFields;

export interface SearchHit {
  type: ReadType;
  id: string;
  name: string;
  status: 'draft' | 'published';
  detail?: string;
  /** Ready to paste into a text field. Images have none: they cannot be mentioned. */
  mention?: string;
}

/** A failure Claude can act on; becomes an isError tool result. */
export class ToolError extends Error {}

const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const MENTION = new RegExp(`\\]\\(mention:(person|place|quest|note|enemy)\\/(${UUID})\\)`, 'g');

export function mentionLink(type: EntityType, id: string, name: string): string {
  return `[${name.replace(/\s+/g, ' ').trim().replace(/([\\[\]])/g, '\\$1')}](mention:${type}/${id})`;
}

/** A value inside a PostgREST or() filter: quoted, so commas and dots in it are literal. */
function orValue(value: string): string {
  return `"${value.replace(/["\\]/g, c => `\\${c}`)}"`;
}

/** Escapes LIKE wildcards so a search for "50%" means that. */
export function likePattern(text: string, anywhere = true): string {
  const escaped = text.replace(/[\\%_]/g, c => `\\${c}`);
  return anywhere ? `%${escaped}%` : escaped;
}

function snippet(text: string | null | undefined, length = 120): string | undefined {
  if (!text) return undefined;
  const plain = text
    .replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > length ? `${plain.slice(0, length - 1)}…` : plain;
}

/** German order; a null name (a rule hidden by RLS or gone) sorts last instead of throwing. */
export function compareNames(a: string | null, b: string | null): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return a.localeCompare(b, 'de');
}

/** Turns a database error into a message Claude can act on. Shared by every repository. */
export function failure(error: { code?: string; message: string }, action: string): never {
  if (error.code === '42501') {
    throw new ToolError(`${action}: not allowed. Claude can only create drafts and change its own drafts that a GM has not published yet.`);
  }
  if (error.code === '23503') {
    throw new ToolError(`${action}: a referenced entity does not exist, or another one still refers to it (e.g. an enemy with variants).`);
  }
  if (error.code === '22P02') {
    throw new ToolError(`${action}: an id is not a valid UUID.`);
  }
  if (error.code === '23514' || error.code === '22023') {
    // Check constraints and the database functions' own checks say what is wrong.
    throw new ToolError(`${action}: ${error.message}.`);
  }
  throw new Error(`${action}: ${error.message}`);
}

/** The id of the user the MCP server's session belongs to (the assistant). */
export async function sessionUserId(db: SupabaseClient): Promise<string> {
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new Error('No assistant session');
  return data.user.id;
}


export class EntityRepository {
  private userId: string | null = null;

  constructor(
    private db: () => Promise<SupabaseClient>,
    /** Public app origin, for links the GM can open. */
    private appUrl: URL,
  ) {}

  url(type: EntityType, id: string): string {
    return new URL(`${PATHS[type]}${id}`, this.appUrl).href;
  }

  get reviewUrl(): string {
    return new URL('/drafts', this.appUrl).href;
  }

  private async me(): Promise<string> {
    this.userId ??= await sessionUserId(await this.db());
    return this.userId;
  }

  // ── Reading ────────────────────────────────────────────────────────────

  /** Images only when asked for: a name search for a person should not bring every scene they are in. */
  async search(query: string, types: readonly ReadType[] = ENTITY_TYPES, limit = 10): Promise<SearchHit[]> {
    const text = query.trim();
    if (!text) throw new ToolError('Search text is empty.');
    let hits = await this.searchFor(text, types, limit);
    // "Alrik von Gareth" should still find "Alrik": fall back to single words.
    if (hits.length === 0) {
      const words = text.split(/\s+/).filter(word => word.length >= 3);
      if (words.length > 1) {
        const all = (await Promise.all(words.map(word => this.searchFor(word, types, limit)))).flat();
        hits = [...new Map(all.map(hit => [`${hit.type}/${hit.id}`, hit])).values()];
      }
    }
    return hits.slice(0, limit * types.length);
  }

  private async searchFor(text: string, types: readonly ReadType[], limit: number): Promise<SearchHit[]> {
    const db = await this.db();
    const pattern = likePattern(text);
    const results = await Promise.all(types.map(async (type): Promise<SearchHit[]> => {
      switch (type) {
        case 'person': {
          const { data, error } = await db.from('people').select('id, name, title, profession, status').ilike('name', pattern).order('name').limit(limit);
          if (error) failure(error, 'Searching people');
          return (data ?? []).map(row => ({
            type, id: row.id, name: row.name, status: row.status,
            detail: [row.title, row.profession].filter(Boolean).join(', ') || undefined,
            mention: mentionLink(type, row.id, row.name),
          }));
        }
        case 'place': {
          const { data, error } = await db.from('places').select('id, name, type, status').ilike('name', pattern).order('name').limit(limit);
          if (error) failure(error, 'Searching places');
          return (data ?? []).map(row => ({
            type, id: row.id, name: row.name, status: row.status,
            detail: PLACE_TYPES[row.type as keyof typeof PLACE_TYPES] ?? row.type,
            mention: mentionLink(type, row.id, row.name),
          }));
        }
        case 'quest': {
          const { data, error } = await db.from('quests').select('id, name, type, completed, status').ilike('name', pattern).order('name').limit(limit);
          if (error) failure(error, 'Searching quests');
          return (data ?? []).map(row => ({
            type, id: row.id, name: row.name, status: row.status,
            detail: `${QUEST_TYPES[row.type as keyof typeof QUEST_TYPES] ?? row.type}${row.completed ? ', abgeschlossen' : ''}`,
            mention: mentionLink(type, row.id, row.name),
          }));
        }
        case 'enemy': {
          const { data, error } = await db.from('enemies').select('id, name, category, parent_id, status').ilike('name', pattern).order('name').limit(limit);
          if (error) failure(error, 'Searching enemies');
          return (data ?? []).map(row => ({
            type, id: row.id, name: row.name, status: row.status,
            detail: [row.category, row.parent_id ? 'Variante' : null].filter(Boolean).join(', ') || undefined,
            mention: mentionLink(type, row.id, row.name),
          }));
        }
        case 'note': {
          const [byTitle, byContent] = await Promise.all([
            db.from('notes').select('id, title, content, category').ilike('title', pattern).limit(limit),
            db.from('notes').select('id, title, content, category').ilike('content', pattern).limit(limit),
          ]);
          if (byTitle.error) failure(byTitle.error, 'Searching notes');
          if (byContent.error) failure(byContent.error, 'Searching notes');
          const rows = [...new Map([...(byTitle.data ?? []), ...(byContent.data ?? [])].map(row => [row.id, row])).values()];
          return rows.slice(0, limit).map(row => {
            const name = row.title || snippet(row.content, 40) || 'Notiz';
            return {
              type, id: row.id, name, status: 'published' as const,
              detail: [row.category, snippet(row.content)].filter(Boolean).join(': ') || undefined,
              mention: mentionLink(type, row.id, name),
            };
          });
        }
        case 'image': {
          const { data, error } = await db.from('images').select('id, kind, caption, alt_text')
            .or(`caption.ilike.${orValue(pattern)},alt_text.ilike.${orValue(pattern)}`)
            .order('created_at').limit(limit);
          if (error) failure(error, 'Searching images');
          return (data ?? []).map(row => ({
            type, id: row.id, status: 'published' as const,
            name: snippet(row.caption, 80) || IMAGE_KINDS[row.kind as keyof typeof IMAGE_KINDS] || row.kind,
            detail: IMAGE_KINDS[row.kind as keyof typeof IMAGE_KINDS] ?? row.kind,
          }));
        }
      }
    }));
    return results.flat();
  }

  async get(type: ReadType, id: string): Promise<Record<string, unknown>> {
    if (type === 'image') return this.getImage(id);
    const db = await this.db();
    const { data: row, error } = await db.from(TABLES[type]).select('*').eq('id', id).maybeSingle();
    if (error) failure(error, `Reading ${type}`);
    if (!row) throw new ToolError(`No ${type} with id ${id}.`);

    const result: Record<string, unknown> = { type, ...pick(row, FIELDS[type]), url: this.url(type, id) };
    // Everything below needs only the row, so it runs side by side.
    const infos = type !== 'note' ? this.infos(type, id) : undefined;
    if (type !== 'note') {
      result['mention'] = mentionLink(type, id, row.name);
    } else {
      result['mention'] = mentionLink(type, id, row.title || snippet(row.content, 40) || 'Notiz');
    }

    const nameOf = async (table: string, refId: string | null) => {
      if (!refId) return null;
      const { data } = await db.from(table).select('id, name').eq('id', refId).maybeSingle();
      return data ? { id: data.id, name: data.name } : { id: refId, name: null };
    };

    if (type === 'person') {
      const [infoBoxes, location, { data: relationships }, sheet] = await Promise.all([
        infos,
        nameOf('places', row.location_id),
        db.from('person_relationships')
          .select('relationship_type, related:people!person_relationships_related_person_id_fkey(id, name)')
          .eq('person_id', id),
        this.sheet(id),
      ]);
      result['infos'] = infoBoxes;
      result['location'] = location;
      result['relationships'] = (relationships ?? []).map((rel: any) => ({ type: rel.relationship_type, ...rel.related }));
      Object.assign(result, sheet);
    }
    if (type === 'place') {
      const [infoBoxes, partOf, { data: children }, { data: residents }] = await Promise.all([
        infos,
        nameOf('places', row.parent_id),
        db.from('places').select('id, name').eq('parent_id', id).order('name'),
        db.from('people').select('id, name').eq('location_id', id).order('name'),
      ]);
      result['infos'] = infoBoxes;
      result['partOf'] = partOf;
      result['contains'] = children ?? [];
      result['people'] = residents ?? [];
    }
    if (type === 'quest') {
      const [infoBoxes, partOf, { data: subquests }] = await Promise.all([
        infos,
        nameOf('quests', row.parent_id),
        db.from('quests').select('id, name, completed').eq('parent_id', id).order('name'),
      ]);
      result['infos'] = infoBoxes;
      result['partOf'] = partOf;
      result['subquests'] = subquests ?? [];
    }
    return result;
  }

  /** An image with what it shows: its tags and display roles, named where the entity is readable. */
  private async getImage(id: string): Promise<Record<string, unknown>> {
    const db = await this.db();
    const { data: row, error } = await db.from('images')
      .select('id, kind, caption, alt_text, credit, width, height, in_game_day, in_game_precision, created_at, image_links(entity_type, entity_id, role)')
      .eq('id', id).maybeSingle();
    if (error) failure(error, 'Reading image');
    if (!row) throw new ToolError(`No image with id ${id}.`);

    const links = (row.image_links ?? []) as { entity_type: string; entity_id: string; role: string }[];
    const names = new Map<string, string>();
    await Promise.all(Object.entries(LINKED_TABLES).map(async ([type, { table, name }]) => {
      const ids = links.filter(link => link.entity_type === type).map(link => link.entity_id);
      if (ids.length === 0) return;
      const { data } = await db.from(table).select(`id, ${name}`).in('id', ids);
      for (const entity of (data ?? []) as unknown as Record<string, string>[]) {
        names.set(`${type}/${entity['id']}`, snippet(entity[name], 80) ?? '');
      }
    }));

    const { image_links: _links, ...fields } = row;
    return {
      type: 'image',
      ...fields,
      kind_label: IMAGE_KINDS[row.kind as keyof typeof IMAGE_KINDS] ?? row.kind,
      tags: links.map(link => ({ ...link, name: names.get(`${link.entity_type}/${link.entity_id}`) ?? null })),
    };
  }

  /** Tags, attributes and every capability of a person, with rule names, in one request. */
  private async sheet(id: string): Promise<Record<string, unknown>> {
    const leveled = ['advantages', 'disadvantages', 'feats'] as const;
    const valued = ['skills', 'spells', 'cantrips', 'liturgies'] as const;
    const select = [
      'person_tags(tag)',
      'person_attributes(type, current, max)',
      ...leveled.map(kind => `person_${kind}(level, details, rules(name))`),
      ...valued.map(kind => `person_${kind}(value, rules(name))`),
    ].join(', ');
    const { data, error } = await (await this.db()).from('people').select(select).eq('id', id).maybeSingle();
    if (error) failure(error, 'Reading the person sheet');
    const row = (data ?? {}) as Record<string, any[]>;

    const byName = (a: { name: string | null }, b: { name: string | null }) => compareNames(a.name, b.name);
    const sheet: Record<string, unknown> = {
      tags: (row['person_tags'] ?? []).map(t => t.tag).sort((a: string, b: string) => a.localeCompare(b, 'de')),
      attributes: Object.fromEntries((row['person_attributes'] ?? []).map(a => [a.type, { current: a.current, max: a.max }])),
    };
    for (const kind of leveled) {
      sheet[kind] = (row[`person_${kind}`] ?? []).map(entry => ({
        name: entry.rules?.name ?? null,
        ...(entry.level != null ? { level: entry.level } : {}),
        ...(entry.details != null ? { details: entry.details } : {}),
      })).sort(byName);
    }
    for (const kind of valued) {
      sheet[kind] = (row[`person_${kind}`] ?? []).map(entry => ({ name: entry.rules?.name ?? null, value: entry.value })).sort(byName);
    }
    return sheet;
  }

  private async infos(type: DraftType, id: string): Promise<Record<string, string>> {
    const { data, error } = await (await this.db()).from('info_boxes')
      .select('type, content').eq('entity_type', type).eq('entity_id', id).order('created_at');
    if (error) failure(error, 'Reading info boxes');
    const infos: Record<string, string> = {};
    for (const box of data ?? []) {
      infos[box.type] = infos[box.type] ? `${infos[box.type]}\n\n${box.content}` : box.content;
    }
    return infos;
  }

  /** Mentions pointing at entities that do not exist (typos, invented ids). */
  async unknownMentions(texts: (string | null | undefined)[]): Promise<string[]> {
    const refs = new Map<string, { type: EntityType; id: string }>();
    for (const text of texts) {
      for (const match of (text ?? '').matchAll(MENTION)) {
        refs.set(`${match[1]}/${match[2].toLowerCase()}`, { type: match[1] as EntityType, id: match[2].toLowerCase() });
      }
    }
    const db = await this.db();
    const unknown: string[] = [];
    for (const type of ENTITY_TYPES) {
      const ids = [...refs.values()].filter(ref => ref.type === type).map(ref => ref.id);
      if (ids.length === 0) continue;
      const { data, error } = await db.from(TABLES[type]).select('id').in('id', ids);
      if (error) failure(error, 'Checking mentions');
      const found = new Set((data ?? []).map(row => row.id));
      unknown.push(...ids.filter(id => !found.has(id)).map(id => `${type}/${id}`));
    }
    return unknown;
  }

  // ── Writing drafts ─────────────────────────────────────────────────────

  /** Same name, case-insensitive: likely the same thing. */
  async sameName(type: DraftType, name: string): Promise<SearchHit[]> {
    const { data, error } = await (await this.db()).from(TABLES[type])
      .select('id, name, status').ilike('name', likePattern(name.trim(), false));
    if (error) failure(error, 'Checking for duplicates');
    return (data ?? []).map(row => ({
      type, id: row.id, name: row.name, status: row.status, mention: mentionLink(type, row.id, row.name),
    }));
  }

  async createDraft(type: DraftType, fields: DraftFields & { name: string }, infos: Infos = {}): Promise<{ id: string }> {
    const db = await this.db();
    const owner = await this.me();
    const row: Record<string, unknown> = { ...clean(fields), status: 'draft', owner_id: owner };
    if (type === 'person') row['pc'] = false;
    if (type === 'quest') row['completed'] = false;
    const { data, error } = await db.from(TABLES[type]).insert(row).select('id').single();
    if (error) failure(error, `Creating the ${type}`);
    await this.writeInfos(type, data.id, infos);
    return { id: data.id };
  }

  async requireOwnDraft(type: DraftType, id: string): Promise<Record<string, any>> {
    const { data, error } = await (await this.db()).from(TABLES[type]).select('*').eq('id', id).maybeSingle();
    if (error) failure(error, `Reading ${type}`);
    if (!data) throw new ToolError(`No ${type} with id ${id}.`);
    if (data.status !== 'draft' || data.owner_id !== await this.me()) {
      throw new ToolError(`${data.name} is not one of Claude's drafts (it is ${data.status === 'draft' ? 'someone else\'s draft' : 'published'}), so it cannot be changed here. Suggest the change to the GM instead.`);
    }
    return data;
  }

  async updateDraft(type: DraftType, id: string, fields: DraftFields, infos: Infos = {}): Promise<void> {
    await this.requireOwnDraft(type, id);
    const changes = clean(fields);
    if (Object.keys(changes).length > 0) {
      const { error } = await (await this.db()).from(TABLES[type]).update(changes).eq('id', id);
      if (error) failure(error, `Updating the ${type}`);
    }
    await this.writeInfos(type, id, infos);
  }

  /** One info box per kind; an empty string removes it. */
  private async writeInfos(type: DraftType, id: string, infos: Infos): Promise<void> {
    const db = await this.db();
    const owner = await this.me();
    for (const [kind, content] of Object.entries(infos) as [InfoType, string | undefined][]) {
      if (content === undefined) continue;
      const { error: deleteError } = await db.from('info_boxes').delete()
        .eq('entity_type', type).eq('entity_id', id).eq('type', kind);
      if (deleteError) failure(deleteError, `Replacing ${kind}`);
      if (content.trim() === '') continue;
      const { error } = await db.from('info_boxes').insert({
        type: kind, content: content.trim(), entity_type: type, entity_id: id, owner_id: owner,
      });
      if (error) failure(error, `Writing ${kind}`);
    }
  }

  async link(
    from: { type: DraftType; id: string },
    relation: Relation,
    to: { type: DraftType; id: string },
    remove = false,
  ): Promise<string> {
    const expected: Record<Relation, [DraftType, DraftType][]> = {
      located_in: [['person', 'place']],
      part_of: [['place', 'place'], ['quest', 'quest']],
      has_parent: [['person', 'person']],
      has_child: [['person', 'person']],
      has_partner: [['person', 'person']],
      has_sibling: [['person', 'person']],
    };
    if (!expected[relation].some(([a, b]) => a === from.type && b === to.type)) {
      throw new ToolError(`"${relation}" links ${expected[relation].map(([a, b]) => `${a} → ${b}`).join(' or ')}, not ${from.type} → ${to.type}.`);
    }
    if (from.id === to.id) throw new ToolError('An entity cannot be linked to itself.');

    const source = await this.requireOwnDraft(from.type, from.id);
    const db = await this.db();
    const { data: target, error: targetError } = await db.from(TABLES[to.type]).select('id, name').eq('id', to.id).maybeSingle();
    if (targetError) failure(targetError, 'Reading the link target');
    if (!target) throw new ToolError(`No ${to.type} with id ${to.id}.`);

    const relationshipType = RELATIONSHIP_TYPES[relation];
    if (relationshipType) {
      if (remove) {
        const { error } = await db.from('person_relationships').delete()
          .eq('person_id', from.id).eq('related_person_id', to.id).eq('relationship_type', relationshipType);
        if (error) failure(error, 'Removing the relationship');
      } else {
        const { error } = await db.from('person_relationships').upsert(
          { person_id: from.id, related_person_id: to.id, relationship_type: relationshipType },
          { onConflict: 'person_id,related_person_id,relationship_type', ignoreDuplicates: true },
        );
        if (error) failure(error, 'Adding the relationship');
      }
    } else {
      const column = relation === 'located_in' ? 'location_id' : 'parent_id';
      if (remove && source[column] !== to.id) {
        return `${source.name} was not linked to ${target.name}.`;
      }
      if (!remove && relation === 'part_of' && await this.wouldCycle(from.type as 'place' | 'quest', from.id, to.id)) {
        throw new ToolError(`${target.name} is already part of ${source.name}; that would make a loop.`);
      }
      const { error } = await db.from(TABLES[from.type]).update({ [column]: remove ? null : to.id }).eq('id', from.id);
      if (error) failure(error, 'Linking');
    }
    return `${remove ? 'Removed' : 'Linked'}: ${source.name} ${relation} ${target.name}.`;
  }

  private async wouldCycle(type: 'place' | 'quest', childId: string, parentId: string): Promise<boolean> {
    const db = await this.db();
    let current: string | null = parentId;
    for (let depth = 0; current && depth < 50; depth++) {
      if (current === childId) return true;
      const { data }: { data: { parent_id: string | null } | null } =
        await db.from(TABLES[type]).select('parent_id').eq('id', current).maybeSingle();
      current = data?.parent_id ?? null;
    }
    return false;
  }
}


const FIELDS: Record<EntityType, string[]> = {
  person: ['id', 'name', 'title', 'race', 'culture', 'profession', 'birth_day', 'birth_precision', 'death_day', 'death_precision', 'birthday_legacy', 'birthyear_legacy', 'deathday_legacy', 'height', 'pc', 'status', 'created_at'],
  place: ['id', 'name', 'type', 'inhabitants', 'status', 'created_at'],
  quest: ['id', 'name', 'type', 'description', 'completed', 'status', 'created_at'],
  note: ['id', 'title', 'category', 'content', 'created_at', 'modified_at'],
  enemy: ['id', 'name', 'category', 'parent_id', 'status', 'created_at'],
};

function pick(row: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(keys.filter(key => row[key] !== null && row[key] !== undefined).map(key => [key, row[key]]));
}

/** Drops undefined, trims strings, turns empty strings into NULL. */
function clean(fields: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    out[key] = typeof value === 'string' ? (value.trim() || null) : value;
  }
  return out;
}
