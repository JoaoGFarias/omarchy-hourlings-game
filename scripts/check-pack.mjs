// Checks packs as the game does, before you share them:  npm run check-pack -- examples/moonmarsh.json [more.json]
import fs from 'node:fs';
import { loadPacks } from '../src/packs.js';

const read = name => fs.readFileSync(name, 'utf8');
const files = process.argv.slice(2);
if (!files.length) {
  console.error('Name one or more pack files, with the packs they need.');
  process.exit(2);
}

const WORDS = new Function(`${read(new URL('../src/words.js', import.meta.url))}\nreturn WORDS.en;`)();
const said = ({ path, key, gaps = {}, hint }) => {
  const fill = (text, all) => text.replace(/\{(\w+)\}/g, (_, name) => all[name] ?? '');
  return `${path ? `${path}: ` : ''}${fill(WORDS[`bad_${key}`], gaps)}${hint ? ` ${fill(WORDS.didYouMean, { hint })}` : ''}`;
};

const { packs, clashes } = loadPacks([read(new URL('../src/base-pack.json', import.meta.url)), ...files.map(read)]);
packs.slice(1).forEach((p, i) => {
  console.log(`${p.state === 'on' ? 'good' : 'BAD '} ${files[i]} ${p.id} ${p.version}, changes ${p.affects}`);
  for (const e of p.errors) console.log(`  problem: ${said(e)}`);
  for (const e of p.warnings) console.log(`  note: ${said(e)}`);
});

for (const { target, path, first, last } of clashes)
  console.log(`note: ${first} and ${last} both set ${target} ${path}. The later one counts.`);
process.exitCode = packs.every(p => p.state === 'on') ? 0 : 1;
