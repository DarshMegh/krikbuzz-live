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
  const t = await llm('You are a TV cricket commentator. Write 2 sentences, max 45 words, ball-by-ball style, using ONLY the fields in the ball JSON. Never add names, numbers or facts that are not in it.', JSON.stringify(b));
  if (t) return t.replace(/\s+/g, ' ');
  const who = `${b.bowler} to ${b.batter}`, d = b.length ? `${b.length} ${b.line}` : 'a delivery';
  if (b.wicket) return `${who}, OUT ${b.how ?? ''}! ${d}, and ${b.batter} has to go for ${b.batterRuns ?? 0}. ${b.teamScore ?? ''} now.`.replace(' ,', ',');
  if (b.extra) return `${who}, ${b.extra === 'wd' ? 'wide' : 'no-ball'}, one extra as ${b.bowler} strays. ${b.teamScore ?? ''}.`;
  if (!b.shot) return b.runs ? `${who}, ${b.runs} run${b.runs > 1 ? 's' : ''}.` : `${who}, no run.`;
  return `${who}, ${b.runs ? b.runs + (b.runs > 1 ? ' runs' : ' run') : 'no run'}, ${d} and ${b.batter} ${b.shot}. ${b.batter} is on ${b.batterRuns}, team ${b.teamScore}.`;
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
