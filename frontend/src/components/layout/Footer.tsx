
import { Link } from 'react-router-dom';
import { Bike } from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

const quickLinks = [
  { label: 'Home', path: '/' },
  { label: 'Find a ride', path: '/rides/find' },
  { label: 'Offer a ride', path: '/rides/offer' },
];

const guestLinks = [
  { label: 'Log in', path: '/login' },
  { label: 'Create account', path: '/register' },
];

const authenticatedLinks = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'My Rides', path: '/rides/my' },
  { label: 'My Bookings', path: '/bookings/my' },
  { label: 'Driver Bookings', path: '/bookings/driver' },
  { label: 'My Vehicles', path: '/vehicles' },
  { label: 'My Profile', path: '/profile' },
];

export default function Footer() {
  const {
    isAuthenticated,
    isLoading,
  } = useAuth();

  const accountLinks = isAuthenticated
    ? authenticatedLinks
    : guestLinks;

  return (
    <footer className="bg-slate-900 text-slate-300">

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">

        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">

          {/* Brand information */}
          <div className="lg:col-span-2">

            <Link
              to="/"
              className="inline-flex items-center gap-3"
            >

              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary">

                <Bike
                  className="h-6 w-6 text-white"
                  aria-hidden="true"
                />

              </div>

              <span className="text-2xl font-bold text-white">
                Ride On
              </span>

            </Link>

            <p className="mt-4 font-medium text-green-400">
              Same direction. Shared journey.
            </p>

            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
              A bike-pooling platform designed to make
              everyday commuting more affordable,
              convenient and sustainable.
            </p>

          </div>

          {/* Quick navigation */}
          <div>

            <h3 className="mb-4 font-semibold text-white">
              Quick links
            </h3>

            <ul className="space-y-3">

              {quickLinks.map((link) => (

                <li key={link.path}>

                  <Link
                    to={link.path}
                    className="text-sm transition-colors hover:text-green-400"
                  >
                    {link.label}
                  </Link>

                </li>

              ))}

            </ul>

          </div>

          {/* Authentication-aware account links */}
          <div>

            <h3 className="mb-4 font-semibold text-white">
              Account
            </h3>

            {isLoading ? (

              <p
                role="status"
                className="text-sm text-slate-400"
              >
                Loading account...
              </p>

            ) : (

              <ul className="space-y-3">

                {accountLinks.map((link) => (

                  <li key={link.path}>

                    <Link
                      to={link.path}
                      className="text-sm transition-colors hover:text-green-400"
                    >
                      {link.label}
                    </Link>

                  </li>

                ))}

              </ul>

            )}

          </div>

        </div>

        {/* Copyright */}
        <div className="mt-10 border-t border-slate-700 pt-6 text-center text-sm text-slate-400">
          © {new Date().getFullYear()} Ride On.
          All rights reserved.
        </div>

      </div>

    </footer>
  );
}
