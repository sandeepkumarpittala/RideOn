
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bike,
  MapPin,
  Route,
  Wallet,
} from 'lucide-react';

export default function HeroSection() {
  return (
    <section className="overflow-hidden bg-primary-light">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">

        {/* Hero content */}
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-green-100 px-4 py-2 text-sm font-medium text-primary">
            <Bike className="h-4 w-4" />
            Smarter everyday commuting
          </div>

          <h1 className="text-4xl font-bold leading-tight tracking-tight text-heading sm:text-5xl lg:text-6xl">
            Same direction.
            <span className="block text-primary">
              Shared journey.
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            Connect with people travelling in your direction.
            Share a bike ride, reduce your travel costs,
            and make everyday commuting easier.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              to="/rides/find"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              Find a ride
              <ArrowRight className="h-5 w-5" />
            </Link>

            <Link
              to="/rides/offer"
              className="inline-flex items-center gap-2 rounded-xl border border-primary px-6 py-3.5 font-semibold text-primary transition-colors hover:bg-green-100"
            >
              <Bike className="h-5 w-5" />
              Offer a ride
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap gap-5 text-sm text-slate-600">
            <span className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-primary" />
              Affordable travel
            </span>

            <span className="flex items-center gap-2">
              <Route className="h-5 w-5 text-primary" />
              Shared routes
            </span>
          </div>
        </div>

        {/* Illustrative ride card */}
        <div className="rounded-3xl border border-green-200 bg-green-100 p-6 sm:p-10">
          <div className="mx-auto max-w-sm rounded-2xl bg-white p-6 shadow-xl">

            <div className="mb-6 flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-light">
                <Bike className="h-8 w-8 text-primary" />
              </div>

              <div>
                <h2 className="font-bold text-heading">
                  Your next journey
                </h2>
                <p className="text-sm text-muted">
                  Example shared ride
                </p>
              </div>
            </div>

            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <MapPin className="h-6 w-6 text-primary" />
                <div>
                  <p className="text-xs text-muted">Pickup</p>
                  <p className="font-semibold">Madhapur</p>
                </div>
              </div>

              <div className="ml-3 h-8 border-l-2 border-dashed border-green-300" />

              <div className="flex items-center gap-4">
                <MapPin className="h-6 w-6 text-primary" />
                <div>
                  <p className="text-xs text-muted">
                    Destination
                  </p>
                  <p className="font-semibold">
                    Gachibowli
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-5">
              <div>
                <p className="text-xs text-muted">
                  Example contribution
                </p>
                <p className="text-2xl font-bold text-primary">
                  ₹40
                </p>
              </div>

              <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-primary">
                Shared ride
              </span>
            </div>
          </div>

          <p className="mt-6 text-center text-sm font-medium text-green-800">
            Your route. Your ride. Your community.
          </p>
        </div>
      </div>
    </section>
  );
}
