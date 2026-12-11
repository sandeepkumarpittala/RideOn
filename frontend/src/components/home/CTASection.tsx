
import { Link } from 'react-router-dom';
import { ArrowRight, Bike } from 'lucide-react';

export default function CTASection() {
  return (
    <section className="bg-primary-dark py-16 lg:py-20">
      <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
        <Bike
          className="mx-auto mb-6 h-12 w-12 text-green-200"
          aria-hidden="true"
        />

        <h2 className="text-3xl font-bold text-white sm:text-4xl">
          Ready to share your journey?
        </h2>

        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-green-100">
          Whether you are travelling to work, college or
          anywhere else, make your next commute a shared
          experience with Ride On.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 font-semibold text-primary-dark transition-colors hover:bg-green-50"
          >
            Get started
            <ArrowRight className="h-5 w-5" />
          </Link>

          <Link
            to="/rides/offer"
            className="rounded-xl border border-white px-6 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
          >
            Offer a ride
          </Link>
        </div>
      </div>
    </section>
  );
}
