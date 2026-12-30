import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Round, defaults, readSpec } from '../assets/script/game/Rules.ts';

test('reject invalid runtime and asset configuration', () => {
  for (const patch of [
    { size: 5 }, { template: 'unknown' }, { title: '' }, { seconds: 9 }, { id: '../dir' },
    { seed: NaN }, { seed: -1 }, { sound: true }, { art: { star: '../outside' } }, { art: [] },
  ]) assert.throws(() => readSpec({ ...defaults, ...patch }));
});

test('corner, edge and center affect exactly the correct neighbors and flip back', () => {
  for (const [i, changed] of [[0, [0, 1, 3]], [3, [0, 3, 4, 6]], [4, [1, 3, 4, 5, 7]]]) {
    const round = new Round(defaults);
    const initial = [...round.cells];
    round.tap(i);
    assert.deepEqual(round.cells.flatMap((v, j) => v !== initial[j] ? [j] : []), changed);
    round.tap(i);
    assert.deepEqual(round.cells, initial);
  }
});

test('time advances only while playing and terminal states cannot be changed', () => {
  const round = new Round(defaults);
  round.tick(900);
  assert.equal(round.secondsLeft, defaults.seconds);
  assert.equal(round.tap(-1), false);
  assert.equal(round.tap(round.cells.length), false);
  assert.equal(round.phase, 'ready');
  round.start();
  round.tick(0.75);
  round.pause();
  round.tick(900);
  assert.equal(round.tap(0), false);
  assert.equal(round.hint(), -1);
  assert.equal(round.elapsed, 0.75);
  round.resume();
  round.tick(Infinity);
  round.tick(-2);
  assert.equal(round.elapsed, 0.75);
  round.tick(defaults.seconds);
  assert.equal(round.phase, 'lost');
  assert.equal(round.secondsLeft, 0);
  assert.equal(round.next, -1);
  assert.equal(round.tap(1), false);
  assert.equal(round.moves, 0);
});

test('order applies a two-second penalty and never advances on a wrong tap', () => {
  const round = new Round({ ...defaults, template: 'order', seconds: 10 });
  const first = round.hint();
  const wrong = (first + 1) % 9;
  assert.equal(round.tap(wrong), false);
  assert.equal(round.next, first);
  assert.equal(round.secondsLeft, 8);
  round.tap(first);
  for (let n = 0; n < 4; n++) round.tap(first);
  assert.equal(round.correct, 1);
  assert.equal(round.phase, 'lost');
});

for (const template of ['lights', 'order']) {
  for (const size of [3, 4]) {
    test(template + ' ' + size + '×' + size + ' deterministic and solvable over 512 boards', () => {
      for (let seed = 0; seed < 512; seed++) {
        const spec = { ...defaults, seed, template, size };
        const level = (seed % 31) + 1;
        const round = new Round(spec, level);
        const repeat = new Round(spec, level);
        assert.deepEqual(round.cells, repeat.cells);
        assert.deepEqual(round.order, repeat.order);
        assert.equal(new Set(round.order).size, size * size);
        assert(round.progress < size ** 2);
        round.tap((seed + 4) % round.cells.length);
        for (let step = 0; step < size ** 2 && round.phase !== 'won'; step++) {
          assert(round.tap(round.hint()));
        }
        assert.equal(round.phase, 'won');
        assert.equal(round.progress, size ** 2);
        assert.equal(round.tap(0), false);
        assert.equal(round.next, -1);
        round.tick(10000);
        assert.equal(round.phase, 'won');
      }
    });
  }
}
