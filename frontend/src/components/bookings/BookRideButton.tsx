import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Bike,
  CheckCircle,
  LogIn,
  ShieldCheck,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';

import { useAuth } from '../../hooks/useAuth';

import {
  createBooking,
} from '../../services/booking.service';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

import type {
  Booking,
} from '../../types/booking.types';

import type {
  PublicRide,
} from '../../types/ride.types';

interface BookRideButtonProps {
  ride: PublicRide;
  onBooked: (booking: Booking) => void;
}

export default function BookRideButton({
  ride,
  onBooked,
}: BookRideButtonProps) {
  const {
    user,
    token,
    isAuthenticated,
    isLoading,
  } = useAuth();

  const [isConfirming, setIsConfirming] =
    useState(false);

  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const [error, setError] =
    useState('');

  const [booking, setBooking] =
    useState<Booking | null>(null);

  const submittingRef = useRef(false);

  const formattedPrice =
    ride.price === 0
      ? 'Free'
      : new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
          maximumFractionDigits: 0,
        }).format(ride.price);

  function openConfirmation() {
    setError('');
    setIsConfirming(true);
  }

  function closeConfirmation() {
    if (submittingRef.current) {
      return;
    }

    setError('');
    setIsConfirming(false);
  }

  async function handleBooking() {
    if (
      submittingRef.current ||
      booking ||
      !token ||
      !user ||
      !isAuthenticated
    ) {
      return;
    }

    if (user.id === ride.driver._id) {
      setError('You cannot book your own ride.');
      return;
    }

    if (
      ride.status !== 'published' ||
      ride.availableSeats < 1 ||
      new Date(ride.departureTime).getTime() <= Date.now()
    ) {
      setError('This ride is no longer available.');
      return;
    }

    submittingRef.current = true;

    setIsSubmitting(true);
    setError('');

    try {
      const response = await createBooking(
        {
          ride: ride._id,
        },
        token,
      );

      const confirmedBooking =
        response.data.booking;

      setBooking(confirmedBooking);
      setIsConfirming(false);

      onBooked(confirmedBooking);

    } catch (error) {
      setError(getApiErrorMessage(error));

    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  // Successful booking
  if (booking) {
    return (
      <div className="space-y-4">

        <Alert
          variant="success"
          title="Booking confirmed"
        >
          Your seat has been successfully reserved.
        </Alert>

        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">

          <div className="flex items-center gap-2 font-semibold text-emerald-700">

            <CheckCircle
              className="h-5 w-5"
              aria-hidden="true"
            />

            Reservation successful

          </div>

          <div className="flex items-center justify-between gap-2 text-sm">

            <span className="text-muted">
              Booking status
            </span>

            <span className="font-semibold capitalize text-emerald-700">
              {booking.status}
            </span>

          </div>

          <div className="flex items-center justify-between gap-2 text-sm">

            <span className="text-muted">
              Journey price
            </span>

            <span className="font-semibold text-heading">
              {booking.price === 0
                ? 'Free'
                : `₹${booking.price}`}
            </span>

          </div>

          <div className="border-t border-emerald-200 pt-3">

            <p className="text-xs text-muted">
              Booking reference
            </p>

            <p className="mt-1 break-all text-xs font-medium text-heading">
              {booking._id}
            </p>

          </div>

        </div>

        <Link
          to="/bookings/my"
          className="flex w-full items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-dark"
        >
          View my bookings
        </Link>

      </div>
    );
  }

  // Authentication loading
  if (isLoading) {
    return (
      <Button
        disabled
        isLoading
        size="lg"
        className="w-full"
      >
        Checking account
      </Button>
    );
  }

  // Guest user
  if (!isAuthenticated || !token || !user) {
    return (
      <div className="space-y-3">

        <Link
          to="/login"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 font-semibold text-white hover:bg-primary-dark"
        >

          <LogIn
            className="h-5 w-5"
            aria-hidden="true"
          />

          Log in to book

        </Link>

        <p className="text-center text-xs leading-relaxed text-muted">
          Sign in to your Ride On account
          to reserve a seat.
        </p>

      </div>
    );
  }

  // Own ride protection
  if (user.id === ride.driver._id) {
    return (
      <Alert
        variant="info"
        title="Your published ride"
      >
        You cannot book your own ride.
      </Alert>
    );
  }

  // Ride availability
  if (
    ride.status !== 'published' ||
    ride.availableSeats < 1
  ) {
    return (
      <Alert
        variant="warning"
        title="Ride unavailable"
      >
        This ride is no longer available for booking.
      </Alert>
    );
  }

  return (
    <div className="space-y-4">

      {error && (
        <Alert
          variant="error"
          title="Unable to book ride"
        >
          {error}
        </Alert>
      )}

      {!isConfirming ? (

        <>

          <Button
            size="lg"
            className="w-full"
            onClick={openConfirmation}
          >

            <Bike
              className="h-5 w-5"
              aria-hidden="true"
            />

            Book Ride

          </Button>

          <p className="text-center text-xs leading-relaxed text-muted">
            Reserve your seat instantly.
          </p>

        </>

      ) : (

        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">

          <div className="flex items-center gap-2">

            <ShieldCheck
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />

            <h3 className="font-semibold text-heading">
              Confirm your booking
            </h3>

          </div>

          <p className="text-sm leading-relaxed text-muted">
            You are reserving one seat for this journey.
            Please review the ride details before confirming.
          </p>

          <div className="flex items-center justify-between border-y border-slate-200 py-3">

            <span className="text-sm text-muted">
              Journey price
            </span>

            <span className="text-lg font-bold text-primary">
              {formattedPrice}
            </span>

          </div>

          <Button
            size="lg"
            className="w-full"
            isLoading={isSubmitting}
            disabled={isSubmitting}
            onClick={() => {
              void handleBooking();
            }}
          >
            Confirm booking
          </Button>

          <Button
            variant="outline"
            className="w-full"
            disabled={isSubmitting}
            onClick={closeConfirmation}
          >
            Go back
          </Button>

        </div>

      )}

    </div>
  );
}