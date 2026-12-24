import { db, ballsSince } from './db.js';
import { scorecard } from './score.js';

const pick = a => a[Math.floor(Math.random() * a.length)];
const BAT = ['Aarav Rao', 'Vikram Sethi', 'Kabir Nair', 'Ishaan Verma', 'Rohan Mehta', 'Dev Malhotra', 'Arjun Pillai', 'Neel Joshi', 'Yash Bhatia', 'Kunal Iyer', 'Sameer Khan'];
const BOWL = ['Rahil Singh', 'Tanmay Das', 'Farhan Ali', 'Nikhil Reddy', 'Omkar Patil'];
const LENGTH = ['full toss', 'low full toss', 'yorker', 'good length ball', 'back of a length ball', 'short ball', 'slower ball'];
const LINE = ['outside off', 'on middle and leg', 'on off stump', 'down the leg side', 'on the stumps'];
const SHOT = {
  0: ['defends it solidly', 'leaves it alone', 'plays and misses', 'blocks it back to the bowler', 'is beaten by the movement'],
  1: ['nudges it to mid-wicket for a single', 'works it off the pads for one', 'dabs it to third man for a single', 'pushes it to long-on for one'],
  2: ['drives it to deep cover and comes back for two', 'flicks it into the gap for a couple'],
  3: ['pulls it to deep square leg and they run three', 'chips it into the deep for three'],
  4: ['drives it through the covers for FOUR', 'cuts hard past point for FOUR', 'sweeps it to the fine leg rope for FOUR'],
  6: ['launches it over long-on for SIX', 'pulls it into the stands for SIX', 'swings across the line and clears mid-wicket for SIX'] };
const OUT = ['caught at mid-off', 'bowled', 'caught behind', 'lbw', 'caught at deep square leg'];

export let game = [];   // balls of the current demo game
let seq = 0;

export async function load() {
  const all = await ballsSince('demo', 0);
  seq = all.at(-1)?.seq ?? 0;
  game = all.filter(b => b.game === all.at(-1)?.game);
}

export async function nextBall() {
  let gameNo = game.at(-1)?.game ?? 1, innings = game.at(-1)?.innings ?? 1;
  const s = scorecard(game, innings);
  const chased = innings === 2 && s.runs > scorecard(game, 1).runs;
  if (s.legal === 120 || s.wickets === 10 || chased) {
    if (innings === 1) innings = 2; else { gameNo++; innings = 1; game = []; }
  }
  const now = scorecard(game, innings);
  const extra = Math.random() < 0.05 ? pick(['wd', 'nb']) : null;
  const wicket = !extra && Math.random() < 0.05;
  const runs = wicket ? 0 : extra ? 1 : pick([0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6]);
  const batter = BAT[now.wickets % BAT.length];
  const before = game.filter(b => b.innings === innings && b.batter === batter && !b.extra).reduce((t, b) => t + b.runs, 0);
  const ball = { type: 'ball', matchId: 'demo', seq: seq + 1, game: gameNo, innings,
    over: Math.floor(now.legal / 6), ball: now.legal % 6 + 1, extra, wicket, runs,
    batter, bowler: BOWL[Math.floor(now.legal / 6) % BOWL.length],
    length: pick(LENGTH), line: pick(LINE), shot: extra || wicket ? null : pick(SHOT[runs]),
    how: wicket ? pick(OUT) : null, batterRuns: before + (extra ? 0 : runs),
    teamScore: `${now.runs + runs}/${now.wickets + (wicket ? 1 : 0)}` };
  await db.query('INSERT INTO balls VALUES($1,$2,$3)', ['demo', ball.seq, ball]);  // save first, then send
  seq = ball.seq; game.push(ball);
  return ball;
}
