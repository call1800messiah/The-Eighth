import { Node, mergeAttributes, type AnyExtension, type MarkdownToken } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import Mention, { MentionOptions } from '@tiptap/extension-mention';
import { Markdown } from '@tiptap/markdown';
import { Marked, marked as globalMarked } from 'marked';

import { MENTION_LINK_START, MentionEntityType, formatMention, unescapeMentionLabel } from './mentions';
import {
  SPOTIFY_LINK_MARKER,
  SPOTIFY_LINK_START,
  SpotifyKind,
  SpotifyMeta,
  SpotifyRef,
  formatSpotifyLink,
  parseSpotifyUrl,
  placeholderTitle,
  spotifyLabel,
  splitSpotifyLabel,
} from './spotify-links';

/**
 * A mention as an inline node that reads and writes the
 * `[Label](mention:type/uuid)` link syntax. It has its own tokenizer, which
 * marked runs before the built-in link one, so ordinary links stay links.
 */
export const MarkdownMention = Mention.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      entityType: {
        default: 'person',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-mention-type'),
        renderHTML: (attributes: { entityType: string }) => ({ 'data-mention-type': attributes.entityType }),
      },
    };
  },

  markdownTokenName: 'mention',

  markdownTokenizer: {
    name: 'mention',
    level: 'inline',
    start: (src: string) => {
      const index = src.indexOf('](mention:');
      return index < 0 ? -1 : src.lastIndexOf('[', index);
    },
    tokenize: (src: string) => {
      const match = MENTION_LINK_START.exec(src);
      if (!match) {
        return undefined;
      }
      return {
        type: 'mention',
        raw: match[0],
        label: unescapeMentionLabel(match[1]),
        entityType: match[2],
        entityId: match[3].toLowerCase(),
      };
    },
  },

  parseMarkdown: (token: MarkdownToken, helpers) => helpers.createNode('mention', {
    id: token['entityId'],
    label: token['label'],
    entityType: token['entityType'],
  }),

  renderMarkdown: (node) => formatMention({
    entityType: node.attrs?.['entityType'] as MentionEntityType,
    entityId: node.attrs?.['id'] ?? '',
    label: node.attrs?.['label'] ?? '',
  }),
});

export interface SpotifyLinkOptions {
  /** Finds title and artist of a pasted link; null (or a rejection) keeps the placeholder. */
  lookup?: (ref: SpotifyRef) => Promise<SpotifyMeta | null>;
}


/**
 * A Spotify play link as an inline chip. It reads and writes
 * `[Title – Artist](https://open.spotify.com/track/<id>)`, an ordinary link
 * that works outside the app. Pasting one URL (or `spotify:` URI) inserts a
 * chip with a placeholder title and fills it in once the lookup answers.
 */
export const SpotifyLinkNode = Node.create<SpotifyLinkOptions>({
  name: 'spotifyLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  // Above Link (1000), so its paste handler and autolink never take a pasted Spotify URL first.
  priority: 1001,

  addOptions() {
    return { lookup: undefined };
  },

  addAttributes() {
    const label = (element: HTMLElement) => {
      // A pasted chip in the redesigned markup: title and artist in their own spans, a kind tag to leave out.
      const title = element.querySelector('.te-sp__title');
      if (title) {
        const by = element.querySelector('.te-sp__by');
        return spotifyLabel({ title: (title.textContent ?? '').trim(), subtitle: (by?.textContent ?? '').trim() });
      }
      const play = element.querySelector('.spotify-play');
      if (play) {
        return (play.textContent ?? '').trim();
      }
      const clone = element.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('button').forEach(button => button.remove());
      return (clone.textContent ?? '').trim();
    };
    return {
      kind: {
        default: 'track',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-spotify-kind'),
        renderHTML: () => ({}),
      },
      id: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-spotify-id'),
        renderHTML: () => ({}),
      },
      title: {
        default: '',
        parseHTML: (element: HTMLElement) => splitSpotifyLabel(label(element)).title,
        renderHTML: () => ({}),
      },
      subtitle: {
        default: '',
        parseHTML: (element: HTMLElement) => splitSpotifyLabel(label(element)).subtitle,
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{
      tag: 'span.spotify-link',
      getAttrs: (element: HTMLElement) => /^(track|album|playlist)$/.test(element.getAttribute('data-spotify-kind') ?? '')
        && /^[A-Za-z0-9]{22}$/.test(element.getAttribute('data-spotify-id') ?? '')
        ? null : false,
    }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, {
      class: 'spotify-link te-spatom',
      'data-spotify-kind': node.attrs['kind'],
      'data-spotify-id': node.attrs['id'],
    }), spotifyLabel(node.attrs as SpotifyMeta)];
  },

  renderText: ({ node }) => spotifyLabel(node.attrs as SpotifyMeta),

  markdownTokenName: 'spotifyLink',

  markdownTokenizer: {
    name: 'spotifyLink',
    level: 'inline',
    start: (src: string) => {
      const index = src.indexOf(SPOTIFY_LINK_MARKER);
      return index < 0 ? -1 : src.lastIndexOf('[', index);
    },
    tokenize: (src: string) => {
      const match = SPOTIFY_LINK_START.exec(src);
      if (!match) {
        return undefined;
      }
      return {
        type: 'spotifyLink',
        raw: match[0],
        label: unescapeMentionLabel(match[1]),
        kind: match[2],
        id: match[3],
      };
    },
  },

  parseMarkdown: (token: MarkdownToken, helpers) => helpers.createNode('spotifyLink', {
    kind: token['kind'],
    id: token['id'],
    ...splitSpotifyLabel(token['label']),
  }),

  renderMarkdown: (node) => formatSpotifyLink({
    kind: node.attrs?.['kind'] as SpotifyKind,
    id: node.attrs?.['id'] ?? '',
    title: node.attrs?.['title'] ?? '',
    subtitle: node.attrs?.['subtitle'] ?? '',
  }),

  addProseMirrorPlugins() {
    const type = this.type;
    const lookup = this.options.lookup;

    const fill = async (view: EditorView, ref: SpotifyRef) => {
      let meta: SpotifyMeta | null = null;
      try {
        meta = lookup ? await lookup(ref) : null;
      } catch {
        meta = null;
      }
      if (!meta || view.isDestroyed) {
        return;
      }
      const placeholder = placeholderTitle(ref.kind);
      let found: { pos: number; attrs: Record<string, unknown> } | undefined;
      view.state.doc.descendants((node, pos) => {
        if (found) {
          return false;
        }
        if (node.type === type && node.attrs['kind'] === ref.kind && node.attrs['id'] === ref.id
          && node.attrs['title'] === placeholder && !node.attrs['subtitle']) {
          found = { pos, attrs: node.attrs };
        }
        return true;
      });
      if (found) {
        view.dispatch(view.state.tr.setNodeMarkup(found.pos, undefined, { ...found.attrs, ...meta }));
      }
    };

    return [
      new Plugin({
        key: new PluginKey('spotify-link-paste'),
        props: {
          handlePaste: (view, event) => {
            const ref = parseSpotifyUrl(event.clipboardData?.getData('text/plain') ?? '');
            // Where a chip can't go (a code block takes only text), the
            // paste stays the plain URL instead of splitting the block.
            const { $from } = view.state.selection;
            if (!ref || !$from.parent.canReplaceWith($from.index(), $from.index(), type)) {
              return false;
            }
            const node = type.create({ ...ref, title: placeholderTitle(ref.kind), subtitle: '' });
            view.dispatch(view.state.tr.replaceSelectionWith(node, false).scrollIntoView());
            void fill(view, ref);
            return true;
          },
        },
      }),
    ];
  },
});


/**
 * Stored text keeps single line breaks as plain newlines, which is what the
 * texts written before the editor contain. The renderer treats them as line
 * breaks (`breaks: true`), so no trailing-space syntax is needed.
 */
const PlainHardBreak = HardBreak.extend({
  renderMarkdown: () => '\n',
});


export function createEditorExtensions(
  suggestion?: Partial<MentionOptions['suggestion']>,
  spotify?: SpotifyLinkOptions,
): AnyExtension[] {
  return [
    StarterKit.configure({
      hardBreak: false,
      heading: { levels: [1, 2, 3] },
      link: {
        autolink: true,
        openOnClick: false,
        protocols: [],
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      },
      // No Markdown for underline; the stored text would lose it.
      underline: false,
    }),
    PlainHardBreak,
    MarkdownMention.configure({
      HTMLAttributes: { class: 'mention' },
      renderText: ({ node }) => node.attrs['label'] ?? '',
      renderHTML: ({ options, node }) => ['span', options.HTMLAttributes, node.attrs['label'] ?? ''],
      suggestion: { char: '@', ...suggestion },
    }),
    SpotifyLinkNode.configure({ lookup: spotify?.lookup }),
    Markdown.configure({
      // A private instance: the extension registers its tokenizers on
      // whatever instance it gets, and every editor would add them again to
      // the global one.
      marked: new Marked() as unknown as typeof globalMarked,
      markedOptions: { breaks: true, gfm: true },
    }),
  ];
}
