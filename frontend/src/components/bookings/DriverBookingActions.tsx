import { useEffect, useRef, useState } from 'react';

import {
  Play,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';

import { useAuth } from '../../hooks/useAuth';

import {
  startJourney,
  completeJourney,
  cancelBooking,
} from '../../services/booking.service';

import { getApiErrorMessage } from '../../utils/apiError';

import type {
  BookingDetails,
} from '../../types/booking.types';

type DriverAction = 'start' | 'complete' | 'cancel';

interface DriverBookingActionsProps {
  booking: BookingDetails;
  onUpdated: (message: string) => void;
}

const actionConfig = {
  start: {
    title: 'Start journey',
    description:
      'Confirm that the passenger has arrived and the journey is starting.',
    buttonLabel: 'Confirm start',
  },

  complete: {
    title: 'Complete journey',
    description:
      'Confirm that the passenger has reached the destination. This action cannot be undone.',
    buttonLabel: 'Confirm completion',
  },

  cancel: {
    title: 'Cancel booking',
    description:
      'Cancelling this booking will also cancel the associated ride.',
    buttonLabel: 'Confirm cancellation',
  },
};

export default function DriverBookingActions({
  booking,
  onUpdated,
}: DriverBookingActionsProps) {
  const { token } = useAuth();

  const [now, setNow] = useState(() => Date.now());

  const [action, setAction] =
    useState<DriverAction | null>(null);

  const [reason, setReason] = useState('');

  const [error, setError] = useState('');

  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const submittingRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const ride = booking.ride;

  const departureReached = ride
    ? new Date(ride.departureTime).getTime() <= now
    : false;

  const canStart =
    booking.status === 'confirmed' &&
    ride?.status === 'booked' &&
    departureReached;

  const canCancel =
    booking.status === 'confirmed' &&
    ride?.status === 'booked' &&
    !departureReached;

  const canComplete =
    booking.status === 'in_progress' &&
    ride?.status === 'in_progress';

  const waitingForDeparture =
    booking.status === 'confirmed' &&
    ride?.status === 'booked' &&
    !departureReached;

  function openAction(nextAction: DriverAction) {
    setAction(nextAction);
    setReason('');
    setError('');
  }

  function closeAction() {
    if (submittingRef.current) {
      return;
    }

    setAction(null);
    setReason('');
    setError('');
  }

  async function handleConfirm() {
    if (!action || submittingRef.current) {
      return;
    }

    if (!token) {
      setError('Please sign in again.');
      return;
    }

    const currentTime = Date.now();

    const hasDeparted = ride
      ? new Date(ride.departureTime).getTime() <= currentTime
      : false;

    const isAllowed =
      (action === 'start' &&
        booking.status === 'confirmed' &&
        ride?.status === 'booked' &&
        hasDeparted) ||
      (action === 'cancel' &&
        booking.status === 'confirmed' &&
        ride?.status === 'booked' &&
        !hasDeparted) ||
      (action === 'complete' && canComplete);

    if (!isAllowed) {
      setError(
        'This action is no longer available. Refresh your bookings.',
      );

      return;
    }

    const trimmedReason = reason.trim();

    if (
      action === 'cancel' &&
      trimmedReason &&
      (trimmedReason.length < 3 ||
        trimmedReason.length > 300)
    ) {
      setError(
        'Cancellation reason must contain 3 to 300 characters.',
      );

      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    try {
      let message: string;

      if (action === 'start') {
        const response = await startJourney(
          booking._id,
          token,
        );

        message = response.message;

      } else if (action === 'complete') {
        const response = await completeJourney(
          booking._id,
          token,
        );

        message = response.message;

      } else {
        await cancelBooking(
          booking._id,
          trimmedReason
            ? { reason: trimmedReason }
            : {},
          token,
        );

        message =
          'Booking and associated ride cancelled successfully.';
      }

      setAction(null);
      setReason('');

      onUpdated(message);

    } catch (error) {
      setError(getApiErrorMessage(error));

    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (
    !canStart &&
    !canCancel &&
    !canComplete &&
    !waitingForDeparture &&
    !action
  ) {
    return null;
  }

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">

      {!action && (
        <>

          {waitingForDeparture && (
            <div className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-700">

              <Clock className="h-4 w-4 shrink-0" />

              <p>
                You can start this journey at the scheduled
                departure time.
              </p>

            </div>
          )}

          {(canStart || waitingForDeparture) && (
            <Button
              className="w-full"
              disabled={!canStart}
              onClick={() => openAction('start')}
            >
              <Play className="h-4 w-4" />
              Start journey
            </Button>
          )}

          {canComplete && (
            <Button
              className="w-full"
              onClick={() => openAction('complete')}
            >
              <CheckCircle className="h-4 w-4" />
              Complete journey
            </Button>
          )}

          {canCancel && (
            <Button
              variant="outline"
              className="w-full border-red-200 text-red-600 hover:bg-red-50"
              onClick={() => openAction('cancel')}
            >
              <XCircle className="h-4 w-4" />
              Cancel booking
            </Button>
          )}

        </>
      )}

      {action && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">

          <div className="flex items-start gap-3">

            <AlertTriangle
              className="mt-1 h-5 w-5 shrink-0 text-amber-600"
            />

            <div>

              <h3 className="font-semibold text-heading">
                {actionConfig[action].title}
              </h3>

              <p className="mt-1 text-sm text-muted">
                {actionConfig[action].description}
              </p>

            </div>

          </div>

          {action === 'cancel' && (
            <label className="block">

              <span className="text-sm font-medium text-heading">
                Cancellation reason (optional)
              </span>

              <textarea
                value={reason}
                onChange={(event) =>
                  setReason(event.target.value)
                }
                maxLength={300}
                rows={3}
                disabled={isSubmitting}
                placeholder="Explain why you are cancelling..."
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none focus:border-primary"
              />

              <span className="block text-right text-xs text-muted">
                {reason.length}/300
              </span>

            </label>
          )}

          {error && (
            <Alert
              variant="error"
              title="Action failed"
            >
              {error}
            </Alert>
          )}

          <div className="flex flex-wrap gap-2">

            <Button
              variant="outline"
              disabled={isSubmitting}
              onClick={closeAction}
            >
              Go back
            </Button>

            <Button
              variant={
                action === 'cancel'
                  ? 'danger'
                  : 'primary'
              }
              isLoading={isSubmitting}
              disabled={isSubmitting}
              onClick={() => {
                void handleConfirm();
              }}
            >
              {actionConfig[action].buttonLabel}
            </Button>

          </div>

        </div>
      )}

    </div>
  );
}