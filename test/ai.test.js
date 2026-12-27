import test from 'node:test';
import assert from 'node:assert';
import { facts, ask, summarize, commentary } from '../src/ai.js';
const balls = [
  { innings: 1, over: 0, ball: 1, runs: 4, batter: 'A', bowler: 'X', length: 'yorker', line: 'on off stump', shot: 'drives for FOUR', batterRuns: 4, teamScore: '4/0' },
  { innings: 1, over: 0, ball: 2, runs: 6, batter: 'A', bowler: 'X' },
  { innings: 1, over: 0, ball: 3, runs: 1, batter: 'B', bowler: 'X', wicket: false },
];
test('top scorer is computed from the balls', () => assert.deepEqual(facts(balls).topScorer, { innings: 1, batter: 'A', runs: 10 }));
test('ask refuses what the data cannot answer', async () => assert.match(await ask('who will win the world cup?', facts(balls)), /recorded match data/));
test('ask answers top scorer from data', async () => assert.match(await ask('Who is the top scorer?', facts(balls)), /A .*10 runs/));
test('innings summary has 3 highlights', () => assert.equal(summarize(balls, 1).highlights.length, 3));
test('commentary only uses the ball data', async () => assert.match(await commentary(balls[0]), /X to A.*FOUR/));
