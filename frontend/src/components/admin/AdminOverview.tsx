import { useEffect, useState } from 'react';

import {
  Users,
  Bike,
  CalendarDays,
  Flag,
  Star,
  ShieldCheck,
} from 'lucide-react';

import Alert from '../ui/Alert';
import Spinner from '../ui/Spinner';

import {
  getAdminDashboard,
  getAdminError,
} from '../../services/admin.service';

import type {
  AdminDashboard,
} from '../../types/admin.types';

interface OverviewProps {
  token: string;
  revision: number;
}

interface OverviewState {
  revision: number;
  data?: AdminDashboard;
  error?: string;
}

export default function AdminOverview({
  token,
  revision,
}: OverviewProps) {
  const [result, setResult] =
    useState<OverviewState | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    void getAdminDashboard(
      token,
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ revision, data });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            revision,
            error: getAdminError(error),
          });
        }
      });

    return () => controller.abort();
  }, [token, revision]);

  const current =
    result?.revision === revision
      ? result
      : null;

  if (!current) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (current.error || !current.data) {
    return (
      <Alert variant="error">
        {current.error || 'Dashboard unavailable'}
      </Alert>
    );
  }

  const data = current.data;

  const statistics = [
    {
      label: 'Total users',
      value: data.users.total,
      detail: `${data.users.active} active users`,
      icon: Users,
    },
    {
      label: 'Total rides',
      value: data.rides.total,
      detail: `${data.rides.published} published`,
      icon: Bike,
    },
    {
      label: 'Total bookings',
      value: data.bookings.total,
      detail: `${data.bookings.completed} completed`,
      icon: CalendarDays,
    },
    {
      label: 'Pending reports',
      value: data.reports.pending,
      detail: `${data.reports.underReview} under review`,
      icon: Flag,
    },
    {
      label: 'Total reviews',
      value: data.reviews.total,
      detail: 'All submitted reviews',
      icon: Star,
    },
    {
      label: 'Administrators',
      value: data.users.administrators,
      detail: `${data.users.inactive} inactive accounts`,
      icon: ShieldCheck,
    },
  ];

  const rideStatuses = [
    ['Published', data.rides.published],
    ['Booked', data.rides.booked],
    ['In progress', data.rides.inProgress],
    ['Completed', data.rides.completed],
    ['Cancelled', data.rides.cancelled],
    ['Expired', data.rides.expired],
  ] as const;

  return (
    <div className="space-y-6">

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statistics.map((item) => {
          const Icon = item.icon;

          return (
            <article
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="mb-4 flex items-center justify-between">

                <p className="text-sm font-medium text-muted">
                  {item.label}
                </p>

                <span className="rounded-xl bg-primary-light p-3 text-primary">
                  <Icon className="h-5 w-5" />
                </span>

              </div>

              <p className="text-3xl font-bold text-heading">
                {item.value.toLocaleString('en-IN')}
              </p>

              <p className="mt-2 text-sm text-muted">
                {item.detail}
              </p>
            </article>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">

        <section className="rounded-2xl border border-slate-200 bg-white p-6">

          <h2 className="mb-6 text-lg font-semibold">
            Ride status
          </h2>

          <div className="space-y-4">
            {rideStatuses.map(([label, value]) => (
              <div key={label}>

                <div className="mb-2 flex justify-between text-sm">
                  <span>{label}</span>
                  <span className="font-semibold">
                    {value}
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${
                        data.rides.total
                          ? value / data.rides.total * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>

              </div>
            ))}
          </div>

        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">

          <h2 className="mb-4 text-lg font-semibold">
            Platform activity
          </h2>

          <dl className="divide-y divide-slate-100">

            {[
              ['Registered vehicles', data.vehicles.total],
              ['Confirmed bookings', data.bookings.confirmed],
              ['Ongoing journeys', data.bookings.inProgress],
              ['Completed bookings', data.bookings.completed],
              ['Cancelled bookings', data.bookings.cancelled],
              ['Resolved reports', data.reports.resolved],
              ['Dismissed reports', data.reports.dismissed],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between py-3 text-sm"
              >
                <dt className="text-slate-600">
                  {label}
                </dt>

                <dd className="font-semibold">
                  {value}
                </dd>
              </div>
            ))}

          </dl>

        </section>

      </div>

      <p className="text-xs text-muted">
        Last updated:{' '}
        {new Date(data.generatedAt).toLocaleString()}
      </p>

    </div>
  );
}
