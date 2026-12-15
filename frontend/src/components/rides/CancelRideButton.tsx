
import { useRef, useState } from 'react';

import {
  XCircle,
  AlertTriangle,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';

import { useAuth } from '../../hooks/useAuth';

import {
  cancelRide,
} from '../../services/ride.service';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

interface CancelRideButtonProps {
  rideId: string;
  onCancelled: () => void;
}

export default function CancelRideButton({
  rideId,
  onCancelled,
}: CancelRideButtonProps) {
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

    setIsOpen(false);
    setReason('');
    setError('');
  }

  async function handleCancellation() {
    if (submittingRef.current) {
      return;
    }

    setError('');

    if (!token) {
      setError(
        'Please sign in to cancel this ride.',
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

    try {
      await cancelRide(
        rideId,
        trimmedReason
          ? { reason: trimmedReason }
          : {},
        token,
      );

      setIsOpen(false);
      setReason('');

      onCancelled();

    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError),
      );

    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (!isOpen) {
    return (
      <Button
        variant="danger"
        size="sm"
        onClick={openConfirmation}
      >
        <XCircle className="h-4 w-4" />
        Cancel
      </Button>
    );
  }

  return (
    <section
      className="w-full space-y-4 rounded-xl border border-red-200 bg-red-50 p-4"
      aria-label="Confirm ride cancellation"
    >

      {/* Confirmation heading */}
      <div className="flex items-start gap-3">

        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
        />

        <div>

          <h3 className="font-bold text-red-800">
            Cancel this ride?
          </h3>

          <p className="mt-2 text-sm leading-relaxed text-red-700">
            Your ride will be removed from available
            ride search results. This action cannot
            be undone.
          </p>

        </div>

      </div>

      {/* Optional cancellation reason */}
      <div className="space-y-2">

        <label
          htmlFor={`cancel-reason-${rideId}`}
          className="block text-sm font-medium text-heading"
        >
          Cancellation reason (optional)
        </label>

        <textarea
          id={`cancel-reason-${rideId}`}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setError('');
          }}
          rows={3}
          maxLength={300}
          disabled={isSubmitting}
          placeholder="Why are you cancelling this ride?"
          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-heading outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
        />

        <p className="text-right text-xs text-muted">
          {reason.length}/300 characters
        </p>

      </div>

      {/* API or validation errors */}
      {error && (
        <Alert
          variant="error"
          title="Unable to cancel ride"
        >
          {error}
        </Alert>
      )}

      {/* Confirmation actions */}
      <div className="flex flex-wrap gap-3">

        <Button
          variant="outline"
          size="sm"
          disabled={isSubmitting}
          onClick={closeConfirmation}
        >
          Keep ride
        </Button>

        <Button
          variant="danger"
          size="sm"
          isLoading={isSubmitting}
          disabled={isSubmitting}
          onClick={() => {
            void handleCancellation();
          }}
        >
          <XCircle className="h-4 w-4" />
          Confirm cancellation
        </Button>

      </div>

    </section>
  );
}
