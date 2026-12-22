import { useState } from 'react';

import {
  Star,
  ShieldAlert,
} from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

import Button from '../ui/Button';

import BookingReviewPanel from '../reviews/BookingReviewPanel';
import BookingReportPanel from '../reports/BookingReportPanel';

import type {
  BookingStatus,
} from '../../types/booking.types';

interface BookingFeedbackActionsProps {
  bookingId: string;
  status: BookingStatus;
}

interface FeedbackSessionProps
  extends BookingFeedbackActionsProps {
  token: string;
}

function FeedbackSession({
  bookingId,
  status,
  token,
}: FeedbackSessionProps) {
  const [activePanel, setActivePanel] =
    useState<'review' | 'report' | null>(null);

  const canShowReview = status === 'completed';

  const canShowReport = [
    'confirmed',
    'in_progress',
    'completed',
    'cancelled',
  ].includes(status);

  return (
    <div className="space-y-4 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap gap-2">
        {canShowReview && (
          <Button
            type="button"
            variant="secondary"
            aria-expanded={activePanel === 'review'}
            onClick={() =>
              setActivePanel((current) =>
                current === 'review'
                  ? null
                  : 'review',
              )
            }
          >
            <Star className="h-4 w-4 text-amber-500" />

            {activePanel === 'review'
              ? 'Close review'
              : 'Rate / view review'}
          </Button>
        )}

        {canShowReport && (
          <Button
            type="button"
            variant="secondary"
            aria-expanded={activePanel === 'report'}
            onClick={() =>
              setActivePanel((current) =>
                current === 'report'
                  ? null
                  : 'report',
              )
            }
          >
            <ShieldAlert className="h-4 w-4 text-red-600" />

            {activePanel === 'report'
              ? 'Close report'
              : 'Report / view status'}
          </Button>
        )}
      </div>

      {activePanel === 'review' &&
        canShowReview && (
          <BookingReviewPanel
            bookingId={bookingId}
            token={token}
          />
        )}

      {activePanel === 'report' &&
        canShowReport && (
          <BookingReportPanel
            bookingId={bookingId}
            token={token}
          />
        )}
    </div>
  );
}

export default function BookingFeedbackActions(
  props: BookingFeedbackActionsProps,
) {
  const { user, token } = useAuth();

  if (!user || !token) {
    return null;
  }

  return (
    <FeedbackSession
      key={`${user.id}:${props.bookingId}`}
      {...props}
      token={token}
    />
  );
}
