# Krikbuzz Live
Live cricket match centre: realtime scoreboard, ball feed with AI commentary, over predictions + leaderboard, fan chat with moderation, "Ask the match". Dark mode included. See ARCHITECTURE.md.

## Run locally
Node 20+, a Postgres URL. `npm install`, copy `.env.example` to `.env`, then `node --env-file=.env src/server.js` and open http://localhost:3000. Tests: `npm test`.
Env: `DATABASE_URL`, `JWT_SECRET`, optional `GEMINI_API_KEY` (without it, rule-based commentary/answers/moderation are used).

## Admin
Sign up, then in your DB: `UPDATE users SET role='admin' WHERE email='you@example.com';` and log in again. Admin can `POST /api/matches/demo/simulate {"balls":12}`.

## API
`GET /api/health`, `POST /api/auth/signup|login`, `GET /api/matches`, `GET /api/matches/:id/balls?since=`, WS `/ws?matchId=demo&since=`, `POST /predictions`, `GET /leaderboard`, `GET|POST /chat`, `POST /ask`, `POST /simulate` (admin). Over numbers are 0-based.
