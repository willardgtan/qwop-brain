// Runs brains alone from both normal starts, replays each race through the game's own update function,
// and prints 10 m splits and 60 races with random key slips.
// Usage: npm run check -- brains/natural-38.57.json [more brains]
import { openGame, read } from './browser.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.log('Usage: npm run check -- brains/natural-38.57.json');
  process.exit(1);
}

function measure({ brain, hold }) {
  const g = SIM.g,
    agent = POLICY.load(brain),
    KEYS = [1, 2, 4, 8, 5, 9, 6, 10, 0];
  const over = () => g.fallen || g.jumpLanded,
    time = () => (g.jumpLanded && !g.fallen ? SIM.S.n / 30 : 0);

  const clean = [];
  for (let t = 0; t < 2; t++) {
    SIM.reset(); // the game's two slightly different starting states take turns
    const marks = [],
      keys = [];
    let k = 0;
    for (let i = 0; i < 2400 && !over(); i++) {
      if (i % hold === 0) k = agent.act();
      SIM.step(k);
      keys.push(k);
      while (marks.length < 9 && SIM.x() / 10 >= (marks.length + 1) * 10) marks.push(SIM.S.n / 30);
    }
    marks.push(time());
    clean.push({ time: time(), splits: marks.map((v, j) => v - (j ? marks[j - 1] : 0)), keys });
  }
  // The starts take turns, so a race that only works from its own start finishes 2 of 4 replays.
  for (const c of clean) c.replays = CHECK.replay(c.keys, 4).map((r) => (r.finished ? r.gameClock : 0));

  let seed = 77;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 9; i++) random();
  const slips = [];
  for (let t = 0; t < 60; t++) {
    SIM.reset();
    const slip = {};
    for (let q = 0; q < 1 + (t % 4); q++) slip[Math.floor(random() * 1200)] = KEYS[Math.floor(random() * 9)];
    let k = 0;
    for (let i = 0; i < 2400 && !over(); i++) {
      if (i % hold === 0) k = agent.act();
      SIM.step(i in slip ? slip[i] : k);
    }
    slips.push(time());
  }
  return { clean, slips };
}

let bad = 0;
for (const f of files) {
  const brain = read(f),
    hold = +(process.env.HOLD || brain.hold || 1);
  const { page, close } = await openGame(['policy.js', 'check.js']);
  const { clean, slips } = await page.evaluate(measure, { brain, hold });
  await close();
  console.log(`\n${f} (chooses keys every ${hold} update${hold > 1 ? 's' : ''})`);
  clean.forEach((c, i) => {
    const ok = c.replays.filter(Boolean);
    if (!c.time || !ok.length) bad++;
    console.log(
      `  start ${i + 1}: ${c.time ? c.time.toFixed(2) + ' s' : 'fell'}, official replays ${ok.length} of 4${ok.length ? ', game clock ' + ok[0].toFixed(2) + ' s' : ''}`,
    );
    console.log(`    10 m splits: ${c.splits.map((v) => v.toFixed(2)).join(' ')}`);
  });
  const done = slips.filter(Boolean).sort((a, b) => a - b);
  console.log(
    `  with 1 to 4 random key slips: finished ${done.length} of 60, middle ${(done[done.length >> 1] || 0).toFixed(2)} s`,
  );
}
process.exit(bad ? 1 : 0);
