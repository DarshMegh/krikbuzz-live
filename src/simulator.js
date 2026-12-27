import { db, ballsSince } from './db.js';
import { scorecard, isLegal } from './score.js';

const pick = a => a[Math.floor(Math.random() * a.length)];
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
  const ball = { type: 'ball', matchId: 'demo', seq: seq + 1, game: gameNo, innings,
    over: Math.floor(now.legal / 6), ball: now.legal % 6 + 1, extra, wicket,
    runs: wicket ? 0 : extra ? 1 : pick([0,0,0,1,1,1,1,2,2,3,4,4,6]),
    batter: `Batter ${now.wickets + 1}`, bowler: `Bowler ${Math.floor(now.legal / 6) % 5 + 1}` };
  await db.query('INSERT INTO balls VALUES($1,$2,$3)', ['demo', ball.seq, ball]);  // save first, then send
  seq = ball.seq; game.push(ball);
  return ball;
}
