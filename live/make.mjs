// Makes a script that runs a brain on the real game page, reacting live.
// Usage: node live/make.mjs brains/natural-38.57.json   (writes live/natural-38.57.js)
import fs from 'fs';

const file = process.argv[2],
  brain = JSON.parse(fs.readFileSync(file, 'utf8')),
  shapes = [],
  parts = [];
for (const [w, bias, gain, shift] of brain.action_value) {
  shapes.push([w.length, w[0].length]);
  parts.push(...w.flat(), ...bias.map((v) => Math.max(-1e30, Math.min(1e30, v))), ...(gain ? [...gain, ...shift] : []));
}
const name = brain.name || file.replace(/^.*[\\/]|\.json$/g, '');
const data = {
  name,
  hold: brain.hold || +(process.env.HOLD || 1),
  shapes,
  weights: Buffer.from(Float32Array.from(parts).buffer).toString('base64'),
};
const out = `live/${name}.js`;
fs.writeFileSync(
  out,
  fs.readFileSync(new URL('template.js', import.meta.url), 'utf8').replace('__BRAIN__', () => JSON.stringify(data)),
);
console.log(`${out}: ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
