
import { useSearchParams, Link } from 'react-router-dom';
import { MapPin, CalendarDays, Search } from 'lucide-react';

import Card from '../../components/ui/Card';
import Alert from '../../components/ui/Alert';

export default function FindRidePage() {
  const [searchParams] = useSearchParams();

  const pickup = searchParams.get('pickup');
  const destination = searchParams.get('destination');
  const date = searchParams.get('date');

  const hasSearch = Boolean(
    pickup && destination && date,
  );

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-heading">
        Find a ride
      </h1>

      <p className="mt-2 text-muted">
        Discover shared rides for your journey.
      </p>

      <Card className="mt-8 space-y-5">
        {hasSearch ? (
          <>
            <h2 className="text-xl font-semibold">
              Your search
            </h2>

            <div className="flex items-center gap-3">
              <MapPin className="h-5 w-5 text-primary" />
              <span>Pickup: {pickup}</span>
            </div>

            <div className="flex items-center gap-3">
              <MapPin className="h-5 w-5 text-primary" />
              <span>Destination: {destination}</span>
            </div>

            <div className="flex items-center gap-3">
              <CalendarDays className="h-5 w-5 text-primary" />
              <span>Date: {date}</span>
            </div>

            <Alert variant="info">
              Search parameters received successfully.
              Live ride results will be available after
              backend ride integration.
            </Alert>
          </>
        ) : (
          <div className="py-8 text-center">
            <Search className="mx-auto mb-4 h-10 w-10 text-primary" />

            <h2 className="text-lg font-semibold">
              Start your ride search
            </h2>

            <p className="mt-2 text-muted">
              Enter your pickup and destination to begin.
            </p>
          </div>
        )}

        <Link
          to="/"
          className="inline-block font-medium text-primary hover:underline"
        >
          Back to home
        </Link>
      </Card>
    </section>
  );
}
