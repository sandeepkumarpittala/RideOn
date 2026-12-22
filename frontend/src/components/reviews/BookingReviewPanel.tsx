import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Star,
  CheckCircle,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';
import StarRating from './StarRating';

import {
  getReviewEligibility,
  submitReview,
} from '../../services/review.service';

import type {
  ReviewEligibility,
  Review,
} from '../../types/review.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

interface BookingReviewPanelProps {
  bookingId: string;
  token: string;
}

export default function BookingReviewPanel({
  bookingId,
  token,
}: BookingReviewPanelProps) {
  const [eligibility, setEligibility] =
    useState<ReviewEligibility | null>(null);

  const [savedReview, setSavedReview] =
    useState<Review | null>(null);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const [attempt, setAttempt] = useState(0);

  const [loadState, setLoadState] =
    useState<'loading' | 'ready' | 'error'>(
      'loading',
    );

  const submittingRef = useRef(false);

  const requestRef =
    useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    getReviewEligibility(
      bookingId,
      token,
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;

        setEligibility(response.data);
        setSavedReview(
          response.data.existingReview,
        );
        setLoadState('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setError(getApiErrorMessage(err));
        setLoadState('error');
      });

    return () => controller.abort();
  }, [bookingId, token, attempt]);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
    };
  }, []);

  function retry() {
    setError('');
    setLoadState('loading');
    setAttempt((value) => value + 1);
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      submittingRef.current ||
      !eligibility?.canReview ||
      savedReview
    ) {
      return;
    }

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      setError('Please select a rating from 1 to 5.');
      return;
    }

    if (comment.trim().length > 500) {
      setError('Review cannot exceed 500 characters.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    const controller = new AbortController();
    requestRef.current = controller;

    try {
      const response = await submitReview(
        {
          bookingId,
          rating,
          comment: comment.trim(),
        },
        token,
        controller.signal,
      );

      if (controller.signal.aborted) return;

      setSavedReview(response.data.review);
    } catch (err) {
      if (controller.signal.aborted) return;

      setError(getApiErrorMessage(err));
    } finally {
      submittingRef.current = false;

      if (!controller.signal.aborted) {
        setIsSubmitting(false);
      }
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Star className="h-5 w-5 text-amber-500" />

        <h3 className="font-semibold text-heading">
          Journey review
        </h3>
      </div>

      {loadState === 'loading' && (
        <p role="status" className="text-sm text-muted">
          Checking review eligibility...
        </p>
      )}

      {error && (
        <Alert variant="error">
          {error}
        </Alert>
      )}

      {loadState === 'error' && (
        <Button
          type="button"
          variant="secondary"
          onClick={retry}
        >
          Try again
        </Button>
      )}

      {loadState === 'ready' && savedReview && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-green-700">
            <CheckCircle className="h-5 w-5" />
            Review submitted
          </div>

          <StarRating
            value={savedReview.rating}
          />

          {savedReview.comment && (
            <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
              {savedReview.comment}
            </p>
          )}

          <p className="text-xs text-muted">
            Submitted on{' '}
            {new Date(
              savedReview.createdAt,
            ).toLocaleDateString('en-IN')}
          </p>

          <p className="text-xs text-muted">
            Submitted reviews cannot currently be edited.
          </p>
        </div>
      )}

      {loadState === 'ready' &&
        !savedReview &&
        eligibility &&
        !eligibility.canReview && (
          <p className="text-sm text-muted">
            {eligibility.reason ||
              'This booking cannot be reviewed.'}
          </p>
        )}

      {loadState === 'ready' &&
        !savedReview &&
        eligibility?.canReview && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            <div>
              <p className="font-medium text-heading">
                Rate your {eligibility.recipient?.role || 'journey'}
              </p>

              {eligibility.recipient && (
                <p className="mt-1 text-sm text-muted">
                  {eligibility.recipient.name}
                </p>
              )}
            </div>

            <StarRating
              value={rating}
              onChange={setRating}
              disabled={isSubmitting}
              size="lg"
            />

            <label className="block space-y-2">
              <span className="text-sm font-medium text-heading">
                Written review (optional)
              </span>

              <textarea
                value={comment}
                onChange={(event) =>
                  setComment(event.target.value)
                }
                maxLength={500}
                rows={4}
                disabled={isSubmitting}
                placeholder="Share your journey experience..."
                className="w-full resize-y rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            <p className="text-right text-xs text-muted">
              {comment.length}/500 characters
            </p>

            <p className="text-xs leading-relaxed text-muted">
              Your rating and written review may be visible
              to other signed-in users. Do not include phone
              numbers, addresses or other private information.
            </p>

            <Button
              type="submit"
              disabled={rating === 0 || isSubmitting}
              isLoading={isSubmitting}
            >
              {isSubmitting
                ? 'Submitting...'
                : 'Submit review'}
            </Button>

            {error && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={retry}
                className="block text-sm font-medium text-primary"
              >
                Check submission status
              </button>
            )}
          </form>
        )}
    </section>
  );
}
