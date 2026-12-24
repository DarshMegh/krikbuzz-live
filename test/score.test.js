import test from 'node:test';
import assert from 'node:assert';
import { scorecard } from '../src/score.js';
test('wides add runs but not balls', () => {
  const s = scorecard([{innings:1,runs:4},{innings:1,runs:1,extra:'wd'},{innings:1,runs:0,wicket:true}], 1);
  assert.deepEqual([s.runs, s.wickets, s.overs], [5, 1, '0.2']);
});
