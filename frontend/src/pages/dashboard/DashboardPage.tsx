
import { Link } from 'react-router-dom';
import {
  Bike,
  Search,
  ArrowRight,
  CalendarDays,
  Ticket,
  CheckCircle,
  User,
  Mail,
  Phone,
  ShieldCheck,
  MapPin,
} from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

const statistics = [
  {
    label: 'Rides offered',
    icon: Bike,
    value: '—',
    color: 'bg-green-50 text-green-700',
  },
  {
    label: 'Rides booked',
    icon: Ticket,
    value: '—',
    color: 'bg-blue-50 text-blue-700',
  },
  {
    label: 'Completed rides',
    icon: CheckCircle,
    value: '—',
    color: 'bg-purple-50 text-purple-700',
  },
];

export default function DashboardPage() {
  const { user } = useAuth();

  const firstName =
    user?.name.trim().split(/\s+/)[0] || 'Rider';

  const initials =
    user?.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('') || 'RO';

  return (
    <section className="min-h-screen bg-background px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="mx-auto max-w-7xl space-y-8">

        {/* Welcome banner */}
        <div className="relative overflow-hidden rounded-2xl bg-primary-dark p-6 text-white sm:p-10">

          <div className="relative z-10">
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-green-200">
              Your dashboard
            </p>

            <h1 className="text-3xl font-bold sm:text-4xl">
              Welcome back, {firstName}!
            </h1>

            <p className="mt-3 max-w-xl text-green-100">
              Ready for your next shared journey?
              Find a ride, offer your available seat,
              and manage your commuting activity.
            </p>
          </div>

          <Bike
            className="absolute -bottom-8 -right-5 h-48 w-48 text-white/10 sm:h-64 sm:w-64"
            aria-hidden="true"
          />
        </div>

        {/* Statistics */}
        <div>
          <h2 className="mb-4 text-xl font-bold text-heading">
            Your ride activity
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            {statistics.map(
              ({ label, icon: Icon, value, color }) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div
                    className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${color}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>

                  <p className="text-3xl font-bold text-heading">
                    {value}
                  </p>

                  <p className="mt-1 text-sm text-muted">
                    {label}
                  </p>
                </div>
              ),
            )}
          </div>

          <p className="mt-3 text-xs text-muted">
            Ride statistics will be available once
            ride management is connected.
          </p>
        </div>

        {/* Quick actions */}
        <div>
          <h2 className="mb-4 text-xl font-bold text-heading">
            Quick actions
          </h2>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {/* My Vehicles */}
<div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-primary-light text-primary">
    <Bike className="h-7 w-7" />
  </div>

  <h3 className="text-xl font-bold text-heading">
    My Vehicles
  </h3>

  <p className="mt-2 text-sm leading-relaxed text-muted">
    Register your motorcycle or scooter and manage
    your vehicles for shared journeys.
  </p>

  <Link
    to="/vehicles"
    className="mt-6 inline-flex items-center gap-2 rounded-lg border border-primary px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-light"
  >
    Manage vehicles
    <ArrowRight className="h-4 w-4" />
  </Link>

</div>

            {/* Find a ride */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-primary-light text-primary">
                <Search className="h-7 w-7" />
              </div>

              <h3 className="text-xl font-bold text-heading">
                Find a ride
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                Discover people travelling in your
                direction and find a suitable shared ride.
              </p>

              <Link
                to="/rides/find"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
              >
                Search rides
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Offer a ride */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-primary-light text-primary">
                <Bike className="h-7 w-7" />
              </div>

              <h3 className="text-xl font-bold text-heading">
                Offer a ride
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                Travelling somewhere? Share your
                available seat and split commuting expenses.
              </p>

              <Link
                to="/rides/offer"
                className="mt-6 inline-flex items-center gap-2 rounded-lg border border-primary px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-light"
              >
                Publish a ride
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Upcoming rides and account information */}
        <div className="grid gap-6 lg:grid-cols-3">

          {/* Upcoming rides */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">

            <div className="flex items-center gap-3">
              <CalendarDays className="h-5 w-5 text-primary" />

              <h2 className="text-xl font-bold text-heading">
                Upcoming rides
              </h2>
            </div>

            <div className="flex flex-col items-center justify-center px-4 py-14 text-center">

              <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
                <MapPin className="h-9 w-9 text-slate-400" />
              </div>

              <h3 className="text-lg font-semibold text-heading">
                No ride information available yet
              </h3>

              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                Your upcoming journeys will appear here
                when ride booking and management are
                connected.
              </p>

              <Link
                to="/rides/find"
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
              >
                Explore rides
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Account information */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

            <h2 className="text-xl font-bold text-heading">
              Account information
            </h2>

            <div className="my-6 flex flex-col items-center text-center">

              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-light text-2xl font-bold text-primary">
                {initials}
              </div>

              <h3 className="mt-4 font-bold text-heading">
                {user?.name || 'Ride On User'}
              </h3>

              <span className="mt-2 rounded-full bg-green-50 px-3 py-1 text-xs font-medium capitalize text-green-700">
                {user?.role || 'user'}
              </span>
            </div>

            <div className="space-y-5 border-t border-slate-200 pt-5">

              <div className="flex items-start gap-3">
                <User className="mt-1 h-5 w-5 shrink-0 text-slate-400" />

                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    Full name
                  </p>

                  <p className="mt-1 break-words text-sm font-medium text-heading">
                    {user?.name || 'Not available'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-1 h-5 w-5 shrink-0 text-slate-400" />

                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    Email address
                  </p>

                  <p className="mt-1 break-all text-sm font-medium text-heading">
                    {user?.email || 'Not available'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-1 h-5 w-5 shrink-0 text-slate-400" />

                <div>
                  <p className="text-xs text-muted">
                    Phone number
                  </p>

                  <p className="mt-1 text-sm font-medium text-heading">
                    {user?.phone || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-primary" />

                <div>
                  <p className="text-xs text-muted">
                    Session status
                  </p>

                  <p className="mt-1 text-sm font-medium text-primary">
                    {user ? 'Authenticated' : 'Unavailable'}
                  </p>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Bottom message */}
        <div className="rounded-xl border border-green-100 bg-primary-light p-5 text-center">

          <p className="font-semibold text-primary">
            Same direction. Shared journey.
          </p>

          <p className="mt-1 text-sm text-muted">
            Make everyday commuting more affordable,
            convenient and sustainable.
          </p>
        </div>

      </div>
    </section>
  );
}
