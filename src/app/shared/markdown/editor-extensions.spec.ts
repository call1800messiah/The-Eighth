import { Editor } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';

import { createEditorExtensions } from './editor-extensions';
import type { SpotifyMeta, SpotifyRef } from './spotify-links';

const PERSON = '0b6f1a52-4c1e-4c3a-9a61-2f0f7d3c5e11';
const TRACK = '4cOdK2wGLETKBW3PvgPWqT';
const PLACE = '7d1c2e3f-1111-4aaa-8bbb-123456789abc';

describe('editor extensions (Markdown round-trip)', () => {
  let editor: Editor;

  const json = (): any => editor.getJSON();

  function load(markdown: string, lookup?: (ref: SpotifyRef) => Promise<SpotifyMeta | null>): Editor {
    editor?.destroy();
    editor = new Editor({
      element: document.createElement('div'),
      extensions: createEditorExtensions(undefined, { lookup }),
      content: markdown,
      contentType: 'markdown',
    });
    return editor;
  }

  afterEach(() => editor?.destroy());

  it('keeps plain text with single line breaks byte for byte', () => {
    const text = 'Erste Zeile\nZweite Zeile\n\nNeuer Absatz';
    expect(load(text).getMarkdown()).toBe(text);
  });

  it('reads a mention link as a mention node', () => {
    load(`Trifft [Alrik](mention:person/${PERSON}) heute.`);
    const paragraph = json().content[0];
    const mention = paragraph.content.find((node: any) => node.type === 'mention');
    expect(mention.attrs).toEqual(jasmine.objectContaining({
      id: PERSON,
      label: 'Alrik',
      entityType: 'person',
    }));
  });

  it('writes a mention back in the same syntax', () => {
    const text = `Trifft [Alrik](mention:person/${PERSON}) in [Gareth](mention:place/${PLACE}).`;
    expect(load(text).getMarkdown()).toBe(text);
  });

  it('keeps escaped brackets in a mention label', () => {
    const text = `[Alrik \\[der Alte\\]](mention:person/${PERSON})`;
    load(text);
    const mention = json().content[0].content[0];
    expect(mention.attrs['label']).toBe('Alrik [der Alte]');
    expect(editor.getMarkdown()).toBe(text);
  });

  it('leaves ordinary links as links', () => {
    load('Siehe [Wiki](https://example.com/wiki).');
    const marks = json().content[0].content
      .flatMap((node: any) => node.marks ?? [])
      .filter((mark: any) => mark.type === 'link');
    expect(marks.length).toBe(1);
    expect(editor.getMarkdown()).toBe('Siehe [Wiki](https://example.com/wiki).');
  });

  it('round-trips basic formatting', () => {
    const text = '### Titel\n\n**fett** und *kursiv*\n\n- eins\n- zwei';
    expect(load(text).getMarkdown()).toBe(text);
  });

  it('serializes an empty document as an empty string', () => {
    expect(load('').getMarkdown()).toBe('');
  });

  it('inserts a picked mention so it serializes as a link', () => {
    load('Hallo ');
    editor.commands.focus('end');
    editor.commands.insertContent({ type: 'mention', attrs: { id: PERSON, label: 'Alrik', entityType: 'person' } });
    expect(editor.getMarkdown()).toBe(`Hallo [Alrik](mention:person/${PERSON})`);
  });

  describe('Spotify links', () => {
    const paste = (text: string): boolean => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      const event = new ClipboardEvent('paste', { clipboardData: data });
      return !!editor.view.someProp('handlePaste', handler => handler(editor.view, event, new Slice(Fragment.from(editor.schema.text(text)), 0, 0)));
    };
    const spotifyNodes = (): any[] => (json().content ?? [])
      .flatMap((block: any) => block.content ?? [])
      .filter((node: any) => node.type === 'spotifyLink');

    it('reads a Spotify link as a spotifyLink node and writes it canonically', () => {
      load(`[Song – Live – Band](https://open.spotify.com/intl-de/track/${TRACK}?si=x)`);
      expect(spotifyNodes()[0].attrs).toEqual({ kind: 'track', id: TRACK, title: 'Song – Live', subtitle: 'Band' });
      expect(editor.getMarkdown()).toBe(`[Song – Live – Band](https://open.spotify.com/track/${TRACK})`);
    });

    it('round-trips a canonical link next to a mention and an ordinary link', () => {
      const text = `[Song – Band](https://open.spotify.com/track/${TRACK}) mit [Alrik](mention:person/${PERSON}) und [Wiki](https://example.com/wiki).`;
      expect(load(text).getMarkdown()).toBe(text);
      expect(spotifyNodes().length).toBe(1);
    });

    it('gives the label as text', () => {
      load(`[Song – Band](https://open.spotify.com/track/${TRACK})`);
      expect(editor.getText()).toContain('Song – Band');
    });

    it('turns a pasted Spotify URL into a placeholder chip and fills it after the lookup', async () => {
      const lookup = jasmine.createSpy('lookup').and.resolveTo({ title: 'Song', subtitle: 'Band' });
      load('', lookup);
      expect(paste(`https://open.spotify.com/track/${TRACK}?si=x`)).toBeTrue();
      expect(spotifyNodes()[0].attrs.title).toBe('Spotify-Track');
      expect(lookup).toHaveBeenCalledWith({ kind: 'track', id: TRACK });
      await Promise.resolve();
      await Promise.resolve();
      expect(spotifyNodes()[0].attrs).toEqual({ kind: 'track', id: TRACK, title: 'Song', subtitle: 'Band' });
    });

    it('changes nothing when the node is gone before the lookup resolves', async () => {
      let resolve!: (meta: SpotifyMeta) => void;
      load('', () => new Promise<SpotifyMeta>(r => resolve = r));
      paste(`https://open.spotify.com/track/${TRACK}`);
      editor.commands.clearContent();
      resolve({ title: 'Song', subtitle: 'Band' });
      await Promise.resolve();
      await Promise.resolve();
      expect(spotifyNodes().length).toBe(0);
    });

    it('does not touch the view when the editor was destroyed before the lookup resolved', async () => {
      let resolve!: (meta: SpotifyMeta) => void;
      load('', () => new Promise<SpotifyMeta>(r => resolve = r));
      paste(`https://open.spotify.com/track/${TRACK}`);
      const dispatch = spyOn(editor.view, 'dispatch').and.callThrough();
      editor.destroy();
      resolve({ title: 'Song', subtitle: 'Band' });
      await Promise.resolve();
      await Promise.resolve();
      expect(dispatch).not.toHaveBeenCalled();
    });

    it('wins over the link extension when pasting over a selection', () => {
      load('Hallo Welt');
      editor.commands.setTextSelection({ from: 1, to: 6 });
      expect(paste(`https://open.spotify.com/track/${TRACK}`)).toBeTrue();
      const types = JSON.stringify(json());
      expect(spotifyNodes().length).toBe(1);
      expect(types).not.toContain('"link"');
    });

    it('keeps the placeholder when the lookup finds nothing', async () => {
      load('', () => Promise.resolve(null));
      paste(`https://open.spotify.com/track/${TRACK}`);
      await Promise.resolve();
      await Promise.resolve();
      expect(spotifyNodes()[0].attrs.title).toBe('Spotify-Track');
    });

    it('does not intercept a paste with more than the link', () => {
      load('');
      expect(paste(`hör mal https://open.spotify.com/track/${TRACK}`)).toBeFalse();
      expect(spotifyNodes().length).toBe(0);
    });

    it('leaves a paste into a code block to the code block', () => {
      load('```\nalt\n```');
      editor.commands.setTextSelection(3);
      expect(editor.state.selection.$from.parent.type.name).toBe('codeBlock');
      const before = json();
      expect(paste(`https://open.spotify.com/track/${TRACK}`)).toBeFalse();
      expect(json()).toEqual(before);
    });

    describe('pasting a rendered chip', () => {
      const chip = (inner: string, kind = 'track', id = TRACK) =>
        `<p><span class="spotify-link" data-spotify-kind="${kind}" data-spotify-id="${id}">${inner}</span></p>`;
      const play = '<button type="button" class="btn-text spotify-play" data-spotify-action="play">Song – Live – Band</button>';
      const queue = '<button type="button" class="btn-icon small borderless spotify-queue" data-spotify-action="queue" title="Als Nächstes">+</button>';
      const canonical = `[Song – Live – Band](https://open.spotify.com/track/${TRACK})`;

      it('keeps a chip without buttons', () => {
        load('');
        editor.view.pasteHTML(chip('Song – Live – Band'));
        expect(spotifyNodes()[0].attrs).toEqual({ kind: 'track', id: TRACK, title: 'Song – Live', subtitle: 'Band' });
        expect(editor.getMarkdown()).toBe(canonical);
      });

      it('keeps a chip with play and queue buttons', () => {
        load('');
        editor.view.pasteHTML(chip(play + queue));
        expect(spotifyNodes()[0].attrs).toEqual({ kind: 'track', id: TRACK, title: 'Song – Live', subtitle: 'Band' });
        expect(editor.getMarkdown()).toBe(canonical);
      });

      it('keeps a chip in the redesigned markup (title, artist and kind in their own spans)', () => {
        load('');
        const redesigned = '<button type="button" class="te-sp" data-spotify-action="play" title="Abspielen">'
          + '<span class="te-sp__play"></span><span class="te-sp__title">Song – Live</span> <span class="te-sp__by">Band</span></button>'
          + '<button type="button" class="te-spq__next" data-spotify-action="queue" title="Als Nächstes"></button>';
        editor.view.pasteHTML(chip(redesigned));
        expect(spotifyNodes()[0].attrs).toEqual({ kind: 'track', id: TRACK, title: 'Song – Live', subtitle: 'Band' });
        expect(editor.getMarkdown()).toBe(canonical);
      });

      it('keeps an album chip without taking its kind tag into the title', () => {
        load('');
        const album = '<button type="button" class="te-sp" data-spotify-action="play"><span class="te-sp__play"></span>'
          + '<span class="te-sp__title">Platte</span> <span class="te-sp__kind">Album</span></button>';
        editor.view.pasteHTML(chip(album, 'album'));
        expect(spotifyNodes()[0].attrs).toEqual({ kind: 'album', id: TRACK, title: 'Platte', subtitle: '' });
      });

      it('marks the chip as the redesigned editor atom', () => {
        load('');
        editor.view.pasteHTML(chip('Song – Band'));
        expect(editor.view.dom.querySelector('span.spotify-link')!.classList).toContain('te-spatom');
      });

      it('falls back to text for an invalid chip', () => {
        load('');
        editor.view.pasteHTML(chip('Song', 'artist'));
        editor.view.pasteHTML(chip('Song', 'track', 'short'));
        expect(spotifyNodes().length).toBe(0);
      });

      it('puts no bare id, title or kind attributes on the chip', () => {
        load('');
        editor.view.pasteHTML(chip('Song – Band'));
        const span = editor.view.dom.querySelector('span.spotify-link')!;
        expect(span.getAttribute('data-spotify-id')).toBe(TRACK);
        expect(span.hasAttribute('id')).toBeFalse();
        expect(span.hasAttribute('title')).toBeFalse();
        expect(span.hasAttribute('kind')).toBeFalse();
        expect(span.hasAttribute('subtitle')).toBeFalse();
      });
    });

    it('pastes a Spotify URI as an album chip', () => {
      load('');
      expect(paste(`spotify:album:${TRACK}`)).toBeTrue();
      expect(spotifyNodes()[0].attrs).toEqual(jasmine.objectContaining({ kind: 'album', title: 'Spotify-Album' }));
    });
  });
});
