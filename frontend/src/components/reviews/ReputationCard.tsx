import { Star } from 'lucide-react';

import type {
  RatingSummary,
  UserReputation,
} from '../../types/review.types';

interface ReputationCardProps {
  reputation: UserReputation;
}

function RatingItem({
  label,
  summary,
}: {
  label: string;
  summary: RatingSummary;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-medium text-muted">
        {label}
      </p>

      <div className="mt-2 flex items-center gap-2">
        <Star className="h-5 w-5 fill-amber-400 text-amber-400" />

        <span className="text-xl font-bold text-heading">
          {summary.averageRating === null
            ? 'Not rated'
            : `${summary.averageRating.toFixed(1)} / 5`}
        </span>
      </div>

      <p className="mt-1 text-xs text-muted">
        {summary.reviewCount}{' '}
        {summary.reviewCount === 1
          ? 'review'
          : 'reviews'}
      </p>
    </div>
  );
}

export default function ReputationCard({
  reputation,
}: ReputationCardProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold text-heading">
          User reputation
        </h2>

        <p className="mt-1 text-sm text-muted">
          Ratings received from completed journeys.
        </p>
      </div>

      <div className="flex items-center gap-4 rounded-xl bg-primary-light p-5">
        <Star className="h-10 w-10 fill-amber-400 text-amber-400" />

        <div>
          <p className="text-3xl font-bold text-primary">
            {reputation.overall.averageRating === null
              ? 'Not rated'
              : `${reputation.overall.averageRating.toFixed(1)} / 5`}
          </p>

          <p className="mt-1 text-sm text-muted">
            {reputation.overall.reviewCount} received reviews
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <RatingItem
          label="As a driver"
          summary={reputation.asDriver}
        />

        <RatingItem
          label="As a passenger"
          summary={reputation.asPassenger}
        />
      </div>

      <p className="text-xs text-muted">
        Ratings reflect previous user experiences and
        do not guarantee journey safety.
      </p>
    </section>
  );
}
