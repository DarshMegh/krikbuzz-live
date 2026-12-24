import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { db, init, ballsSince } from './db.js';
import { auth, requireRole } from './auth.js';
import * as sim from './simulator.js';
import { scorecard, bucketOf, BUCKETS } from './score.js';
import { commentary, isAbusive, facts, ask } from './ai.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET missing');
const app = express();
app.use(express.json({ limit: '10kb' }));
app.use(express.static('public'));
app.param('id', (req, res, next, id) => id === 'demo' ? next() : res.status(404).json({ error: 'no such match' }));

app.get('/api/health', (_, res) => res.json({ status: 'ok' }));
app.use('/api/auth', auth);
app.get('/api/matches', (_, res) => res.json({ matches: [{ id: 'demo', name: 'Demo T20 (always live)', status: 'live',
  score: [1, 2].map(i => scorecard(sim.game, i)) }] }));
app.get('/api/matches/:id/balls', async (req, res, next) => {
  try { res.json({ balls: await ballsSince('demo', parseInt(req.query.since) || 0) }); } catch (e) { next(e); }
});
app.get('/api/matches/:id/state', (_, res) => res.json({ balls: sim.game, seq: sim.game.at(-1)?.seq ?? 0 }));

// ---- predictions: only the next unstarted over is open; one per fan per over (primary key) ----
app.post('/api/matches/:id/predictions', requireRole(), async (req, res, next) => {
  try {
    const { innings, over, bucket } = req.body ?? {};
    const b = BUCKETS.indexOf(bucket), last = sim.game.at(-1), cur = last?.innings ?? 1;
    const open = Math.ceil(scorecard(sim.game, cur).legal / 6);
    if (b < 0) return res.status(400).json({ error: 'bucket must be 0-5, 6-10 or 11+' });
    if (innings !== cur || over !== open || open >= 20) return res.status(409).json({ error: 'over is locked' });
    const r = await db.query('INSERT INTO predictions(user_id,match_id,game,innings,over,bucket) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
      [req.user.id, 'demo', last?.game ?? 1, innings, over, b]);
    r.rowCount ? res.status(201).json({ ok: true }) : res.status(409).json({ error: 'already predicted for this over' });
  } catch (e) { next(e); }
});
app.get('/api/matches/:id/leaderboard', async (_, res, next) => {
  try {
    res.json({ leaderboard: (await db.query(`SELECT u.name, COALESCE(SUM(p.points),0)::int AS points, COUNT(*)::int AS predictions
      FROM predictions p JOIN users u ON u.id=p.user_id WHERE p.match_id='demo' GROUP BY u.id ORDER BY points DESC, u.name LIMIT 20`)).rows });
  } catch (e) { next(e); }
});

// ---- chat: 5 messages / 10 s per user, abuse blocked with 422 ----
const hits = new Map();
const limited = uid => {
  const now = Date.now(), a = (hits.get(uid) ?? []).filter(t => now - t < 10000);
  if (a.length >= 5) return hits.set(uid, a) && true;
  a.push(now); hits.set(uid, a); return false;
};
app.get('/api/matches/:id/chat', async (_, res, next) => {
  try { res.json({ messages: (await db.query("SELECT id,name,text,ts FROM chat WHERE match_id='demo' ORDER BY id DESC LIMIT 30")).rows.reverse() }); }
  catch (e) { next(e); }
});
app.post('/api/matches/:id/chat', requireRole(), async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? '').trim();
    if (!text || text.length > 300) return res.status(400).json({ error: 'text must be 1-300 chars' });
    if (limited(req.user.id)) return res.status(429).json({ error: 'max 5 messages per 10 seconds' });
    if (await isAbusive(text)) return res.status(422).json({ error: 'message blocked by moderation' });
    const { rows: [u] } = await db.query('SELECT name FROM users WHERE id=$1', [req.user.id]);
    const { rows: [m] } = await db.query("INSERT INTO chat(match_id,name,text) VALUES('demo',$1,$2) RETURNING id,name,text,ts", [u.name, text]);
    broadcast({ type: 'chat', matchId: 'demo', ...m });
    res.status(201).json(m);
  } catch (e) { next(e); }
});

app.post('/api/matches/:id/ask', async (req, res) => {
  const q = String(req.body?.question ?? '').trim().slice(0, 200);
  if (!q) return res.status(400).json({ error: 'question required' });
  res.json({ answer: await ask(q, facts(sim.game)) });
});

// ---- realtime hub ----
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const clients = new Set();
wss.on('connection', async (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const client = { ws, match: q.get('matchId'), queue: [] };
  clients.add(client);                       // join first, so no live ball is missed during replay
  ws.on('close', () => clients.delete(client));
  ws.on('error', () => ws.close());
  try {
    let last = parseInt(q.get('since')) || 0;
    for (const b of await ballsSince(client.match, last)) { ws.send(JSON.stringify(b)); last = b.seq; }
    for (const m of client.queue) if (!m.seq || m.seq > last) ws.send(JSON.stringify(m));
    client.queue = null;
  } catch { ws.close(1011); }
});
function broadcast(m) {
  const s = JSON.stringify(m);
  for (const c of clients) {
    if (c.match !== m.matchId) continue;
    if (c.queue) c.queue.push(m); else if (c.ws.readyState === 1) c.ws.send(s);
  }
}
setInterval(() => clients.forEach(c => c.ws.ping()), 25000);

// ---- one delivery: save, fan out, comment (never blocks), score the over ----
let chain = Promise.resolve();
const emit = () => (chain = chain.catch(() => {}).then(async () => {
  const b = await sim.nextBall();
  broadcast(b);
  commentary(b).then(async text => {
    await db.query("UPDATE balls SET data = data || $2::jsonb WHERE match_id='demo' AND seq=$1", [b.seq, JSON.stringify({ commentary: text })]);
    broadcast({ type: 'commentary', matchId: 'demo', seq: b.seq, text });
  }).catch(() => {});
  if (!b.extra && scorecard(sim.game, b.innings).legal % 6 === 0) {
    const runs = sim.game.filter(x => x.innings === b.innings && x.over === b.over).reduce((s, x) => s + x.runs, 0);
    await db.query(`UPDATE predictions SET points = CASE WHEN bucket=$4 THEN 10 WHEN bucket=$4+1 THEN 3 ELSE 0 END
      WHERE match_id='demo' AND game=$1 AND innings=$2 AND over=$3 AND points IS NULL`, [b.game, b.innings, b.over, bucketOf(runs)]);
    broadcast({ type: 'leaderboard', matchId: 'demo' });
  }
}));
app.post('/api/matches/:id/simulate', requireRole('admin'), async (req, res, next) => {
  try {
    const n = Math.min(Math.max(+req.body?.balls || 6, 1), 60);
    for (let i = 0; i < n; i++) await emit();
    res.json({ emitted: n });
  } catch (e) { next(e); }
});
app.use((e, req, res, next) => { console.error(e.message); res.status(e.status ?? 500).json({ error: e.status ? e.message : 'server error' }); });

await init();
await sim.load();
(async function tick() {
  try { await emit(); } catch (e) { console.error(e.message); }
  setTimeout(tick, 2500);
})();
server.listen(process.env.PORT || 3000);
