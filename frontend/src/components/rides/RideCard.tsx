
import { Link } from 'react-router-dom';

import {
  ArrowRight,
  Bike,
  CircleDot,
  MapPin,
  Users,
  CalendarDays,
} from 'lucide-react';

import Card from '../ui/Card';

import type {
  PublicRide,
} from '../../types/ride.types';

interface RideCardProps {
  ride: PublicRide;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('') || 'U'
  );
}

function formatDepartureDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function formatDepartureTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(price);
}

export default function RideCard({
  ride,
}: RideCardProps) {
  const seatLabel =
    ride.availableSeats === 1
      ? '1 seat available'
      : `${ride.availableSeats} seats available`;

  return (
    <Card className="flex h-full flex-col gap-5 transition-shadow hover:shadow-md">

      {/* Departure and price */}
      <div className="flex items-start justify-between gap-4">

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm text-muted">
            <CalendarDays
              className="h-4 w-4 shrink-0"
              aria-hidden="true"
            />

            <span>
              {formatDepartureDate(ride.departureTime)}
            </span>
          </div>

          <p className="mt-2 text-2xl font-bold text-heading">
            {formatDepartureTime(ride.departureTime)}
          </p>

          <p className="mt-1 text-xs text-muted">
            Indian Standard Time
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-2xl font-bold text-primary">
            {ride.price === 0
              ? 'Free'
              : formatPrice(ride.price)}
          </p>

          <p className="mt-1 text-xs text-muted">
            per passenger
          </p>
        </div>

      </div>

      {/* Pickup and destination */}
      <div className="rounded-xl bg-slate-50 p-4">

        <div className="flex items-start gap-3">

          <CircleDot
            className="mt-1 h-5 w-5 shrink-0 text-primary"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted">
              Pickup
            </p>

            <p className="mt-1 wrap-break-word font-semibold text-heading">
              {ride.origin.address}
            </p>
          </div>

        </div>

        <div
          className="ml-2.5 h-7 border-l-2 border-dashed border-slate-300"
          aria-hidden="true"
        />

        <div className="flex items-start gap-3">

          <MapPin
            className="mt-1 h-5 w-5 shrink-0 text-red-500"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted">
              Destination
            </p>

            <p className="mt-1 wrap-break-word font-semibold text-heading">
              {ride.destination.address}
            </p>
          </div>

        </div>

      </div>

      {/* Driver and vehicle */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">

        <div className="flex min-w-0 items-center gap-3">

          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-light font-semibold text-primary"
            aria-hidden="true"
          >
            {getInitials(ride.driver.name)}
          </div>

          <div className="min-w-0">

            <p className="wrap-break-word font-semibold text-heading">
              {ride.driver.name}
            </p>

            <div className="mt-1 flex items-center gap-1.5 text-sm text-muted">

              <Bike
                className="h-4 w-4 shrink-0"
                aria-hidden="true"
              />

              <span className="wrap-break-word">
                {ride.vehicle.brand}{' '}
                {ride.vehicle.modelName}
                {' · '}
                {ride.vehicle.color}
              </span>

            </div>

          </div>

        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-light px-3 py-1.5 text-xs font-medium text-primary">

          <Users
            className="h-4 w-4"
            aria-hidden="true"
          />

          {seatLabel}

        </div>

      </div>

      {/* Optional description */}
      {ride.description && (
        <p className="line-clamp-2 wrap-break-word rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-muted">
          {ride.description}
        </p>
      )}

      {/* Ride details navigation */}
      <Link
        to={`/rides/${ride._id}`}
        className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        View ride details

        <ArrowRight
          className="h-4 w-4"
          aria-hidden="true"
        />
      </Link>

    </Card>
  );
}
