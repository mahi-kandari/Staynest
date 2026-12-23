import React from 'react';
import { scoreTripNeeds } from '../../utils/tripFit';

const TripFitBreakdown = ({ listing, needs, compact = false }) => {
  if (!needs || (!needs.requirements?.length && !needs.budgetPerNight)) return null;

  const fit = scoreTripNeeds(listing, needs);
  const statuses = [
    ...fit.matchedRequirements.map((label) => ({ label: `✓ ${label}`, type: 'matched' })),
    ...fit.unavailableRequirements.map((label) => ({ label: `Unavailable: ${label}`, type: 'unavailable' })),
    ...fit.notMentionedRequirements.map((label) => ({ label: `? ${label} not mentioned`, type: 'unknown' })),
  ];
  if (fit.withinBudget !== null) {
    statuses.push({
      label: fit.withinBudget ? '✓ Budget' : 'Over budget',
      type: fit.withinBudget ? 'matched' : 'unavailable',
    });
  }

  return (
    <section
      aria-label="Trip Fit breakdown"
      className={compact ? 'mt-3 rounded-xl bg-rose-50/70 px-3 py-2.5' : 'rounded-2xl border border-rose-100 bg-rose-50/70 p-4'}
    >
      <p className="text-sm font-semibold text-slate-900">
        {fit.matchedCount} of {fit.totalCount} needs matched
      </p>
      <ul className={`mt-1 flex flex-wrap gap-x-3 gap-y-1 ${compact ? 'text-xs' : 'text-sm'}`}>
        {statuses.map(({ label, type }) => (
          <li
            key={label}
            className={type === 'matched' ? 'text-emerald-700' : type === 'unknown' ? 'text-slate-600' : 'text-amber-700'}
          >
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default TripFitBreakdown;
