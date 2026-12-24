import { parseWorld } from '../docs/js/worldlang.js';
import { CATEGORIES } from '../docs/js/docs.js';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import fs from 'fs';

let fails = 0;
// 1. every shipped world parses cleanly
for (const f of fs.readdirSync(path.join(root, 'docs/worlds')).filter(f => f.endsWith('.world'))) {
  const r = parseWorld(fs.readFileSync(path.join(root, 'docs/worlds', f), 'utf8'));
  if (!r.ok) fails++;
  console.log(r.ok ? 'PASS' : 'FAIL', f, r.errors.map(e => e.line + ':' + e.message).join('; '));
}

// 2. every documented example has no syntax errors when its referenced names exist
const prelude = [
  'box a at 0 0 0 size 1 1 1', 'box b at 0 0 0 size 1 1 1', 'light lamp at 0 0 0', 'box door at 0 0 0 size 1 1 1',
  'box heli_body at 0 0 0 size 1 1 1', 'box rotor at 0 0 0 size 1 1 1', 'box crate at 0 0 0 size 1 1 1',
  'box fw_hub at 0 0 0 size 1 1 1', 'box fw_spoke at 0 0 0 size 1 1 1', 'box tiki_1 at 0 0 0 size 1 1 1',
  'box moon at 0 0 0 size 1 1 1', 'box balloon at 0 0 0 size 1 1 1', 'box gate at 0 0 0 size 1 1 1',
  'box rocket at 0 0 0 size 1 1 1', 'box heli at 0 0 0 size 1 1 1', 'box truck at 0 0 0 size 1 1 1',
  'box boat at 0 0 0 size 1 1 1', 'box tower at 0 0 0 size 1 1 1', 'box car at 0 0 0 size 1 1 1',
  'path heli_route points 0 0 0 1 1 1 2 2 2 closed', 'path route points 0 0 0 1 1 1 closed',
  'box heli_body at 0 0 0 size 1 1 1', 'box heli_tail at 0 0 0 size 1 1 1'
].join('\n');
const hard = /unknown command|unknown option|expected|needs|must|expects|must be|only 'key'|inside a cinematic|is missing|axis|ease|kind|texture|preset|path needs|start must|too many|bad schema/;
let exBad = 0, exTotal = 0;
for (const c of CATEGORIES) for (const cmd of c.commands) {
  exTotal++;
  const src = prelude + '\n' + cmd.example + '\n';
  const r = parseWorld(src);
  const errs = r.errors.filter(e => e.message && !/does not match|is not defined|looks at unknown|duplicate|missing 'end'|no key frames|needs a time|key needs/.test(e.message));
  const real = errs.filter(e => hard.test(e.message) && !/(needs 'at|needs 'look|needs a name)/.test(e.message) && !/key needs/.test(e.message));
  if (real.length) { exBad++; console.log('EXAMPLE', JSON.stringify(cmd.example.slice(0, 70)), JSON.stringify(real)); }
}
console.log(`docs examples checked: ${exTotal}, with syntax errors: ${exBad}`);

// 3. error reporting with line numbers
const bad = parseWorld('world "x"\nbox a at 0 0 0 size 1 1 1\nanimate a wobble to 1 2 3\nbox a at 0 0 0 size 1 1 1\nplayer at 0 1 0 jump\nstart cinematic nope');
console.log('error case:', JSON.stringify(bad.errors));
if (bad.errors.length < 4) fails++;

// 4. scatter determinism and counts
const s1 = parseWorld('seed 9\nscatter t within 0 0 10 10 kind box count 25 footprint 1 2 hrange 2 3 colors red blue');
const s2 = parseWorld('seed 9\nscatter t within 0 0 10 10 kind box count 25 footprint 1 2 hrange 2 3 colors red blue');
console.log('scatter count', s1.scene.objects.length, 'deterministic', JSON.stringify(s1.scene.objects[0].pos) === JSON.stringify(s2.scene.objects[0].pos));

// 5. cinematic structure
const c = parseWorld(fs.readFileSync(path.join(root, 'docs/worlds/harbor-dusk.world'), 'utf8')).scene.cinematics.flyover;
console.log('cinematic', c.name, c.duration, c.mode, c.keys.length, c.keys.map(k => k.t).join(','));

console.log(fails ? 'FAILURES: ' + fails : 'ALL CORE CHECKS PASSED');
process.exitCode = fails ? 1 : 0;
