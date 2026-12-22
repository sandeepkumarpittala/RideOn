import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, ChevronRight } from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

import {
  getUserReputation,
} from '../../services/review.service';

import type {
  ReviewRole,
  UserReputation,
} from '../../types/review.types';

interface UserReputationLinkProps {
  userId: string;
  role: ReviewRole;
  showRating?: boolean;
}

interface ReputationPreviewProps {
  userId: string;
  role: ReviewRole;
  token: string;
}

function ReputationPreview({
  userId,
  role,
  token,
}: ReputationPreviewProps) {
  const [reputation, setReputation] =
    useState<UserReputation | null>(null);

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    getUserReputation(
      userId,
      token,
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;

        setReputation(response.data);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;

        setReputation(null);
        setFailed(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [userId, token]);

  const summary = role === 'driver'
    ? reputation?.asDriver
    : reputation?.asPassenger;

  if (loading) {
    return (
      <span role="status" className="text-xs text-muted">
        Loading rating...
      </span>
    );
  }

  if (failed || !summary) {
    return (
      <span className="text-xs text-muted">
        Rating unavailable
      </span>
    );
  }

  if (summary.averageRating === null) {
    return (
      <span className="text-sm text-muted">
        Not rated yet
      </span>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-sm">
      <Star
        aria-hidden="true"
        className="h-4 w-4 fill-amber-400 text-amber-400"
      />

      <strong className="text-heading">
        {summary.averageRating.toFixed(1)} / 5
      </strong>

      <span className="text-muted">
        ({summary.reviewCount}{' '}
        {summary.reviewCount === 1
          ? 'review'
          : 'reviews'})
      </span>
    </span>
  );
}

export default function UserReputationLink({
  userId,
  role,
  showRating = false,
}: UserReputationLinkProps) {
  const { user, token } = useAuth();

  if (
    !user ||
    !token ||
    !/^[a-fA-F0-9]{24}$/.test(userId)
  ) {
    return null;
  }

  return (
    <div className="mt-2 space-y-1">
      {showRating && (
        <div>
          <ReputationPreview
            key={`${user.id}:${userId}:${role}`}
            userId={userId}
            role={role}
            token={token}
          />
        </div>
      )}

      <Link
        to={`/users/${encodeURIComponent(userId)}/reviews`}
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        View {role} reviews

        <ChevronRight
          aria-hidden="true"
          className="h-4 w-4"
        />
      </Link>
    </div>
  );
}
