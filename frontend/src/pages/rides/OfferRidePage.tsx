import AddressSearch from '../../components/maps/AddressSearch';

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  ArrowLeft,
  ArrowRight,
  Bike,
  MapPin,
  CalendarClock,
  IndianRupee,
  Users,
  ShieldCheck,
  CheckCircle,
  Plus,
  RefreshCw,
  CircleDot,
  Info,
} from 'lucide-react';

import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import LocationPicker from '../../components/maps/LocationPicker';

import type {
  MapCoordinates,
} from '../../components/maps/RideMap';

import { useAuth } from '../../hooks/useAuth';

import { getVehicles } from '../../services/vehicle.service';
import { createRide } from '../../services/ride.service';

import {
  offerRideSchema,
  getLocalDate,
  toDepartureISOString,
  type OfferRideFormData,
} from '../../validators/ride.validator';

import type { Vehicle } from '../../types/vehicle.types';
import type { Ride } from '../../types/ride.types';

import { getApiErrorMessage } from '../../utils/apiError';

function getDefaultValues(): OfferRideFormData {
  return {
    vehicle: '',
    pickup: '',
    destination: '',
    departureDate: getLocalDate(),
    departureTime: '',
    price: 40,
    description: '',
  };
}

const fieldClassName =
  'w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-heading outline-none focus:border-primary focus:ring-2 focus:ring-green-100 disabled:bg-slate-100';

export default function OfferRidePage() {
  const { token } = useAuth();

  if (!token) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <Alert variant="error">
          Authentication required. Please log in again.
        </Alert>
      </div>
    );
  }

  return <OfferRideForm key={token} token={token} />;
}

function OfferRideForm({
  token,
}: {
  token: string;
}) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [publishedRide, setPublishedRide] =
    useState<Ride | null>(null);

  const [originCoordinates, setOriginCoordinates] =
    useState<MapCoordinates | null>(null);

  const [destinationCoordinates, setDestinationCoordinates] =
    useState<MapCoordinates | null>(null);

  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: {
      errors,
      isSubmitting,
    },
  } = useForm<OfferRideFormData>({
    resolver: zodResolver(offerRideSchema),
    defaultValues: getDefaultValues(),
    mode: 'onBlur',
  });

  // Load the authenticated user's active vehicles.
  useEffect(() => {
    let cancelled = false;

    async function loadVehicles() {
      setIsLoading(true);
      setLoadError('');

      try {
        const response = await getVehicles(token);

        if (cancelled) {
          return;
        }

        const activeVehicles =
          response.data.vehicles.filter(
            (vehicle) =>
              vehicle.isActive &&
              vehicle.passengerCapacity === 1,
          );

        setVehicles(activeVehicles);

        // Automatically select a vehicle if only one exists.
        setValue(
          'vehicle',
          activeVehicles.length === 1
            ? activeVehicles[0]._id
            : '',
          {
            shouldValidate: false,
          },
        );
      } catch (error) {
        if (!cancelled) {
          setVehicles([]);
          setLoadError(getApiErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadVehicles();

    return () => {
      cancelled = true;
    };
  }, [token, reloadKey, setValue]);

  // Submit a validated ride to the backend.
  async function onSubmit(data: OfferRideFormData) {
    if (submittingRef.current) {
      return;
    }

    setActionError('');

    const selectedVehicle = vehicles.find(
      (vehicle) => vehicle._id === data.vehicle,
    );

    if (!selectedVehicle) {
      setActionError(
        'Please select an active registered vehicle.',
      );
      return;
    }

    submittingRef.current = true;

    try {
      const departureTime = toDepartureISOString(
        data.departureDate,
        data.departureTime,
      );

      const response = await createRide(
        {
          vehicle: data.vehicle,

          origin: {
            address: data.pickup,
            ...(originCoordinates ?? {}),
          },

          destination: {
            address: data.destination,
            ...(destinationCoordinates ?? {}),
          },

          departureTime,

          price: data.price,

          ...(data.description
            ? { description: data.description }
            : {}),
        },
        token,
      );

      setPublishedRide(response.data.ride);

      reset(getDefaultValues());

      setOriginCoordinates(null);
      setDestinationCoordinates(null);

      window.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    } catch (error) {
      setActionError(getApiErrorMessage(error));
    } finally {
      submittingRef.current = false;
    }
  }

  function handlePublishAnother() {
    setPublishedRide(null);
    setActionError('');

    setOriginCoordinates(null);
    setDestinationCoordinates(null);

    reset({
      ...getDefaultValues(),
      vehicle:
        vehicles.length === 1
          ? vehicles[0]._id
          : '',
    });
  }

  return (
    <section className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">

        {/* Back navigation */}
        <Link
          to="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>

        {/* Page header */}
        <div className="mb-8">
          <div className="mb-4 inline-flex rounded-xl bg-primary-light p-3 text-primary">
            <Bike className="h-7 w-7" />
          </div>

          <h1 className="text-3xl font-bold text-heading sm:text-4xl">
            Offer a Ride
          </h1>

          <p className="mt-2 text-muted">
            Same direction. Shared journey.
            Share your ride and reduce travel costs.
          </p>
        </div>

        {/* Successful publication */}
        {publishedRide ? (
          <Card className="mx-auto max-w-2xl">
            <div className="space-y-6">

              <div className="text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                  <CheckCircle className="h-9 w-9 text-green-600" />
                </div>

                <h2 className="text-2xl font-bold text-heading">
                  Ride published successfully!
                </h2>

                <p className="mt-2 text-muted">
                  Your ride is now available for passengers
                  to discover.
                </p>
              </div>

              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-start gap-3">
                  <CircleDot className="mt-1 h-5 w-5 shrink-0 text-primary" />

                  <div>
                    <p className="text-xs text-muted">
                      Pickup
                    </p>

                    <p className="break-words font-medium text-heading">
                      {publishedRide.origin.address}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="mt-1 h-5 w-5 shrink-0 text-red-500" />

                  <div>
                    <p className="text-xs text-muted">
                      Destination
                    </p>

                    <p className="break-words font-medium text-heading">
                      {publishedRide.destination.address}
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <p className="text-sm text-muted">
                    Departure
                  </p>

                  <p className="font-medium text-heading">
                    {new Date(
                      publishedRide.departureTime,
                    ).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted">
                      Ride price
                    </p>

                    <p className="text-xl font-bold text-primary">
                      {publishedRide.price === 0
                        ? 'Free'
                        : `₹${publishedRide.price}`}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-muted">
                      Status
                    </p>

                    <span className="mt-1 inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                      Published
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  className="flex-1"
                  onClick={handlePublishAnother}
                >
                  <Plus className="h-4 w-4" />
                  Publish another ride
                </Button>

                <Link
                  to="/dashboard"
                  className="inline-flex flex-1 items-center justify-center rounded-lg border border-primary px-5 py-2.5 text-sm font-medium text-primary hover:bg-primary-light"
                >
                  Go to dashboard
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">

            {/* Main form */}
            <Card className="min-w-0">
              <form
                noValidate
                onSubmit={(event) => {
                  void handleSubmit(onSubmit)(event);
                }}
                className="space-y-8"
              >

                {/* Vehicle selection */}
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <Bike className="h-5 w-5 text-primary" />

                    <h2 className="text-lg font-semibold text-heading">
                      1. Select your vehicle
                    </h2>
                  </div>

                  {isLoading ? (
                    <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-5">
                      <Spinner />

                      <span className="text-sm text-muted">
                        Loading your vehicles...
                      </span>
                    </div>
                  ) : loadError ? (
                    <div className="space-y-3">
                      <Alert variant="error">
                        {loadError}
                      </Alert>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setReloadKey(
                            (previous) => previous + 1,
                          )
                        }
                      >
                        <RefreshCw className="h-4 w-4" />
                        Try again
                      </Button>
                    </div>
                  ) : vehicles.length === 0 ? (
                    <div className="space-y-4">
                      <Alert
                        variant="warning"
                        title="No eligible vehicles"
                      >
                        Register an active motorcycle or
                        scooter before publishing a ride.
                      </Alert>

                      <Link
                        to="/vehicles"
                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-medium text-white hover:bg-primary-dark"
                      >
                        <Plus className="h-4 w-4" />
                        Register a vehicle
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label
                        htmlFor="ride-vehicle"
                        className="block text-sm font-medium text-heading"
                      >
                        Your registered vehicle
                      </label>

                      <select
                        id="ride-vehicle"
                        {...register('vehicle')}
                        disabled={isSubmitting}
                        aria-invalid={Boolean(errors.vehicle)}
                        aria-describedby={
                          errors.vehicle
                            ? 'ride-vehicle-error'
                            : undefined
                        }
                        className={fieldClassName}
                      >
                        <option value="">
                          Select a vehicle
                        </option>

                        {vehicles.map((vehicle) => (
                          <option
                            key={vehicle._id}
                            value={vehicle._id}
                          >
                            {vehicle.brand}{' '}
                            {vehicle.modelName}
                            {' — '}
                            {vehicle.registrationNumber}
                          </option>
                        ))}
                      </select>

                      {errors.vehicle && (
                        <p
                          id="ride-vehicle-error"
                          className="text-sm text-red-600"
                        >
                          {errors.vehicle.message}
                        </p>
                      )}

                      <Link
                        to="/vehicles"
                        className="inline-block text-sm font-medium text-primary hover:underline"
                      >
                        Manage your vehicles
                      </Link>
                    </div>
                  )}
                </div>

                {/* Journey details */}
                <div className="space-y-4 border-t border-slate-200 pt-6">
                  <div className="flex items-center gap-3">
                    <MapPin className="h-5 w-5 text-primary" />

                    <h2 className="text-lg font-semibold text-heading">
                      2. Journey details
                    </h2>
                  </div>

                  <Input
                    label="Pickup location"
                    placeholder="e.g. Kukatpally, Hyderabad"
                    maxLength={200}
                    disabled={isSubmitting}
                    error={errors.pickup?.message}
                    {...register('pickup', {
                      onChange: () => {
                        setOriginCoordinates(null);
                      },
                    })}
                  />

                  <Input
                    label="Destination"
                    placeholder="e.g. HITEC City, Hyderabad"
                    maxLength={200}
                    disabled={isSubmitting}
                    error={errors.destination?.message}
                    {...register('destination', {
                      onChange: () => {
                        setDestinationCoordinates(null);
                      },
                    })}
                  />

                  <p className="text-xs text-muted">
                    Enter recognizable public pickup and
                    destination locations.
                  </p>

                  <AddressSearch
                    label="Search pickup location"
                    token={token}
                    disabled={isSubmitting}
                    onSelect={(location) => {
                      setValue(
                        'pickup',
                        location.address.slice(0, 200),
                        {
                          shouldDirty: true,
                          shouldValidate: true,
                        },
                      );

                      setOriginCoordinates({
                        latitude: location.latitude,
                        longitude: location.longitude,
                      });
                    }}
                  />

                  <AddressSearch
                    label="Search destination"
                    token={token}
                    disabled={isSubmitting}
                    onSelect={(location) => {
                      setValue(
                        'destination',
                        location.address.slice(0, 200),
                        {
                          shouldDirty: true,
                          shouldValidate: true,
                        },
                      );

                      setDestinationCoordinates({
                        latitude: location.latitude,
                        longitude: location.longitude,
                      });
                    }}
                  />

                  <LocationPicker
                    origin={originCoordinates}
                    destination={destinationCoordinates}
                    onOriginChange={setOriginCoordinates}
                    onDestinationChange={setDestinationCoordinates}
                    disabled={isSubmitting}
                  />
                </div>

                {/* Departure details */}
                <div className="space-y-4 border-t border-slate-200 pt-6">
                  <div className="flex items-center gap-3">
                    <CalendarClock className="h-5 w-5 text-primary" />

                    <h2 className="text-lg font-semibold text-heading">
                      3. Departure schedule
                    </h2>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Departure date"
                      type="date"
                      min={getLocalDate()}
                      disabled={isSubmitting}
                      error={errors.departureDate?.message}
                      {...register('departureDate')}
                    />

                    <Input
                      label="Departure time"
                      type="time"
                      disabled={isSubmitting}
                      error={errors.departureTime?.message}
                      {...register('departureTime')}
                    />
                  </div>

                  <p className="text-xs text-muted">
                    Departure time uses your device's
                    local timezone.
                  </p>
                </div>

                {/* Pricing and passenger capacity */}
                <div className="space-y-4 border-t border-slate-200 pt-6">
                  <div className="flex items-center gap-3">
                    <IndianRupee className="h-5 w-5 text-primary" />

                    <h2 className="text-lg font-semibold text-heading">
                      4. Pricing and seats
                    </h2>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Price per passenger (₹)"
                      type="number"
                      min={0}
                      max={1000}
                      step={1}
                      disabled={isSubmitting}
                      error={errors.price?.message}
                      helperText="Enter 0 for a free ride."
                      {...register('price', {
                        valueAsNumber: true,
                      })}
                    />

                    <div className="space-y-1.5">
                      <p className="text-sm font-medium text-heading">
                        Available seats
                      </p>

                      <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                        <Users className="h-5 w-5 text-primary" />

                        <span className="text-sm font-medium text-heading">
                          1 passenger
                        </span>
                      </div>

                      <p className="text-sm text-muted">
                        Fixed bike-pooling capacity.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Additional information */}
                <div className="space-y-3 border-t border-slate-200 pt-6">
                  <h2 className="text-lg font-semibold text-heading">
                    5. Additional information
                  </h2>

                  <label
                    htmlFor="ride-description"
                    className="block text-sm font-medium text-heading"
                  >
                    Description (optional)
                  </label>

                  <textarea
                    id="ride-description"
                    rows={4}
                    maxLength={500}
                    disabled={isSubmitting}
                    placeholder="Mention pickup instructions or other useful journey details..."
                    aria-invalid={Boolean(errors.description)}
                    aria-describedby="ride-description-help"
                    className={`${fieldClassName} resize-y`}
                    {...register('description')}
                  />

                  <p
                    id="ride-description-help"
                    className={
                      errors.description
                        ? 'text-sm text-red-600'
                        : 'text-xs text-muted'
                    }
                  >
                    {errors.description?.message ??
                      'Maximum 500 characters. Avoid sharing private contact information.'}
                  </p>
                </div>

                {/* API error */}
                {actionError && (
                  <Alert
                    variant="error"
                    title="Unable to publish ride"
                  >
                    {actionError}
                  </Alert>
                )}

                {/* Submit */}
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  isLoading={isSubmitting}
                  disabled={
                    isLoading ||
                    Boolean(loadError) ||
                    vehicles.length === 0
                  }
                >
                  {isSubmitting
                    ? 'Publishing ride...'
                    : 'Publish ride'}

                  {!isSubmitting && (
                    <ArrowRight className="h-5 w-5" />
                  )}
                </Button>
              </form>
            </Card>

            {/* Information sidebar */}
            <aside className="space-y-5">
              <Card>
                <div className="mb-4 flex items-center gap-3">
                  <ShieldCheck className="h-6 w-6 text-primary" />

                  <h2 className="font-semibold text-heading">
                    Ride responsibly
                  </h2>
                </div>

                <ul className="space-y-4 text-sm text-muted">
                  {[
                    'Use your own registered active vehicle.',
                    'Choose safe and recognizable pickup locations.',
                    'Carry only one passenger.',
                    'Ensure the passenger has a suitable helmet.',
                    'Publish accurate departure details.',
                  ].map((tip) => (
                    <li
                      key={tip}
                      className="flex items-start gap-2"
                    >
                      <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="bg-primary-light">
                <div className="mb-3 flex items-center gap-2">
                  <Info className="h-5 w-5 text-primary" />

                  <h2 className="font-semibold text-heading">
                    How it works
                  </h2>
                </div>

                <p className="text-sm leading-relaxed text-muted">
                  Once published, your ride becomes
                  discoverable to passengers searching for
                  a journey in the same direction.
                </p>

                <p className="mt-3 text-sm leading-relaxed text-muted">
                  You can offer a free ride or set a
                  contribution towards travel expenses.
                </p>
              </Card>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
