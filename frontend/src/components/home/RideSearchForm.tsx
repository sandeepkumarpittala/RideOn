
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Search, Info } from 'lucide-react';

import Button from '../ui/Button';
import Input from '../ui/Input';
import Card from '../ui/Card';

import {
  rideSearchSchema,
  getLocalDate,
  type RideSearchInput,
} from '../../validators/ride.validator';

export default function RideSearchForm() {
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RideSearchInput>({
    resolver: zodResolver(rideSearchSchema),
    defaultValues: {
      pickup: '',
      destination: '',
      date: getLocalDate(),
    },
  });

  function onSubmit(data: RideSearchInput) {
    const searchParams = new URLSearchParams({
      pickup: data.pickup,
      destination: data.destination,
      date: data.date,
    });

    navigate(`/rides/find?${searchParams.toString()}`);
  }

  return (
    <section className="relative bg-background px-4 py-10 sm:px-6 lg:px-8">
      <Card className="mx-auto max-w-7xl p-6 shadow-lg sm:p-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-heading">
            Find your next ride
          </h2>

          <p className="mt-2 text-sm text-muted">
            Where are you travelling today?
          </p>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Input
            label="Leaving from"
            placeholder="Enter pickup location"
            error={errors.pickup?.message}
            {...register('pickup')}
          />

          <Input
            label="Going to"
            placeholder="Enter destination"
            error={errors.destination?.message}
            {...register('destination')}
          />

          <Input
            label="Travel date"
            type="date"
            min={getLocalDate()}
            error={errors.date?.message}
            {...register('date')}
          />

          <div className="sm:pt-6">
            <Button
              type="submit"
              size="lg"
              className="w-full py-3"
            >
              <Search className="h-5 w-5" />
              Search rides
            </Button>
          </div>
        </form>

        <div className="mt-5 flex items-center gap-2 text-sm text-muted">
          <Info className="h-4 w-4 shrink-0" />
          Find people travelling in the same direction.
        </div>
      </Card>
    </section>
  );
}
