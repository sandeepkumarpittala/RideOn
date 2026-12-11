
import { MapPin, Users, Bike } from 'lucide-react';

const steps = [
  {
    icon: MapPin,
    title: 'Find your route',
    description:
      'Enter your pickup location, destination and preferred travel date.',
  },
  {
    icon: Users,
    title: 'Connect with a rider',
    description:
      'Discover people travelling in the same direction and request a suitable ride.',
  },
  {
    icon: Bike,
    title: 'Share your journey',
    description:
      'Coordinate your pickup, travel together and share commuting expenses.',
  },
];

export default function HowItWorksSection() {
  return (
    <section className="bg-background py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-14 text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary">
            Simple and convenient
          </p>

          <h2 className="text-3xl font-bold text-heading sm:text-4xl">
            How Ride On works
          </h2>

          <p className="mt-4 text-muted">
            Three simple steps to your next shared journey.
          </p>
        </div>

        <div className="grid gap-10 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, description }, index) => (
            <div key={title} className="text-center">
              <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
                <Icon
                  className="h-9 w-9 text-primary"
                  aria-hidden="true"
                />

                <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                  {index + 1}
                </span>
              </div>

              <h3 className="mb-3 text-xl font-bold text-heading">
                {title}
              </h3>

              <p className="mx-auto max-w-xs leading-relaxed text-muted">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
