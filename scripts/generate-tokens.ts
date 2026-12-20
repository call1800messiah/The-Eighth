// npm run tokens            writes src/scss/tokens/ from docs/design/tokens.json
// npm run tokens -- --check  writes nothing, exits 1 if the committed files are stale
import * as fs from 'node:fs';
import * as path from 'node:path';
import { generateTokens } from './generate-tokens.lib.ts';

const SOURCE = 'docs/design/tokens.json';
const OUT = 'src/scss/tokens';

const generated = generateTokens(JSON.parse(fs.readFileSync(SOURCE, 'utf8')));
const files: Record<string, string> = { [path.join(OUT, '_shared.scss')]: generated.shared };
for (const [tenant, content] of Object.entries(generated.themes)) {
  files[path.join(OUT, 'themes', `_${tenant}.scss`)] = content;
}

if (process.argv.includes('--check')) {
  const stale = Object.entries(files)
    .filter(([file, content]) => !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content)
    .map(([file]) => file);
  if (stale.length) {
    console.error(`Stale token files (run npm run tokens):\n${stale.join('\n')}`);
    process.exit(1);
  }
  console.log('Token files are up to date.');
} else {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    console.log(`Wrote ${file}`);
  }
}
