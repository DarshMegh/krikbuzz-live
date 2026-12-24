# Architecture
Browser (static page) -> Express API + `ws` hub -> Postgres. One process also runs the ball simulator (match `demo`, a ball every 2.5 s, loops forever).
Every delivery is saved to `balls` (sequence number) BEFORE it is broadcast. Scoreboard totals are computed from stored balls (`score.js`); wides/no-balls add runs but are not legal balls.

**How a reconnecting fan gets missed balls:** the client sends its last `seq` in `/ws?since=`. The server registers the socket first and queues live messages, sends every stored ball after `since` in order, then flushes the queue (skipping seq already sent). No gaps, no duplicates.

**How the AI is stopped from inventing stats:** commentary only sees the one ball's JSON. "Ask the match" gets a FACTS object computed in code from stored balls, is told to answer only from it, and falls back to a fixed refusal when the data can't answer.

**What breaks first at 100,000 fans:** one Node process holding all sockets (memory, fan-out loop). Next: Postgres polling for replay and the single simulator. Fix: several WS instances with Redis pub/sub, a CDN-cached `/balls` endpoint, and one leader for the simulator.

Predictions: only the next unstarted over is open; primary key (user, match, game, innings, over) stops doubles; 10 points for the right bucket, 3 for the bucket above it.
