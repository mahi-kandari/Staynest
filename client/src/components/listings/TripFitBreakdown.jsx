import React from 'react';
import {
  scoreTripNeeds,
  tripFitExplanation,
  tripFitLabel,
  tripFitPercent,
} from '../../utils/tripFit';

// Full Trip Fit explanation for the listing page: percentage plus soft
// fit label, and every stated need with ✓ matched / — not confirmed /
// ✕ not available.
const TripFitBreakdown = ({ listing, needs, compact = false }) => {
  if (!needs || (!needs.requirements?.length && !needs.budgetPerNight)) return null;

  const fit = scoreTripNeeds(listing, needs);
  const label = tripFitLabel(fit.score);
  const percent = tripFitPercent(fit.score);
  const lines = tripFitExplanation(fit, { limit: Number.MAX_SAFE_INTEGER });

  return (
    <section
      aria-label="Trip Fit breakdown"
      className={compact ? 'mt-3 rounded-xl bg-rose-50/70 px-3 py-2.5' : 'rounded-2xl border border-rose-100 bg-rose-50/70 p-4'}
    >
      <p className="text-sm font-semibold text-slate-900">
        {label ? `${percent}% Trip Fit · ${label}` : `${percent}% Trip Fit`}
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        {fit.matchedCount} of {fit.totalCount} needs matched
      </p>
      <ul className={`mt-2 space-y-1 ${compact ? 'text-xs' : 'text-sm'}`}>
        {lines.map((line) => (
          <li
            key={line.text}
            className={
              line.type === 'matched'
                ? 'text-emerald-700'
                : line.type === 'unavailable'
                  ? 'text-slate-400'
                  : 'text-slate-600'
            }
          >
            {line.text}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default TripFitBreakdown;
