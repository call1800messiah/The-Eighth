import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import {
  ENTITY_TYPES,
  READ_TYPES,
  EntityRepository,
  INFO_TYPES,
  type Infos,
  mentionLink,
  PLACE_TYPES,
  type PersonFields,
  QUEST_TYPES,
  RELATIONS,
  ToolError,
} from './entities.js';
import { parseDateInput, formatDateColumns } from '../calendar/dates.js';
import type { EnemyRepository } from './enemies.js';
import type { Stats } from '../stat-blocks/index.js';
import { FILTER_OPS, MAX_LIMIT, type QueryReader } from './query.js';

const MARKDOWN_NOTE =
  'Markdown. Refer to existing people, places, quests, notes and enemies with mention links exactly as search_entities returns them, ' +
  'e.g. [Alrik](mention:person/<uuid>); the app turns them into links and backlinks.';

export const INSTRUCTIONS = `This server is a tabletop RPG campaign ("TheEighth"). It lets you read everything in the campaign, and add new people, places, quests and enemies as drafts.

Reading:
- To look up one person, place, quest or note, use search_entities and get_entity. They also give you mention links.
- For any other question (how many, who has, which ones, combat, sessions, inventory, timeline, rules, ...), call describe to see the tables and what they mean, then query them. Describing a table also tells you which tags, note categories, races, cultures and professions are in use, so you can filter on the exact spelling. For "how many", ask query for count: true and limit: 0 rather than fetching every row. In-game dates are stored as day numbers: tables name them <x>_day and <x>_precision, and the results add <x> as text such as "3. Praios 1010 BF". Old text that was not converted yet is in <x>_legacy columns (birthday_legacy, birthyear_legacy, deathday_legacy, date_legacy); read those too. Resolve ids to names by embedding, e.g. select "name, person_tags(tag)" or "value, rules(name)".

Writing:
- Always call search_entities before creating anything, and reuse what exists instead of creating a duplicate. Mention existing entities in your text with the mention link from the search result.
- Everything you create is a draft. Only GMs and you can see drafts until a GM approves them in the app's review queue. Tell the user that, and give them the review link from the tool result.
- You can change only your own drafts (update_draft, link_entities). Published entities are read-only for you; if one should change, say so to the user.
- Give birth and death as "3. Praios 1010 BF", "Phex 1027 BF" or "1010 BF"; an empty value clears the date.
- Write in the language of the existing entries (usually German), in Markdown. Keep the GM's facts; mark your own inventions as suggestions where it matters.

Enemies (GM-only stat blocks for fights):
- Call describe_enemy_schema first: the fields of a stat block depend on the game system. Dice are written like 16+1W6 or 1W6+3.
- search_entities and get_entity read enemies like other entities; get_entity returns the resolved stat block, and for a variant also its base and overrides.
- create_enemy creates a base, or with parent_id a variant that stores only what differs: values replace the base's, null removes one, attacks (and other repeatable groups) change by their id, and {"id": "...", "_remove": true} drops one. Variants have no variants.
- create_person_from_enemy creates a draft NPC with the enemy's values (attributes; feats, skills, advantages and disadvantages that match a rule; the rest as combat values). It is a copy, not linked to the enemy.
- Players never see enemies; in texts they see only the label of an enemy mention.`;

const id = z.string().uuid();

/** A stat block or a variant's overrides; checked against the schema by the repository. */
const statsInput = z.record(z.string(), z.unknown());

/** Every string in a stat block, for the mention check. */
function markdownIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(markdownIn);
  if (value && typeof value === 'object') return Object.values(value).flatMap(markdownIn);
  return [];
}
const draftType = z.enum(['person', 'place', 'quest']);

const markdown = (what: string) => z.string().max(20000).describe(`${what} ${MARKDOWN_NOTE}`);

const infoShape = (kinds: (keyof typeof INFO_TYPES)[]) => z.object(Object.fromEntries(
  kinds.map(kind => [kind, markdown(`"${INFO_TYPES[kind]}" section.`).optional()]),
)).partial().optional();

const personInfos = infoShape(['appearance', 'background', 'character', 'goals', 'note']);
const placeInfos = infoShape(['appearance', 'background', 'note']);
const questInfos = infoShape(['goals', 'reward', 'note']);

const optionalText = (description: string) => z.string().max(200).nullable().optional().describe(description);

const DATE_HELP = 'A date in the campaign calendar: "3. Praios 1010 BF", "Phex 1027 BF" or "1010 BF".';

const personFields = {
  title: optionalText('Title or epithet, e.g. "Baronin von Gareth".'),
  race: optionalText('Spezies/Rasse.'),
  culture: optionalText('Kultur.'),
  profession: optionalText('Profession.'),
  birth: optionalText(DATE_HELP),
  death: optionalText(DATE_HELP + ' Only if the person is dead.'),
  height: z.number().int().min(30).max(400).nullable().optional().describe('Height in cm.'),
};

const placeFields = {
  inhabitants: optionalText('Number or description of inhabitants, e.g. "ca. 1200".'),
};

const questFields = {
  description: markdown('What the quest is about.').nullable().optional(),
};

function text(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] };
}

/** Compact JSON: query results are measured that way against MAX_RESULT_BYTES. */
function compact(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}

function error(message: string): CallToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

/** Runs a tool body; ToolErrors become messages for Claude, anything else is logged. */
async function run(body: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await body();
  } catch (e) {
    if (e instanceof ToolError) {
      return error(e.message);
    }
    console.error(e);
    return error('Something went wrong on the server. Try again; if it keeps failing, tell the user.');
  }
}

/** birth / death as the date columns; setting one also clears its old free-text columns. */
function personColumns<T extends { birth?: string | null; death?: string | null }>(fields: T) {
  const { birth, death, ...rest } = fields;
  const born = parseDateInput(birth, 'birth');
  const died = parseDateInput(death, 'death');
  return {
    ...rest,
    ...(born ? { ...born, birthday_legacy: null, birthyear_legacy: null } : {}),
    ...(died ? { ...died, deathday_legacy: null } : {}),
  } as PersonFields;
}

function texts(fields: Record<string, unknown>, infos: Infos | undefined): string[] {
  return [
    ...Object.values(fields).filter((value): value is string => typeof value === 'string'),
    ...Object.values(infos ?? {}).filter((value): value is string => typeof value === 'string'),
  ];
}


export function createMcpServer(repo: EntityRepository, reader: QueryReader, enemies: EnemyRepository): McpServer {
  const server = new McpServer(
    { name: 'the-eighth', version: '0.1.0' },
    { instructions: INSTRUCTIONS },
  );

  const created = async (type: 'person' | 'place' | 'quest', name: string, newId: string, written: string[]) => {
    const unknown = await repo.unknownMentions(written);
    return text({
      created: { type, id: newId, name, status: 'draft' },
      mention: mentionLink(type, newId, name),
      url: repo.url(type, newId),
      review: `A GM approves or discards it at ${repo.reviewUrl}`,
      ...(unknown.length ? { warning: `These mention links point at nothing: ${unknown.join(', ')}. Fix them with update_draft.` } : {}),
    });
  };

  const duplicates = async (type: 'person' | 'place' | 'quest', name: string, allow: boolean | undefined) => {
    if (allow) return null;
    const same = await repo.sameName(type, name);
    return same.length === 0 ? null : error(
      `A ${type} named "${name}" already exists:\n${JSON.stringify(same, null, 2)}\n` +
      'Use it (get_entity, mention links) instead of creating a duplicate. If this really is a different one, call again with allow_duplicate: true.');
  };

  server.registerTool('search_entities', {
    title: 'Search the campaign',
    description: 'Finds people, places, quests, notes and enemies by name (notes also by content). Call this before creating anything, ' +
      'and to get mention links for entities you refer to. Results include drafts. ' +
      'With types ["image"] it finds images by caption or alt text; images are read-only and cannot be mentioned. ' +
      'To find the images that show someone, query image_links instead.',
    inputSchema: {
      query: z.string().min(1).max(200).describe('Name or part of it.'),
      types: z.array(z.enum(READ_TYPES)).min(1).optional().describe('Limit to these kinds. Default: every kind except image.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ query, types }) => run(async () => {
    const hits = await repo.search(query, types);
    return text(hits.length ? hits : `Nothing found for "${query}".`);
  }));

  server.registerTool('get_entity', {
    title: 'Read an entity',
    description: 'Everything about one person, place, quest, note, enemy or image: fields, text sections (Markdown), and links to related entities. ' +
      'For an image its caption, kind, credit, in-game date and tags (who and what it shows, and whose portrait, cover or icon it is). ' +
      'For a person also tags, attributes, advantages, disadvantages, feats, skills, spells, cantrips and liturgies. ' +
      'For an enemy the resolved stat block; for a variant also its base, its overrides and which values differ.',
    inputSchema: {
      type: z.enum(READ_TYPES),
      id,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ type, id: entityId }) => run(async () =>
    text(type === 'enemy' ? await enemies.get(entityId) : formatDateColumns(await repo.get(type, entityId)))));

  server.registerTool('describe', {
    title: 'Describe the campaign database',
    description: 'Lists the tables you can read with query: what each one holds and its column names. ' +
      'Give a table name to see the columns of that table in detail (type, nullable, foreign key target, enum values, notes), ' +
      'and for free-text columns such as person_tags.tag or notes.category the values in use with their counts.',
    inputSchema: {
      table: z.string().min(1).max(100).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ table }) => run(async () => compact(await reader.describe(table))));

  server.registerTool('query', {
    title: 'Query the campaign database',
    description: 'Reads rows from any table describe lists, through the same access rules as the app (drafts included). ' +
      'select uses PostgREST syntax: columns, and related tables by foreign key, e.g. "name, location:places(name)" or "value, rules(name, category)". ' +
      'To filter rows by a related table, embed it with !inner and filter on the dotted column, e.g. select "id, name, person_tags!inner(tag)" ' +
      'with filter { column: "person_tags.tag", op: "eq", value: "magiebegabt" }. like/ilike use % as wildcard. ' +
      `For "how many", set count: true and limit: 0. At most ${MAX_LIMIT} rows per call; page with offset.`,
    inputSchema: {
      table: z.string().min(1).max(100).describe('A table from describe.'),
      select: z.string().max(2000).optional().describe('Columns and embedded tables. Default: *.'),
      filters: z.array(z.object({
        column: z.string().min(1).max(200).describe('Column, or table.column of an embedded table.'),
        op: z.enum(FILTER_OPS),
        value: z.union([z.string().max(2000), z.number(), z.boolean(), z.null(), z.array(z.union([z.string().max(2000), z.number()])).max(500)])
          .describe('A list for "in"; null, true or false for "is".'),
      })).max(20).optional(),
      order: z.array(z.object({
        column: z.string().min(1).max(200),
        ascending: z.boolean().optional(),
      })).max(5).optional(),
      limit: z.number().int().min(0).max(MAX_LIMIT).optional().describe('Default 50. 0 returns only the count.'),
      offset: z.number().int().min(0).optional(),
      count: z.boolean().optional().describe('Also return the total number of matching rows.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, input => run(async () => compact(await reader.query(input))));

  server.registerTool('create_person', {
    title: 'Create a person (draft)',
    description: 'Adds a non-player character as a draft for GM review. Search first. Link it to places and other people afterwards with link_entities.',
    inputSchema: {
      name: z.string().min(1).max(200),
      ...personFields,
      infos: personInfos.describe('Text sections of the person page.'),
      allow_duplicate: z.boolean().optional().describe('Create even though one with the same name exists.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ name, infos, allow_duplicate, ...fields }) => run(async () => {
    const duplicate = await duplicates('person', name, allow_duplicate);
    if (duplicate) return duplicate;
    const { id: newId } = await repo.createDraft('person', { name, ...personColumns(fields) }, infos as Infos);
    return created('person', name, newId, texts(fields, infos as Infos));
  }));

  server.registerTool('create_place', {
    title: 'Create a place (draft)',
    description: 'Adds a place as a draft for GM review. Search first. Put it inside a region, city or building with link_entities (part_of).',
    inputSchema: {
      name: z.string().min(1).max(200),
      type: z.enum(Object.keys(PLACE_TYPES) as [keyof typeof PLACE_TYPES]).describe(
        `Kind of place: ${Object.entries(PLACE_TYPES).map(([key, label]) => `${key} (${label})`).join(', ')}.`),
      ...placeFields,
      infos: placeInfos.describe('Text sections of the place page.'),
      allow_duplicate: z.boolean().optional().describe('Create even though one with the same name exists.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ name, infos, allow_duplicate, ...fields }) => run(async () => {
    const duplicate = await duplicates('place', name, allow_duplicate);
    if (duplicate) return duplicate;
    const { id: newId } = await repo.createDraft('place', { name, ...fields }, infos as Infos);
    return created('place', name, newId, texts(fields, infos as Infos));
  }));

  server.registerTool('create_quest', {
    title: 'Create a quest (draft)',
    description: 'Adds a quest, scene or task as a draft for GM review. Search first. Make it part of a larger quest with link_entities (part_of).',
    inputSchema: {
      name: z.string().min(1).max(200),
      type: z.enum(Object.keys(QUEST_TYPES) as [keyof typeof QUEST_TYPES]).describe(
        `Kind: ${Object.entries(QUEST_TYPES).map(([key, label]) => `${key} (${label})`).join(', ')}.`),
      ...questFields,
      infos: questInfos.describe('Text sections of the quest page.'),
      allow_duplicate: z.boolean().optional().describe('Create even though one with the same name exists.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ name, infos, allow_duplicate, ...fields }) => run(async () => {
    const duplicate = await duplicates('quest', name, allow_duplicate);
    if (duplicate) return duplicate;
    const { id: newId } = await repo.createDraft('quest', { name, ...fields }, infos as Infos);
    return created('quest', name, newId, texts(fields, infos as Infos));
  }));

  server.registerTool('link_entities', {
    title: 'Link two entities',
    description: 'Connects one of your drafts to another entity (published or draft). Relations: ' +
      Object.entries(RELATIONS).map(([key, meaning]) => `${key}: ${meaning}`).join('; ') +
      '. The first entity must be your draft; for family links the reverse direction is added when the GM publishes it.',
    inputSchema: {
      from_type: draftType,
      from_id: id.describe('Your draft.'),
      relation: z.enum(Object.keys(RELATIONS) as [keyof typeof RELATIONS]),
      to_type: draftType,
      to_id: id,
      remove: z.boolean().optional().describe('Remove this link instead of adding it.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ from_type, from_id, relation, to_type, to_id, remove }) => run(async () =>
    text(await repo.link({ type: from_type, id: from_id }, relation, { type: to_type, id: to_id }, remove))));

  server.registerTool('update_draft', {
    title: 'Change one of your drafts',
    description: 'Changes fields or text sections of a draft you created. Only the given fields change; ' +
      'a text section given as "" is removed. Published entities cannot be changed. ' +
      'For an enemy: name, category and stats (stats replaces the whole stored stat block, for a variant its overrides).',
    inputSchema: {
      type: z.enum(['person', 'place', 'quest', 'enemy']),
      id,
      name: z.string().min(1).max(200).optional(),
      category: z.string().max(100).nullable().optional().describe('Enemy only: category such as "Fußvolk".'),
      stats: statsInput.optional().describe('Enemy only: the new stat block (a variant: its overrides), see describe_enemy_schema.'),
      fields: z.object({
        ...personFields,
        ...placeFields,
        ...questFields,
        type: z.string().optional().describe('Place or quest kind, as in create_place / create_quest.'),
      }).partial().optional().describe('Fields to change; which apply depends on the type.'),
      infos: infoShape(['appearance', 'background', 'character', 'goals', 'reward', 'note']).describe('Text sections to replace.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, ({ type, id: draftId, name, category, stats, fields = {}, infos }) => run(async () => {
    if (type === 'enemy') {
      if (Object.keys(fields).length || infos) {
        return error('An enemy has no fields or infos here; change name, category or stats.');
      }
      const warnings = await enemies.updateDraft(draftId, { name, category, stats: stats as Stats | undefined });
      return text({ updated: { type, id: draftId }, url: enemies.url(draftId), ...(warnings.length ? { warning: warnings.join(' ') } : {}) });
    }
    if (category !== undefined || stats !== undefined) {
      return error(`category and stats are for enemies; a ${type} has neither.`);
    }
    const allowed: Record<string, string[]> = {
      person: Object.keys(personFields),
      place: [...Object.keys(placeFields), 'type'],
      quest: [...Object.keys(questFields), 'type'],
    };
    const wrong = Object.keys(fields).filter(key => !allowed[type].includes(key));
    if (wrong.length) {
      return error(`A ${type} has no ${wrong.join(', ')}. Fields: ${allowed[type].join(', ')}.`);
    }
    const kinds = type === 'place' ? PLACE_TYPES : type === 'quest' ? QUEST_TYPES : null;
    if (kinds && fields.type !== undefined && !(fields.type in kinds)) {
      return error(`Unknown ${type} type "${fields.type}". Use one of: ${Object.keys(kinds).join(', ')}.`);
    }
    const changes = { ...(type === 'person' ? personColumns(fields) : fields), ...(name ? { name } : {}) };
    await repo.updateDraft(type, draftId, changes, infos as Infos);
    const unknown = await repo.unknownMentions(texts(changes, infos as Infos));
    return text({
      updated: { type, id: draftId },
      url: repo.url(type, draftId),
      ...(unknown.length ? { warning: `These mention links point at nothing: ${unknown.join(', ')}.` } : {}),
    });
  }));

  server.registerTool('describe_enemy_schema', {
    title: 'Describe enemy stat blocks',
    description: 'The fields an enemy stat block has in this game system (key, label, type, choices, sub-fields), ' +
      'the attribute codes a person can have, and the enemy categories in use. Call this before create_enemy.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, () => run(async () => {
    const system = await enemies.gameSystem();
    if (!system.schema) {
      return text('This game system has no enemy stat block schema yet, so there are no enemies. Tell the GM.');
    }
    return text({
      fields: system.schema.fields,
      types: {
        number: 'a number',
        dice: 'a dice expression with W or d, e.g. 16+1W6, 2W6+6, 1d20-2',
        text: 'short text, e.g. GS 4/5/20',
        enum: 'one of "values"',
        tags: 'a list of short strings',
        rule_refs: 'a list of { "ruleId"?: uuid of a rule of "category" (find with query on rules), "name": string }; name alone if the rule is not in the campaign',
        markdown: 'Markdown with mention links',
        group: 'a sub-record of "fields"; with "repeat" a list of them, each with a unique "id" you choose (e.g. "biss")',
      },
      required: 'No field is required: leave out what you do not know (e.g. the source of an invented enemy). Each attack needs an id, each rule reference a name.',
      attributeCodes: system.attributeCodes,
      categoriesInUse: await enemies.categories(),
    });
  }));

  server.registerTool('create_enemy', {
    title: 'Create an enemy (draft)',
    description: 'Adds an enemy stat block as a draft for GM review. Call describe_enemy_schema first, and search_entities to avoid duplicates. ' +
      'With parent_id it is a variant of that enemy: stats then holds only what differs (null removes a value; attacks change, ' +
      'get added or get removed by id with {"id": "...", "_remove": true}). Invalid stats are refused with the field that is wrong.',
    inputSchema: {
      name: z.string().min(1).max(200),
      category: z.string().max(100).nullable().optional().describe('Grouping such as "Fußvolk" or "Spezialgegner"; reuse the spelling in use.'),
      stats: statsInput.describe('The stat block, keyed by the schema fields (a variant: its overrides).'),
      parent_id: id.optional().describe('Make it a variant of this (base) enemy.'),
      allow_duplicate: z.boolean().optional().describe('Create even though one with the same name exists.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ name, category, stats, parent_id, allow_duplicate }) => run(async () => {
    if (!allow_duplicate) {
      const same = await enemies.sameName(name);
      if (same.length) {
        return error(`An enemy named "${name}" already exists:\n${JSON.stringify(same, null, 2)}\n` +
          'Use it, or make a variant of it with parent_id. If this really is a different one, call again with allow_duplicate: true.');
      }
    }
    const { id: newId, warnings } = await enemies.createDraft({ name, category, stats: stats as Stats, parentId: parent_id });
    const unknown = await repo.unknownMentions(markdownIn(stats));
    return text({
      created: { type: 'enemy', id: newId, name, status: 'draft', ...(parent_id ? { variantOf: parent_id } : {}) },
      mention: mentionLink('enemy', newId, name),
      url: enemies.url(newId),
      review: `A GM approves or discards it at ${repo.reviewUrl}`,
      ...(warnings.length || unknown.length ? {
        warning: [...warnings, ...(unknown.length ? [`These mention links point at nothing: ${unknown.join(', ')}.`] : [])].join(' '),
      } : {}),
    });
  }));

  server.registerTool('create_person_from_enemy', {
    title: 'Create an NPC from an enemy (draft)',
    description: 'Creates a draft person with the enemy\'s resolved stat block: numbers that are attributes (LE, AU, RS, ...) become attributes, ' +
      'feats that link a rule become feats, and Talente, Vor-/Nachteile and name-only feats that match a rule by name ("Schwimmen 6" = skill Schwimmen, value 6) ' +
      'become skills, advantages, disadvantages and feats; everything else (attacks, dice, special rules, source, entries without a matching rule) ' +
      'becomes the person\'s combat values. ' +
      'The person is a copy and is not linked to the enemy. Give it its own name if it is a particular individual.',
    inputSchema: {
      enemy_id: id,
      name: z.string().min(1).max(200).optional().describe('Name of the person. Default: the enemy\'s name.'),
      special_as_info: z.boolean().optional().describe('Put the Markdown fields (special rules) into a note on the person page instead of the combat values.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ enemy_id, name, special_as_info }) => run(async () => {
    const person = await enemies.createPerson(enemy_id, name, !!special_as_info);
    return text({
      created: { type: 'person', id: person.id, name: person.name, status: 'draft' },
      mention: mentionLink('person', person.id, person.name),
      url: enemies.personUrl(person.id),
      review: `A GM approves or discards it at ${repo.reviewUrl}`,
    });
  }));

  return server;
}
