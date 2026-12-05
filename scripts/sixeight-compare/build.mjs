// Builds index.html: the 6/8 count-in comparison page with the team's count voice embedded (works from file://).
// Run: node scripts/sixeight-compare/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const voices = join(here, '..', '..', 'public', 'voices', 'count');
const manifest = JSON.parse(readFileSync(join(voices, 'manifest.json'), 'utf8'));
const words = {};
for (const n of ['1', '2', '3', '4', '5', '6']) words[n] = readFileSync(join(voices, `${n}.wav`)).toString('base64');
const voice = { words, lead: manifest.beatOffset ?? {} };
const html = readFileSync(join(here, 'template.html'), 'utf8').replace('/*VOICE*/{}', JSON.stringify(voice));
writeFileSync(join(here, 'index.html'), html);
console.log('wrote', join(here, 'index.html'));
