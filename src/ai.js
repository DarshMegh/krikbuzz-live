import { scorecard } from './score.js';
const REFUSE = 'I can only answer from the recorded match data, and that is not in it.';

// Gemini is optional: without GEMINI_API_KEY (or on any failure) callers use rule-based fallbacks.
export async function llm(system, user) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ parts: [{ text: user }] }] }) });
    return (await r.json()).candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
  } catch { return null; }
}

export async function commentary(b) {
  const t = await llm('You are a cricket commentator. Write ONE line, max 20 words, using ONLY the ball JSON. Use no number or name that is not in it.', JSON.stringify(b));
  if (t) return t.split('\n')[0];
  if (b.wicket) return `Wicket! ${b.batter} is out, bowled by ${b.bowler}.`;
  if (b.extra) return `${b.extra === 'wd' ? 'Wide' : 'No-ball'} from ${b.bowler}, one extra.`;
  if (b.runs === 6) return `SIX! ${b.batter} clears the rope off ${b.bowler}.`;
  if (b.runs === 4) return `FOUR! ${b.batter} finds the boundary.`;
  return b.runs ? `${b.batter} takes ${b.runs} off ${b.bowler}.` : `Dot ball from ${b.bowler}.`;
}

const BAD = /\b(fuck|shit|bitch|bastard|idiot|stupid|madarchod|bhosdi|chutiya|kill yourself|kys)\w*/i;
export async function isAbusive(text) {
  if (BAD.test(text)) return true;
  const v = await llm('Reply only ABUSIVE or OK. ABUSIVE means hate, slurs, threats or harassment.', text);
  return v?.toUpperCase().startsWith('ABUSIVE') ?? false;
}

// Every number the assistant may use is computed here from stored balls, never by the model.
export function facts(game) {
  const by = {};
  for (const b of game) if (!b.extra) by[`${b.innings}|${b.batter}`] = (by[`${b.innings}|${b.batter}`] || 0) + b.runs;
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return { innings: [1, 2].map(i => scorecard(game, i)),
    fours: game.filter(b => b.runs === 4 && !b.extra).length, sixes: game.filter(b => b.runs === 6).length,
    topScorer: top && { innings: +top[0][0], batter: top[0].split('|')[1], runs: top[1] } };
}

export async function ask(q, f) {
  const a = await llm(`Answer using ONLY the FACTS json. Never invent numbers. If the facts cannot answer, reply exactly: ${REFUSE}`,
    `FACTS: ${JSON.stringify(f)}\nQUESTION: ${q}`);
  if (a) return a;
  const s = q.toLowerCase(), cur = f.innings.find(i => i.legal) ?? f.innings[0];
  if (/top scor|most runs|highest scor/.test(s)) return f.topScorer ? `${f.topScorer.batter} (innings ${f.topScorer.innings}) leads with ${f.topScorer.runs} runs.` : REFUSE;
  if (/six/.test(s)) return `${f.sixes} sixes so far.`;
  if (/four|boundar/.test(s)) return `${f.fours} fours so far.`;
  if (/wicket/.test(s)) return `${f.innings.map(i => `innings ${i.innings}: ${i.wickets}`).join(', ')} wickets.`;
  if (/score|runs|run rate/.test(s)) return `Innings ${cur.innings}: ${cur.runs}/${cur.wickets} in ${cur.overs} overs, run rate ${cur.runRate}.`;
  return REFUSE;
}
