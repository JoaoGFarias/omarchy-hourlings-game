// The base game, read the way the page reads it, for the tests.
import fs from 'node:fs';
import { loadPacks } from '../src/packs.js';
export const baseText = fs.readFileSync(new URL('../src/base-pack.json', import.meta.url), 'utf8');
export const marshText = fs.readFileSync(new URL('./moonmarsh.json', import.meta.url), 'utf8');       // a link to the example, so that a copy of the tests has it
export const base = (...more) => loadPacks([baseText, ...more.map(p => typeof p === 'string' ? p : JSON.stringify(p))]);
