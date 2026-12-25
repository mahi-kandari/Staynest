// One-line summary for the collapsed "Getting to {place}" strip:
// "from Haldwani · cheapest ₹579 via Delhi · 4 ways".
export const cheapestRouteSummary = (options, origin) => {
  if (!options?.length || !origin) return '';
  const cheapest = options.find((option) => option.labels?.includes('Cheapest'))
    || [...options].sort((a, b) => a.totalCostInr[0] - b.totalCostInr[0])[0];
  const via = (cheapest.chain || []).slice(1, -1);
  const price = `₹${Number(cheapest.totalCostInr[0]).toLocaleString('en-IN')}`;
  const ways = `${options.length} ${options.length === 1 ? 'way' : 'ways'}`;
  return `from ${origin} · cheapest ${price}${via.length ? ` via ${via.join(', ')}` : ' direct'} · ${ways}`;
};
