import { readFile, writeFile } from 'node:fs/promises';
import { buildTokenCss, type TokenSource } from './tokens.ts';

const source = await readFile(new URL('../tokens/tokens.json', import.meta.url), 'utf8');
const css = buildTokenCss(JSON.parse(source) as TokenSource);

await writeFile(new URL('../tokens/tokens.css', import.meta.url), css);
console.log('Generated landing token CSS.');
