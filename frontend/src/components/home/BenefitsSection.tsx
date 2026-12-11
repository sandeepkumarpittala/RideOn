
import { Wallet, Users, Leaf } from 'lucide-react';
import Card from '../ui/Card';

const benefits = [
  {
    icon: Wallet,
    title: 'Save money',
    description:
      'Share fuel and commuting expenses instead of paying the entire travel cost yourself.',
  },
  {
    icon: Users,
    title: 'Ride together',
    description:
      'Connect with people travelling along similar routes and make everyday commuting more social.',
  },
  {
    icon: Leaf,
    title: 'Travel greener',
    description:
      'Reduce unnecessary vehicle trips by sharing available seats on existing journeys.',
  },
];

export default function BenefitsSection() {
  return (
    <section className="bg-white py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary">
            The benefits
          </p>

          <h2 className="text-3xl font-bold text-heading sm:text-4xl">
            Why choose Ride On?
          </h2>

          <p className="mt-4 text-muted">
            Make your everyday commute more rewarding.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {benefits.map(({ icon: Icon, title, description }) => (
            <Card
              key={title}
              className="p-8 transition-shadow hover:shadow-lg"
            >
              <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-light">
                <Icon
                  className="h-7 w-7 text-primary"
                  aria-hidden="true"
                />
              </div>

              <h3 className="mb-3 text-xl font-bold text-heading">
                {title}
              </h3>

              <p className="leading-relaxed text-muted">
                {description}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
