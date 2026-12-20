// Turns docs/design/tokens.json (the design system export) into SCSS files
// of CSS custom properties: one shared file and one theme file per tenant.

type ThemedValue = string | Record<string, string>;

interface Token {
  name: string;
  value: ThemedValue;
  usage?: string;
}

interface TypeStyle {
  name: string;
  fontSize: string;
  lineHeight: number;
  fontWeight: number;
}

export interface TokensJson {
  color: { themes: { id: string; name: string }[]; tokens: Token[] };
  type: {
    families: Record<string, string>;
    groups: { name: string; family: string; styles: TypeStyle[] }[];
  };
  spacing: { tokens: Token[] };
  radius: { tokens: Token[] };
  size: { tokens: Token[] };
}

export interface GeneratedTokens {
  shared: string;
  /** Keyed by tenant name. */
  themes: Record<string, string>;
}

/** Design theme id → tenant (body class) name. */
export const THEME_MAP: Record<string, string> = {
  'das-achte': 'the-eighth',
  tde5: 'tde5',
};

const HEADER = '// Generated from docs/design/tokens.json — do not edit, run npm run tokens\n';

const isThemeToken = (token: Token) => /^Theme:/.test(token.usage ?? '');

function valueFor(token: Token, themeId: string, known: Set<string>): string {
  const value = typeof token.value === 'string' ? token.value : token.value[themeId];
  if (value === undefined) {
    throw new Error(`Token ${token.name} has no value for theme ${themeId}`);
  }
  // tokens.json writes a reference to another token as {name}.
  return value.replace(/\{([a-z0-9-]+)\}/g, (_, name: string) => {
    if (!known.has(name)) {
      throw new Error(`Token ${token.name} refers to unknown token ${name}`);
    }
    return `var(--${name})`;
  });
}

function block(selector: string, lines: string[]): string {
  return `${selector} {\n${lines.map(line => `  ${line}`).join('\n')}\n}\n`;
}

export function generateTokens(json: TokensJson): GeneratedTokens {
  const themeIds = json.color.themes.map(theme => theme.id);
  for (const id of themeIds) {
    if (!THEME_MAP[id]) {
      throw new Error(`Theme ${id} has no tenant in THEME_MAP`);
    }
  }
  const baseTheme = themeIds[0];
  const known = new Set([...json.color.tokens, ...json.spacing.tokens, ...json.radius.tokens, ...json.size.tokens].map(token => token.name));

  const themed = new Set(json.color.tokens.filter(isThemeToken).map(token => token.name));
  for (const token of json.color.tokens) {
    if (isThemeToken(token)) {
      continue;
    }
    // A shared token resolves its var() once, on :root, to the base theme's
    // value; a body.<tenant> override would never reach it.
    for (const [, ref] of JSON.stringify(token.value).matchAll(/\{([a-z0-9-]+)\}/g)) {
      if (themed.has(ref)) {
        throw new Error(`Shared token ${token.name} refers to theme token ${ref}`);
      }
    }
    const values = new Set(themeIds.map(id => valueFor(token, id, known)));
    if (values.size > 1) {
      throw new Error(`Token ${token.name} differs between themes but is not marked "Theme:"`);
    }
  }

  const sharedLines = [
    ...json.color.tokens.map(token => `--${token.name}: ${valueFor(token, baseTheme, known)};`),
    ...[...json.spacing.tokens, ...json.radius.tokens, ...json.size.tokens]
      .map(token => `--${token.name}: ${valueFor(token, baseTheme, known)};`),
    ...Object.entries(json.type.families).map(([family, stack]) => `--font-${family}: ${stack};`),
    ...json.type.groups.flatMap(group => group.styles.map(style =>
      `--text-${style.name}: ${style.fontWeight} ${style.fontSize}/${style.lineHeight} var(--font-${group.family});`,
    )),
  ];

  const themes: Record<string, string> = {};
  for (const id of themeIds) {
    const tenant = THEME_MAP[id];
    const lines = json.color.tokens
      .filter(isThemeToken)
      .map(token => `--${token.name}: ${valueFor(token, id, known)};`);
    themes[tenant] = HEADER + block(`body.${tenant}`, lines);
  }

  return { shared: HEADER + block(':root', sharedLines), themes };
}
