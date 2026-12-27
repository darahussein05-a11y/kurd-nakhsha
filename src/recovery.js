// Prefer a short detour within 15% of the lowest report-adjusted time.
export function shortcut(routes, list) {
  const choices = routes.map((route,i)=>({route,...list[i]}))
    .filter(x => Number.isFinite(x.score) && Number.isFinite(x.route.distance)
      && !x.counts.closure && x.route.steps?.length >= 2);
  const limit = Math.min(...choices.map(x=>x.score)) * 1.15;
  return choices.filter(x=>x.score<=limit)
    .sort((a,b)=>a.route.distance-b.route.distance || a.score-b.score)[0]?.route;
}
export function reliable(acc, age, threshold) {
  return Number.isFinite(acc) && acc >= 0 && acc <= threshold && age >= 0 && age <= 15000;
}
export function deviated(distance, threshold, accuracy) {
  return distance > Math.max(threshold, accuracy * 1.5);
}
