import pg from 'pg';
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const init = () => db.query(`
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL,
  hash TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'fan');
CREATE TABLE IF NOT EXISTS balls(match_id TEXT, seq INT, data JSONB NOT NULL, PRIMARY KEY(match_id, seq));
CREATE TABLE IF NOT EXISTS predictions(user_id INT, match_id TEXT, game INT, innings INT, over INT,
  bucket INT NOT NULL, points INT, PRIMARY KEY(user_id, match_id, game, innings, over));
CREATE TABLE IF NOT EXISTS chat(id SERIAL PRIMARY KEY, match_id TEXT, name TEXT, text TEXT, ts TIMESTAMPTZ DEFAULT now());`);
export const ballsSince = async (match, since) => (await db.query(
  'SELECT data FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq', [match, since])).rows.map(r => r.data);
