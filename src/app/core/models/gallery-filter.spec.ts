import { convertToParamMap } from '@angular/router';

import { DEFAULT_FILTER, GalleryFilter, galleryQueryParams, parseGalleryFilter, searchArgs } from './gallery-filter';

describe('gallery filter', () => {
  const katun = '11111111-2222-4333-8444-555555555555';
  const docks = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

  it('an empty URL is the default filter', () => {
    expect(parseGalleryFilter(convertToParamMap({}))).toEqual(DEFAULT_FILTER);
  });

  it('round-trips a full filter through the URL', () => {
    const filter: GalleryFilter = {
      kinds: ['scene', 'portrait'],
      tags: [{ type: 'person', id: katun }, { type: 'place', id: docks }],
      children: false,
      untagged: true,
      visibility: 'hidden',
      sort: 'in_game',
    };
    const params = galleryQueryParams(filter);
    expect(params).toEqual({
      kind: 'scene,portrait',
      tag: `person:${katun},place:${docks}`,
      sub: '0',
      untagged: '1',
      visible: 'hidden',
      sort: 'ingame',
    });
    expect(parseGalleryFilter(convertToParamMap(params))).toEqual(filter);
  });

  it('leaves defaults out of the URL', () => {
    expect(galleryQueryParams(DEFAULT_FILTER)).toEqual({});
  });

  it('drops unknown kinds, malformed and repeated tags, and unknown values', () => {
    const filter = parseGalleryFilter(convertToParamMap({
      kind: 'scene,bogus,scene',
      tag: `person:${katun},person:${katun},castle:${docks},place:not-a-uuid,place`,
      visible: 'everyone',
      sort: 'random',
    }));
    expect(filter.kinds).toEqual(['scene']);
    expect(filter.tags).toEqual([{ type: 'person', id: katun }]);
    expect(filter.visibility).toBe('all');
    expect(filter.sort).toBe('uploaded');
  });

  it('builds the search arguments, with the children flag on every tag', () => {
    const args = searchArgs({ ...DEFAULT_FILTER, tags: [{ type: 'place', id: docks }], visibility: 'shared' }, 60, 30);
    expect(args).toEqual({
      p_kinds: null,
      p_tags: [{ type: 'place', id: docks, children: true }],
      p_untagged: false,
      p_shared: true,
      p_sort: 'uploaded',
      p_limit: 30,
      p_offset: 60,
      p_display_first: false,
    });
  });

  it('asks for the display images of the first tag first when told to', () => {
    expect(searchArgs(DEFAULT_FILTER, 0, 13, true).p_display_first).toBeTrue();
  });
});
