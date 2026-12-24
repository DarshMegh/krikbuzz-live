export const isLegal = b => !b.extra;            // wides and no-balls don't count in the over
export function scorecard(balls, innings) {
  const list = balls.filter(b => b.innings === innings);
  const runs = list.reduce((s, b) => s + b.runs, 0);
  const wickets = list.filter(b => b.wicket).length;
  const legal = list.filter(isLegal).length;
  return { innings, runs, wickets, overs: `${Math.floor(legal / 6)}.${legal % 6}`, legal,
    runRate: legal ? +(runs * 6 / legal).toFixed(2) : 0 };
}
export const BUCKETS = ['0-5', '6-10', '11+'];
export const bucketOf = runs => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);
