/**
 * The tools against a real database and PostgREST, acting as the fixture
 * users from supabase/tests/fixtures.sql. Run through test/integration.sh;
 * skipped when TEST_POSTGREST_URL is not set.
 */
import { before, describe, it } from 'node:test';
import { formatDateColumns } from '../src/calendar/dates.js';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { EntityRepository, ToolError } from '../src/tools/entities.js';
import { EnemyRepository } from '../src/tools/enemies.js';
import { createMcpServer } from '../src/tools/register.js';
import { QueryReader } from '../src/tools/query.js';
import { SchemaCatalog } from '../src/tools/schema.js';

const URL_ = process.env['TEST_POSTGREST_URL'];
const SECRET = process.env['TEST_JWT_SECRET'];
const APP = new URL('https://campaign.example.com');

const GM = '00000000-0000-4000-8000-00000000000a';
const PLAYER = '00000000-0000-4000-8000-00000000000b';
const CLAUDE = '00000000-0000-4000-8000-00000000000d';

function jwt(sub: string): string {
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${body}.${createHmac('sha256', SECRET!).update(body).digest('base64url')}`;
}

/** The slice of SupabaseClient the repository uses, backed by PostgREST directly. */
function as(userId: string): SupabaseClient {
  const rest = new PostgrestClient(URL_!, { headers: { Authorization: `Bearer ${jwt(userId)}` } });
  return {
    from: (table: string) => rest.from(table),
    rpc: (fn: string, args?: object) => rest.rpc(fn, args),
    auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) },
  } as unknown as SupabaseClient;
}

function parse(result: any): any {
  const text = result.content[0].text as string;
  try { return JSON.parse(text); } catch { return text; }
}

describe('tools against the database', { skip: !URL_ && 'TEST_POSTGREST_URL not set (run test/integration.sh)' }, () => {
  const gm = () => as(GM);
  const player = () => as(PLAYER);
  const claude = as(CLAUDE);
  const repo = new EntityRepository(async () => claude, APP);
  let mcp: Client;
  let alrik: string;
  let gareth: string;
  let mainQuest: string;

  const call = async (name: string, args: Record<string, unknown>) => mcp.callTool({ name, arguments: args });

  before(async () => {
    // Published entities the GM made, none shared with anyone.
    const insert = async (table: string, row: object) => {
      const { data, error } = await gm().from(table).insert(row).select('id').single();
      assert.equal(error, null, error?.message);
      return (data as { id: string }).id;
    };
    alrik = await insert('people', { name: 'Alrik von Gareth', profession: 'Händler', owner_id: GM });
    gareth = await insert('places', { name: 'Gareth', type: 'city', owner_id: GM });
    mainQuest = await insert('quests', { name: 'Der Schatz im Silbersee', type: 'main', owner_id: GM });
    await insert('notes', { title: 'Geheimplot', content: 'Alrik ist eigentlich ein Spion.', owner_id: GM });

    const server = createMcpServer(repo, new QueryReader(async () => claude, new SchemaCatalog(async () => claude)), new EnemyRepository(async () => claude, APP, 'the-eighth'));
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    mcp = new Client({ name: 'test', version: '1' });
    await Promise.all([server.connect(serverSide), mcp.connect(clientSide)]);
  });

  it('searches what a GM can see, with mention links', async () => {
    const hits = await repo.search('alrik');
    assert.deepEqual(hits.map(hit => [hit.type, hit.name]), [['person', 'Alrik von Gareth'], ['note', 'Geheimplot']]);
    assert.equal(hits[0].mention, `[Alrik von Gareth](mention:person/${alrik})`);
    assert.equal(hits[0].detail, 'Händler');
  });

  it('falls back to single words', async () => {
    const hits = await repo.search('Alrik der Große', ['person']);
    assert.equal(hits[0]?.id, alrik);
  });

  it('treats LIKE wildcards literally', async () => {
    assert.deepEqual(await repo.search('%', ['person']), []);
  });

  it('refuses a duplicate name unless asked', async () => {
    const refused = await call('create_person', { name: 'alrik von gareth' });
    assert.equal(refused.isError, true);
    assert.match(parse(refused), /already exists/);
  });

  let draft: string;

  it('creates a draft person with text sections and mentions', async () => {
    const result = parse(await call('create_person', {
      name: 'Hesindiane',
      profession: 'Magierin',
      birth: '3. Praios 1012 BF',
      infos: {
        background: `Schwester von [Alrik](mention:person/${alrik}), lebt in [Gareth](mention:place/${gareth}).`,
        appearance: 'Groß, rotes Haar.',
      },
    }));
    draft = result.created.id;
    assert.equal(result.created.status, 'draft');
    assert.equal(result.url, `https://campaign.example.com/people/${draft}`);
    assert.equal(result.warning, undefined);

    const read = await repo.get('person', draft);
    assert.equal(read['profession'], 'Magierin');
    assert.equal(read['status'], 'draft');
    assert.equal(formatDateColumns(read)['birth'], '3. Praios 1012 BF');
    assert.deepEqual(Object.keys(read['infos'] as object).sort(), ['appearance', 'background']);

    const { data: mentions } = await gm().from('mentions').select('entity_type, entity_id').eq('source_type', 'info_box');
    assert.deepEqual((mentions as any[]).map(m => m.entity_type).sort(), ['person', 'place'], 'backlinks were recorded');
  });

  it('round-trips a far-past birth beyond INTEGER', async () => {
    const result = parse(await call('create_person', { name: 'Uralter Drache', birth: '100000000 v. BF' }));
    const read = await repo.get('person', result.created.id);
    assert.ok((read['birth_day'] as number) < -(2 ** 31), 'the day number needs a BIGINT');
    assert.equal(formatDateColumns(read)['birth'], '100000000 v. BF');
  });

  it('keeps drafts from players', async () => {
    const { data } = await player().from('people').select('id').eq('id', draft);
    assert.deepEqual(data, []);
  });

  it('warns about mention links to nothing', async () => {
    const result = parse(await call('create_quest', {
      name: 'Die verschwundene Karawane', type: 'sub',
      description: 'Siehe [Unbekannt](mention:person/99999999-9999-4999-8999-999999999999).',
    }));
    assert.match(result.warning, /person\/99999999/);
  });

  it('links drafts to published entities, and refuses loops and wrong kinds', async () => {
    assert.match(await repo.link({ type: 'person', id: draft }, 'located_in', { type: 'place', id: gareth }), /Linked/);
    assert.match(await repo.link({ type: 'person', id: draft }, 'has_sibling', { type: 'person', id: alrik }), /Linked/);
    const read = await repo.get('person', draft);
    assert.deepEqual(read['location'], { id: gareth, name: 'Gareth' });
    assert.deepEqual(read['relationships'], [{ type: 'siblings', id: alrik, name: 'Alrik von Gareth' }]);

    await assert.rejects(repo.link({ type: 'person', id: draft }, 'part_of', { type: 'place', id: gareth }), ToolError);

    const a = parse(await call('create_quest', { name: 'Kapitel 1', type: 'sub' })).created.id;
    const b = parse(await call('create_quest', { name: 'Szene 1', type: 'scene' })).created.id;
    await repo.link({ type: 'quest', id: b }, 'part_of', { type: 'quest', id: a });
    await assert.rejects(repo.link({ type: 'quest', id: a }, 'part_of', { type: 'quest', id: b }), /loop/);
    assert.match(await repo.link({ type: 'quest', id: a }, 'part_of', { type: 'quest', id: mainQuest }), /Linked/);
  });

  it('only changes its own drafts', async () => {
    await repo.updateDraft('person', draft, { title: 'Adepta' }, { appearance: '' , character: 'Neugierig.' });
    const read = await repo.get('person', draft);
    assert.equal(read['title'], 'Adepta');
    assert.deepEqual(Object.keys(read['infos'] as object).sort(), ['background', 'character']);

    const refused = await call('update_draft', { type: 'person', id: alrik, fields: { title: 'Spion' } });
    assert.equal(refused.isError, true);
    assert.match(parse(refused), /not one of Claude's drafts/);

    await assert.rejects(repo.link({ type: 'person', id: alrik }, 'located_in', { type: 'place', id: gareth }), ToolError);
  });

  it('cannot write around the tools either', async () => {
    const { error: note } = await claude.from('notes').insert({ content: 'x', owner_id: CLAUDE });
    assert.equal(note?.code, '42501');
    const { error: published } = await claude.from('people').insert({ name: 'Direkt', owner_id: CLAUDE });
    assert.equal(published?.code, '42501');
    const { data: changed } = await claude.from('people').update({ title: 'x' }).eq('id', alrik).select('id');
    assert.deepEqual(changed, []);
  });

  it('rejects fields that do not belong to the type', async () => {
    const result = await call('update_draft', { type: 'person', id: draft, fields: { inhabitants: '12' } });
    assert.equal(result.isError, true);
    assert.match(parse(result), /no inhabitants/);
  });

  describe('images', () => {
    let harbor: string;

    before(async () => {
      const { data, error } = await gm().from('images').insert({
        storage_path: 'images/x/scene-a.png', kind: 'scene', caption: 'Alrik am Hafen von Gareth', owner_id: GM,
      }).select('id').single();
      assert.equal(error, null, error?.message);
      harbor = (data as { id: string }).id;
      const links = await gm().from('image_links').insert([
        { image_id: harbor, entity_type: 'person', entity_id: alrik, role: 'depicts' },
        { image_id: harbor, entity_type: 'place', entity_id: gareth, role: 'depicts' },
      ]);
      assert.equal(links.error, null, links.error?.message);
    });

    it('search_entities finds an image by caption', async () => {
      const hits = parse(await call('search_entities', { query: 'Hafen', types: ['image'] }));
      assert.deepEqual(hits.map((hit: any) => [hit.type, hit.id, hit.name]), [['image', harbor, 'Alrik am Hafen von Gareth']]);
      assert.equal(hits[0].mention, undefined, 'images cannot be mentioned');
    });

    it('get_entity returns an image with its tags', async () => {
      const image = parse(await call('get_entity', { type: 'image', id: harbor }));
      assert.equal(image.kind, 'scene');
      assert.equal(image.caption, 'Alrik am Hafen von Gareth');
      assert.deepEqual(
        image.tags.map((tag: any) => [tag.entity_type, tag.entity_id, tag.role, tag.name]).sort(),
        [['person', alrik, 'depicts', 'Alrik von Gareth'], ['place', gareth, 'depicts', 'Gareth']],
      );
    });

    it('create tools refuse type image', async () => {
      const refused = await call('update_draft', { type: 'image', id: harbor, fields: { caption: 'x' } });
      assert.equal(refused.isError, true);
      const { data } = await gm().from('images').select('caption').eq('id', harbor).single();
      assert.equal((data as { caption: string }).caption, 'Alrik am Hafen von Gareth');
    });
  });

  it('hands over to the GM on publish', async () => {
    const { error } = await gm().rpc('publish_draft', { p_entity_type: 'person', p_entity_id: draft });
    assert.equal(error, null, error?.message);

    const { data } = await gm().from('person_relationships').select('relationship_type').eq('person_id', alrik).eq('related_person_id', draft);
    assert.deepEqual(data, [{ relationship_type: 'siblings' }], 'reverse family link added');

    await assert.rejects(repo.updateDraft('person', draft, { title: 'x' }), /published/);
  });
});

describe('query and describe against the database', { skip: !URL_ && 'TEST_POSTGREST_URL not set (run test/integration.sh)' }, () => {
  const gm = () => as(GM);
  const claude = as(CLAUDE);
  const repo = new EntityRepository(async () => claude, APP);
  const reader = new QueryReader(async () => claude, new SchemaCatalog(async () => claude));
  let zaubrina: string;

  before(async () => {
    const insert = async (table: string, row: object) => {
      const { data, error } = await gm().from(table).insert(row).select('id').single();
      assert.equal(error, null, error?.message);
      return (data as { id: string }).id;
    };
    zaubrina = await insert('people', { name: 'Zaubrina', owner_id: GM });
    const magnus = await insert('people', { name: 'Magnus, der Adlige', owner_id: GM });
    await insert('people', { name: 'Bauer Tobi', owner_id: GM });
    await insert('person_tags', { person_id: zaubrina, tag: 'magiebegabt' });
    await insert('person_tags', { person_id: magnus, tag: 'magiebegabt' });
    await insert('person_tags', { person_id: magnus, tag: 'adlig' });
    const zauberer = await insert('rules', { category: 'advantage', name: 'Zauberer', is_custom: true });
    await insert('person_advantages', { person_id: zaubrina, rule_id: zauberer, level: 'I' });
    await repo.createDraft('person', { name: 'Entwurf Hexe' });
    await insert('person_tags', { person_id: zaubrina, tag: 'händlerin' });
    await insert('person_attributes', { person_id: zaubrina, type: 'lep', current: 30, max: 32 });
    const handel = await insert('rules', { category: 'skill', name: 'Handel', is_custom: true });
    await insert('person_skills', { person_id: zaubrina, rule_id: handel, value: 12 });
  });

  it('get_entity returns the full person sheet', async () => {
    const person = await repo.get('person', zaubrina);
    assert.deepEqual(person['tags'], ['händlerin', 'magiebegabt']);
    assert.deepEqual(person['attributes'], { lep: { current: 30, max: 32 } });
    assert.deepEqual(person['advantages'], [{ name: 'Zauberer', level: 'I' }]);
    assert.deepEqual(person['skills'], [{ name: 'Handel', value: 12 }]);
    assert.deepEqual(person['spells'], []);
    assert.deepEqual(person['disadvantages'], []);
  });

  it('counts people by tag', async () => {
    const result = await reader.query({
      table: 'people', select: 'id, person_tags!inner(tag)',
      filters: [{ column: 'person_tags.tag', op: 'eq', value: 'magiebegabt' }],
      count: true, limit: 0,
    });
    assert.equal(result.count, 2);
    assert.deepEqual(result.rows, []);
  });

  it('embeds rule names', async () => {
    const result = await reader.query({ table: 'person_advantages', select: 'level, people(name), rules(name)' });
    assert.deepEqual(result.rows, [{ level: 'I', people: { name: 'Zaubrina' }, rules: { name: 'Zauberer' } }]);
  });

  it('filters with in, also on values with commas', async () => {
    const result = await reader.query({
      table: 'people', select: 'name',
      filters: [{ column: 'name', op: 'in', value: ['Zaubrina', 'Magnus, der Adlige'] }],
      order: [{ column: 'name' }],
    });
    assert.deepEqual(result.rows, [{ name: 'Magnus, der Adlige' }, { name: 'Zaubrina' }]);
  });

  it('sees drafts', async () => {
    const result = await reader.query({ table: 'people', select: 'name', filters: [{ column: 'status', op: 'eq', value: 'draft' }] });
    assert.ok((result.rows as { name: string }[]).some(row => row.name === 'Entwurf Hexe'));
  });

  it('pages with limit and offset', async () => {
    const first = await reader.query({ table: 'people', select: 'name', order: [{ column: 'name' }], limit: 1, count: true });
    const second = await reader.query({ table: 'people', select: 'name', order: [{ column: 'name' }], limit: 1, offset: 1 });
    assert.equal(first.rows.length, 1);
    assert.ok((first.count ?? 0) >= 4);
    assert.notDeepEqual(first.rows, second.rows);
  });

  it('reports an unknown column as a tool error', async () => {
    await assert.rejects(reader.query({ table: 'people', select: 'nope' }),
      (e: unknown) => e instanceof ToolError && /nope/.test(e.message) && /describe/.test(e.message));
  });

  it('reports an unknown column in a count-only query too', async () => {
    await assert.rejects(reader.query({ table: 'people', select: 'nope', count: true, limit: 0 }),
      (e: unknown) => e instanceof ToolError && /nope/.test(e.message) && /describe/.test(e.message));
  });

  it('points to describe for an unknown table', async () => {
    await assert.rejects(reader.query({ table: 'dragons' }), (e: unknown) => e instanceof ToolError && /describe/.test(e.message));
  });

  it('rejects is with anything but null, true or false', async () => {
    await assert.rejects(reader.query({ table: 'people', filters: [{ column: 'title', op: 'is', value: 'x' }] }), ToolError);
  });

  it('describes the readable tables', async () => {
    const tables = await reader.describe();
    const people = tables.find(t => t.name === 'people')!;
    assert.ok(people.note);
    assert.ok(people.columns.includes('name' as never), 'the overview lists column names only');
    assert.ok(!tables.some(t => t.name.startsWith('mcp_')));
    const [tags] = await reader.describe('person_tags');
    assert.equal(tags!.columns.find(c => c.name === 'person_id')?.references, 'people.id');
    const occurring = tags!.columns.find(c => c.name === 'tag')?.occurring;
    assert.deepEqual(occurring?.find(o => o.value === 'magiebegabt'), { value: 'magiebegabt', count: 2 },
      'the tags in use come with their counts');
    await assert.rejects(reader.describe('dragons'), ToolError);
  });

  it('offers query and describe as MCP tools', async () => {
    const server = createMcpServer(repo, reader, new EnemyRepository(async () => claude, APP, 'the-eighth'));
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1' });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

    const names = (await client.listTools()).tools.map(tool => tool.name);
    assert.ok(names.includes('query') && names.includes('describe'));

    const found = await client.callTool({ name: 'query', arguments: {
      table: 'people', select: 'name', filters: [{ column: 'name', op: 'eq', value: 'Zaubrina' }], count: true,
    } });
    assert.deepEqual(parse(found), { count: 1, rows: [{ name: 'Zaubrina' }] });
    assert.equal((found.content as any)[0].text, JSON.stringify(parse(found)), 'compact, as measured by the size cap');

    const refused = await client.callTool({ name: 'query', arguments: { table: 'mcp_tokens' } });
    assert.equal(refused.isError, true);

    const described = parse(await client.callTool({ name: 'describe', arguments: { table: 'person_tags' } }));
    assert.equal(described[0].name, 'person_tags');
  });
});

describe('enemy tools against the database', { skip: !URL_ && 'TEST_POSTGREST_URL not set (run test/integration.sh)' }, () => {
  const gm = () => as(GM);
  const player = () => as(PLAYER);
  const claude = as(CLAUDE);
  const repo = new EntityRepository(async () => claude, APP);
  const enemies = new EnemyRepository(async () => claude, APP, 'the-eighth');
  const WUCHTSCHLAG = 'f0000000-0000-4000-8000-000000000001';
  let mcp: Client;
  let krieger: string;

  const call = async (name: string, args: Record<string, unknown>) => mcp.callTool({ name, arguments: args });

  const kriegerStats = {
    mu: 12, kk: 14, ini: '10+1W6', lep: 30, aup: 30, rs: 2, mr: 4, gs: '4/5/20', source: 'UdS 146',
    attacks: [{ id: 'dreizack', name: 'Dreizack', kind: 'nah', at: 12, pa: 8, tp: '1W6+4' }],
    feats: [{ ruleId: WUCHTSCHLAG, name: 'Wuchtschlag' }, { name: 'Unterwasserkampf' }],
    special: 'Ziehen Opfer unter Wasser.',
  };

  before(async () => {
    const { data, error } = await gm().from('enemies')
      .insert({ name: 'Mholuren-Krieger', category: 'Fußvolk', stats: kriegerStats, owner_id: GM }).select('id').single();
    assert.equal(error, null, error?.message);
    krieger = (data as { id: string }).id;

    const server = createMcpServer(repo, new QueryReader(async () => claude, new SchemaCatalog(async () => claude)), enemies);
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    mcp = new Client({ name: 'test', version: '1' });
    await Promise.all([server.connect(serverSide), mcp.connect(clientSide)]);
  });

  it('uses the configured tenant even when another rules_config row has a schema', async () => {
    const tde5 = new EnemyRepository(async () => claude, APP, 'tde5');
    assert.deepEqual(await tde5.gameSystem(), { tenant: 'tde5', schema: null, attributeCodes: ['le'] });
    await assert.rejects(tde5.createDraft({ name: 'Ork', stats: {} }), /no enemy stat block schema/);
    const missing = new EnemyRepository(async () => claude, APP, 'unseeded');
    assert.deepEqual(await missing.gameSystem(), { tenant: 'unseeded', schema: null, attributeCodes: [] });
  });

  it('describes the schema, the attribute codes and the categories in use', async () => {
    const described = parse(await call('describe_enemy_schema', {}));
    assert.ok(described.fields.some((f: any) => f.key === 'attacks' && f.repeat));
    assert.ok(described.attributeCodes.includes('lep'));
    assert.deepEqual(described.categoriesInUse, ['Fußvolk']);
  });

  it('finds and reads enemies, which players cannot', async () => {
    const hits = parse(await call('search_entities', { query: 'Mholuren', types: ['enemy'] }));
    assert.equal(hits[0].id, krieger);
    assert.equal(hits[0].mention, `[Mholuren-Krieger](mention:enemy/${krieger})`);

    const enemy = parse(await call('get_entity', { type: 'enemy', id: krieger }));
    assert.equal(enemy.stats.lep, 30);
    assert.deepEqual(enemy.variants, []);

    const { data } = await player().from('enemies').select('id');
    assert.deepEqual(data, [], 'players see no enemies');
  });

  it('refuses invalid stats with the field that is wrong', async () => {
    const refused = await call('create_enemy', {
      name: 'Kaputt', stats: { ...kriegerStats, ini: '4/5/20', attacks: [{ id: 'x', name: 'Biss', kind: 'magisch', at: 1, tp: '1W6' }] },
    });
    assert.equal(refused.isError, true);
    const message = (refused.content as any)[0].text as string;
    assert.match(message, /- ini: must be a dice expression/);
    assert.match(message, /- attacks\[0\]\.kind: must be one of nah, fern/);
    const { data } = await gm().from('enemies').select('id').eq('name', 'Kaputt');
    assert.deepEqual(data, [], 'nothing stored');
  });

  it('creates a variant that stores only its overrides, resolved on reading', async () => {
    const result = parse(await call('create_enemy', {
      name: 'Mholuren-Schamane',
      parent_id: krieger,
      stats: {
        asp: 25,
        special: null,
        attacks: [{ id: 'dreizack', at: 10 }, { id: 'strahl', name: 'Wasserstrahl', kind: 'fern', at: 14, tp: '2W6' }],
      },
    }));
    assert.equal(result.created.status, 'draft');
    assert.match(result.review, /\/drafts$/);
    const schamane = result.created.id;

    const { data: row } = await gm().from('enemies').select('stats, parent_id, status').eq('id', schamane).single();
    assert.deepEqual((row as any).stats.attacks[0], { id: 'dreizack', at: 10 }, 'only the override is stored');
    assert.equal((row as any).status, 'draft');

    const read = parse(await call('get_entity', { type: 'enemy', id: schamane }));
    assert.equal(read.base.id, krieger);
    assert.equal(read.stats.lep, 30, 'inherited');
    assert.equal(read.stats.asp, 25);
    assert.equal(read.stats.special, undefined, 'null removed it');
    assert.deepEqual(read.stats.attacks.map((a: any) => [a.id, a.at, a.tp]), [['dreizack', 10, '1W6+4'], ['strahl', 14, '2W6']]);
    assert.deepEqual(read.differsFromBase, ['asp', 'attacks[dreizack].at', 'attacks[strahl]', 'special']);

    const nested = await call('create_enemy', { name: 'Oberschamane', parent_id: schamane, stats: {} });
    assert.equal(nested.isError, true);
    assert.match((nested.content as any)[0].text, /one level deep/);

    const changed = await call('update_draft', { type: 'enemy', id: schamane, stats: { asp: 30 } });
    assert.equal(changed.isError, undefined);
    const again = parse(await call('get_entity', { type: 'enemy', id: schamane }));
    assert.equal(again.stats.asp, 30);
    assert.equal(again.stats.attacks[0].at, 12, 'stats replaced the overrides as a whole');

    const published = await call('update_draft', { type: 'enemy', id: krieger, stats: { lep: 1 } });
    assert.equal(published.isError, true, 'published enemies are read-only');
  });

  it('creates an invented enemy with no stats at all', async () => {
    const result = parse(await call('create_enemy', { name: 'Nebelgeist', stats: {} }));
    assert.equal(result.created.status, 'draft');
    const read = parse(await call('get_entity', { type: 'enemy', id: result.created.id }));
    assert.deepEqual(read.stats, {});
  });

  it('refuses a duplicate name unless asked', async () => {
    const duplicate = await call('create_enemy', { name: 'mholuren-krieger', stats: kriegerStats });
    assert.equal(duplicate.isError, true);
    assert.match((duplicate.content as any)[0].text, /already exists/);
  });

  it('creates a draft NPC from an enemy, attributes and feats included', async () => {
    const result = parse(await call('create_person_from_enemy', { enemy_id: krieger, name: 'Uul', special_as_info: true }));
    const uul = result.created.id;
    assert.equal(result.created.status, 'draft');

    const { data } = await gm().from('people')
      .select('name, status, owner_id, combat_stats, person_attributes(type, current, max), person_feats(rule_id)')
      .eq('id', uul).single();
    const person = data as any;
    assert.equal(person.status, 'draft');
    assert.equal(person.owner_id, CLAUDE);
    assert.deepEqual(person.person_attributes.map((a: any) => a.type).sort(), ['aup', 'kk', 'lep', 'mr', 'mu', 'rs']);
    assert.deepEqual(person.person_feats, [{ rule_id: WUCHTSCHLAG }]);
    assert.equal(person.combat_stats.ini, '10+1W6', 'dice stay in the combat values');
    assert.deepEqual(person.combat_stats.feats, [{ name: 'Unterwasserkampf' }], 'unlinked feats stay by name');
    assert.equal(person.combat_stats.special, undefined, 'special rules became a note');

    const { data: infos } = await gm().from('info_boxes').select('type, content').eq('entity_id', uul);
    assert.deepEqual(infos, [{ type: 'note', content: '**Besonderheiten**\n\nZiehen Opfer unter Wasser.' }]);
  });

  it('matches Talente and Vor-/Nachteile to rules by name when creating an NPC', async () => {
    const skill = 'f0000000-0000-4000-8000-000000000041';
    const advantage = 'f0000000-0000-4000-8000-000000000042';
    const { error: insertError } = await gm().from('rules').insert([
      { id: skill, category: 'skill', name: 'Schwimmen', is_custom: true },
      { id: advantage, category: 'advantage', name: 'Nachtsicht', is_custom: true },
    ]);
    assert.equal(insertError, null);
    const enemy = parse(await call('create_enemy', {
      name: 'Mholur mit Talenten',
      stats: { skills: ['Schwimmen 6', 'Unbekanntes Talent 3'], traits: ['nachtsicht', 'Raubtiergeruch'] },
    }));

    const response = await call('create_person_from_enemy', { enemy_id: enemy.created.id });
    assert.equal(response.isError, undefined, (response.content as any)[0].text);
    const { data: person, error } = await gm().from('people')
      .select('combat_stats, person_skills(rule_id, value), person_advantages(rule_id, level)')
      .eq('id', parse(response).created.id).single();
    assert.equal(error, null);
    assert.deepEqual(person, {
      combat_stats: { skills: ['Unbekanntes Talent 3'], traits: ['Raubtiergeruch'] },
      person_skills: [{ rule_id: skill, value: 6 }],
      person_advantages: [{ rule_id: advantage, level: null }],
    });
  });

  it('creates a draft NPC with the stored feat name after its linked rule is deleted', async () => {
    const ruleId = 'f0000000-0000-4000-8000-000000000033';
    const { error: insertError } = await gm().from('rules')
      .insert({ id: ruleId, category: 'feat', name: 'Alter Regelname', is_custom: true });
    assert.equal(insertError, null);
    const enemy = parse(await call('create_enemy', {
      name: 'Ork mit Regelverweis',
      stats: { feats: [{ ruleId, name: 'Gespeicherte Finte' }] },
    }));
    const { error: deleteError } = await gm().from('rules').delete().eq('id', ruleId);
    assert.equal(deleteError, null);

    const response = await call('create_person_from_enemy', { enemy_id: enemy.created.id });
    assert.equal(response.isError, undefined, (response.content as any)[0].text);
    const { data: person, error } = await gm().from('people').select('combat_stats, person_feats(rule_id)')
      .eq('id', parse(response).created.id).single();
    assert.equal(error, null);
    assert.deepEqual(person, { combat_stats: { feats: [{ name: 'Gespeicherte Finte' }] }, person_feats: [] });
  });
});
