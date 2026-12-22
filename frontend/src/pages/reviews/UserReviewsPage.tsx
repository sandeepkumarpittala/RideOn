import {
  useEffect,
  useState,
} from 'react';

import {
  Link,
  useParams,
} from 'react-router-dom';

import {
  ArrowLeft,
  Star,
} from 'lucide-react';

import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';

import ReputationCard from '../../components/reviews/ReputationCard';
import StarRating from '../../components/reviews/StarRating';

import { useAuth } from '../../hooks/useAuth';

import {
  getReceivedReviews,
} from '../../services/review.service';

import type {
  ReceivedReviews,
  ReviewRole,
} from '../../types/review.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

interface ReviewSessionProps {
  userId: string;
  token: string;
}

function ReviewSession({
  userId,
  token,
}: ReviewSessionProps) {
  const [data, setData] =
    useState<ReceivedReviews | null>(null);

  const [role, setRole] =
    useState<ReviewRole | ''>('');

  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    getReceivedReviews(
      userId,
      token,
      {
        page,
        limit: 10,
        ...(role ? { role } : {}),
      },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;

        setData(response.data);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setData(null);
        setError(getApiErrorMessage(err));
        setLoading(false);
      });

    return () => controller.abort();
  }, [userId, token, page, role, attempt]);

  function changePage(nextPage: number) {
    setLoading(true);
    setError('');
    setPage(nextPage);
  }

  function changeRole(nextRole: ReviewRole | '') {
    if (nextRole === role) return;

    setLoading(true);
    setError('');
    setRole(nextRole);
    setPage(1);
  }

  function refresh() {
    setLoading(true);
    setError('');
    setAttempt((value) => value + 1);
  }

  return (
    <section className="min-h-screen bg-background py-8 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6">

        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>

        <div>
          <h1 className="text-3xl font-bold text-heading">
            {data
              ? `${data.reputation.name}'s reviews`
              : 'User reviews'}
          </h1>

          <p className="mt-2 text-muted">
            Explore feedback from completed journeys.
          </p>
        </div>

        {error && (
          <Alert variant="error">
            {error}
          </Alert>
        )}

        {error && (
          <Button
            type="button"
            variant="secondary"
            onClick={refresh}
          >
            Try again
          </Button>
        )}

        {data && (
          <ReputationCard
            reputation={data.reputation}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-heading">
            Received reviews
          </h2>

          <select
            aria-label="Filter reviews by role"
            value={role}
            disabled={loading}
            onChange={(event) =>
              changeRole(
                event.target.value as ReviewRole | '',
              )
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All reviews</option>
            <option value="driver">As a driver</option>
            <option value="passenger">As a passenger</option>
          </select>
        </div>

        {loading && (
          <p role="status" className="py-8 text-center text-muted">
            Loading reviews...
          </p>
        )}

        {!loading && data && (
          <>
            {data.reviews.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                <Star className="mx-auto mb-3 h-10 w-10 text-slate-300" />

                <p className="font-medium text-heading">
                  No reviews yet
                </p>

                <p className="mt-1 text-sm text-muted">
                  Reviews will appear here after users
                  submit journey feedback.
                </p>
              </div>
            )}

            {data.reviews.map((review) => (
              <article
                key={review.id}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StarRating
                    value={review.rating}
                    size="sm"
                  />

                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-700">
                    As {review.recipientRole}
                  </span>
                </div>

                <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
                  {review.comment || 'Rating only'}
                </p>

                <p className="text-xs text-muted">
                  {new Date(
                    review.createdAt,
                  ).toLocaleDateString('en-IN')}
                </p>
              </article>
            ))}

            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
              >
                Previous
              </Button>

              <span className="text-sm text-muted">
                Page {page} of{' '}
                {Math.max(1, data.pagination.totalPages)}
              </span>

              <Button
                type="button"
                variant="secondary"
                disabled={!data.pagination.hasMore}
                onClick={() => changePage(page + 1)}
              >
                Next
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default function UserReviewsPage() {
  const { userId } = useParams();
  const { user, token } = useAuth();

  if (!user || !token) return null;

  if (!userId || !/^[a-fA-F0-9]{24}$/.test(userId)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <Alert variant="error">
          Invalid user ID.
        </Alert>

        <Link to="/dashboard" className="text-primary">
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <ReviewSession
      key={`${user.id}:${userId}`}
      userId={userId}
      token={token}
    />
  );
}
