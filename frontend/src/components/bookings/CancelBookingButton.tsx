import { useRef, useState } from 'react';

import {
  AlertTriangle,
  XCircle,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';

import { useAuth } from '../../hooks/useAuth';

import {
  cancelBooking,
} from '../../services/booking.service';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

interface CancelBookingButtonProps {
  bookingId: string;
  onCancelled: (message: string) => void;
}

export default function CancelBookingButton({
  bookingId,
  onCancelled,
}: CancelBookingButtonProps) {
  const { token } = useAuth();

  const [isOpen, setIsOpen] =
    useState(false);

  const [reason, setReason] =
    useState('');

  const [error, setError] =
    useState('');

  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const submittingRef = useRef(false);

  function openConfirmation() {
    setReason('');
    setError('');
    setIsOpen(true);
  }

  function closeConfirmation() {
    if (submittingRef.current) {
      return;
    }

    setReason('');
    setError('');
    setIsOpen(false);
  }

  async function handleCancellation() {
    if (submittingRef.current) {
      return;
    }

    if (!token) {
      setError(
        'Please sign in to cancel your booking.',
      );
      return;
    }

    const trimmedReason = reason.trim();

    if (
      trimmedReason.length > 0 &&
      trimmedReason.length < 3
    ) {
      setError(
        'Cancellation reason must contain at least 3 characters.',
      );
      return;
    }

    if (trimmedReason.length > 300) {
      setError(
        'Cancellation reason cannot exceed 300 characters.',
      );
      return;
    }

    submittingRef.current = true;

    setIsSubmitting(true);
    setError('');

    let successMessage: string;

    try {
      const response = await cancelBooking(
        bookingId,
        trimmedReason
          ? { reason: trimmedReason }
          : {},
        token,
      );

      successMessage = response.data.seatRestored
        ? 'Booking cancelled successfully. Your reserved seat has been released.'
        : 'Booking cancelled successfully. The ride is no longer available.';

    } catch (error) {
      setError(getApiErrorMessage(error));
      return;

    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }

    setIsOpen(false);
    setReason('');

    onCancelled(successMessage);
  }

  if (!isOpen) {
    return (
      <Button
        variant="outline"
        className="w-full border-red-200 text-red-600 hover:bg-red-50"
        onClick={openConfirmation}
      >
        <XCircle
          className="h-4 w-4"
          aria-hidden="true"
        />

        Cancel booking

      </Button>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-red-200 bg-red-50 p-4">

      <div className="flex items-center gap-2">

        <AlertTriangle
          className="h-5 w-5 shrink-0 text-red-600"
          aria-hidden="true"
        />

        <h3 className="font-semibold text-red-700">
          Cancel this booking?
        </h3>

      </div>

      <p className="text-sm leading-relaxed text-muted">
        Your reservation will be cancelled.
        Your booking history will be preserved.
        This action cannot be undone.
      </p>

      {error && (
        <Alert
          variant="error"
          title="Cancellation failed"
        >
          {error}
        </Alert>
      )}

      <div className="space-y-2">

        <label
          htmlFor={`cancel-reason-${bookingId}`}
          className="block text-sm font-medium text-heading"
        >
          Cancellation reason (optional)
        </label>

        <textarea
          id={`cancel-reason-${bookingId}`}
          value={reason}
          onChange={(event) =>
            setReason(event.target.value)
          }
          maxLength={300}
          rows={3}
          disabled={isSubmitting}
          placeholder="Why are you cancelling?"
          className="w-full resize-y rounded-lg border border-slate-300 bg-white p-3 text-sm text-heading outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />

        <p className="text-right text-xs text-muted">
          {reason.length}/300 characters
        </p>

      </div>

      <Button
        variant="danger"
        className="w-full"
        disabled={isSubmitting}
        isLoading={isSubmitting}
        onClick={() => {
          void handleCancellation();
        }}
      >
        Confirm cancellation
      </Button>

      <Button
        variant="outline"
        className="w-full"
        disabled={isSubmitting}
        onClick={closeConfirmation}
      >
        Keep booking
      </Button>

    </div>
  );
}