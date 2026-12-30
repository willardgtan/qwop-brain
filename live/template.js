// Runs a QWOP brain on the real game page, reacting live. Nothing is planned ahead.
// Open https://foddy.net/legacy/Athletics.html, open the browser console, paste this whole file and press Enter.
// It reloads the game in a frame, starts a race, and before every game update looks at the runner and presses keys.
// Keep the tab visible: browsers slow hidden tabs down.
(async () => {
  const BRAIN = __BRAIN__; // { name, hold, shapes, weights } with the weights as base64 of 32-bit numbers
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- the brain ----
  const PARTS = [
    'head',
    'joints',
    'leftArm',
    'leftCalf',
    'leftFoot',
    'leftForearm',
    'leftThigh',
    'rightArm',
    'rightCalf',
    'rightFoot',
    'rightForearm',
    'rightThigh',
    'torso',
  ];
  const JOINTS = [
    'leftAnkle',
    'leftElbow',
    'leftHip',
    'leftKnee',
    'leftShoulder',
    'neck',
    'rightAnkle',
    'rightElbow',
    'rightHip',
    'rightKnee',
    'rightShoulder',
  ];
  const ACTIONS = [3, 5, 9, 1, 6, 10, 2, 12, 4, 8, 0]; // keys added together: 1 = Q, 2 = W, 4 = O, 8 = P
  const raw = atob(BRAIN.weights),
    bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const all = new Float32Array(bytes.buffer),
    layers = [];
  let from = 0;
  const take = (n) => all.subarray(from, (from += n));
  BRAIN.shapes.forEach(([rows, cols], n) =>
    layers.push({
      rows,
      cols,
      w: take(rows * cols),
      bias: take(rows),
      ...(n < BRAIN.shapes.length - 1 && { gain: take(rows), shift: take(rows) }),
    }),
  );

  const body = (game, name) => game[name]._components.get('physicsBody', false);
  function look(game) {
    const torso = body(game, 'torso'),
      torsoX = torso.getPosition().x,
      out = [];
    for (const name of PARTS) {
      if (name === 'joints') {
        for (const j of JOINTS) out.push(game[j].getJointAngle());
        continue;
      }
      const b = body(game, name),
        p = b.getPosition(),
        v = b.getLinearVelocity();
      out.push(b.getAngle(), v.x, v.y, p.x - torsoX, p.y);
    }
    if (BRAIN.shapes[0][1] > 71) {
      const cut = (v) => Math.max(-3, Math.min(3, v)),
        x = torso.getWorldCenter().x,
        top = body(game, 'hurdleTop');
      const h = body(game, 'hurdleBase').getPosition().x - x,
        f = 1000 - x;
      out.push(
        cut(h / 10),
        cut(h / 50),
        h > -60 ? cut((top.getPosition().y - 8.8) / 3) : 0,
        h > -60 ? cut(top.getAngle()) : 0,
        cut(f / 10),
        cut(f / 50),
      );
    }
    return out;
  }
  function choose(game) {
    let h = look(game);
    layers.forEach((l, n) => {
      const out = new Float64Array(l.rows);
      for (let i = 0; i < l.rows; i++) {
        let s = l.bias[i];
        for (let j = 0; j < l.cols; j++) s += l.w[i * l.cols + j] * h[j];
        out[i] = s;
      }
      if (n < layers.length - 1) {
        let mean = 0,
          sd = 0;
        for (const v of out) mean += v;
        mean /= out.length;
        for (const v of out) sd += (v - mean) ** 2;
        sd = Math.sqrt(sd / out.length + 1e-12);
        for (let j = 0; j < out.length; j++) out[j] = Math.max(0, ((out[j] - mean) / sd) * l.gain[j] + l.shift[j]);
      }
      h = out;
    });
    let best = 0;
    for (let i = 1; i < h.length; i++) if (h[i] > h[best]) best = i;
    return ACTIONS[best];
  }

  // ---- the page ----
  const page = location.pathname;
  document.body.innerHTML =
    '<h2 id="clock" style="font-family:sans-serif">Loading...</h2><iframe id="game" style="border:0;width:1100px;height:640px"></iframe>';
  const frame = document.getElementById('game'),
    clock = document.getElementById('clock');
  frame.src = page;
  await new Promise((r) => (frame.onload = r));
  const w = frame.contentWindow;

  // The game keeps its main object private, so catch it as it sets up the runner's right ankle.
  w.Object.defineProperty(w.Object.prototype, 'rightAnkle', {
    configurable: true,
    get: () => undefined,
    set(v) {
      w.__game = this;
      delete w.Object.prototype.rightAnkle;
      this.rightAnkle = v;
    },
  });
  while (!w.__game) await wait(100);
  await wait(1000);
  const game = w.__game,
    canvas = w.document.querySelector('canvas'),
    box = canvas.getBoundingClientRect();
  for (const type of ['mousemove', 'mousedown', 'mouseup', 'click'])
    canvas.dispatchEvent(
      new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: box.x + 320, clientY: box.y + 285, view: w }),
    );
  await wait(300);

  const key = (letter, type) => {
    const e = new w.KeyboardEvent(type, { key: letter, bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { get: () => letter.toUpperCase().charCodeAt(0) });
    w.document.dispatchEvent(e);
  };
  let held = 0,
    keys = 0,
    at = -1;
  const hold = (k) => {
    'qwop'.split('').forEach((letter, i) => {
      if ((k ^ held) & (1 << i)) key(letter, k & (1 << i) ? 'keydown' : 'keyup');
    });
    held = k;
  };

  // Just before each game update, the brain looks and presses. The update itself is not changed.
  const update = game.update;
  game.update = function (dt) {
    if (at >= 0 && !game.gameEnded) {
      if (at % BRAIN.hold === 0) keys = choose(game);
      hold(keys);
      at++;
    }
    return update.call(this, dt);
  };

  window.__runs = [];
  for (let t = 0; t < 2; t++) {
    key('r', 'keydown');
    key('r', 'keyup');
    const started = performance.now();
    at = 0;
    while (!game.gameEnded) {
      clock.textContent = `${BRAIN.name}: ${((performance.now() - started) / 1000).toFixed(1)} s`;
      await wait(50);
    }
    const updates = at + 1;
    at = -1;
    hold(0);
    const real = ((performance.now() - started) / 1000).toFixed(2),
      won = game.jumpLanded && !game.fallen;
    window.__runs.push({ won, clock: game.scoreTime, stopwatch: +real, updates });
    clock.textContent = `${won ? 'Finished' : 'Fell'}: game clock ${game.scoreTime.toFixed(2)} s, stopwatch ${real} s`;
    await wait(4000);
  }
  window.__done = true;
})();
