import AddressSearch from '../../components/maps/AddressSearch';
import LocationPicker from '../../components/maps/LocationPicker';

import type {
  Coordinates,
} from '../../types/location.types';

import {
  getRideCoordinates,
  coordinatesEqual,
  buildLocationPayload,
} from '../../utils/geo.utils';


import { useEffect, useRef, useState } from 'react';
import {
  Link,
  useParams,
  useNavigate,
} from 'react-router-dom';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  ArrowLeft,
  Save,
  Bike,
  RefreshCw,
  Info,
} from 'lucide-react';

import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import { useAuth } from '../../hooks/useAuth';

import {
  getMyRides,
  updateRide,
} from '../../services/ride.service';

import {
  getVehicles,
} from '../../services/vehicle.service';

import {
  offerRideSchema,
  getLocalDate,
  toDepartureISOString,
  type OfferRideFormData,
} from '../../validators/ride.validator';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

import type {
  MyRide,
  UpdateRideRequest,
} from '../../types/ride.types';

import type {
  Vehicle,
} from '../../types/vehicle.types';

function canEditRide(ride: MyRide): boolean {
  return (
    ride.status === 'published' &&
    ride.availableSeats === 1 &&
    new Date(ride.departureTime).getTime() > Date.now()
  );
}

function getDepartureFields(value: string) {
  const date = new Date(value);

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1,
  ).padStart(2, '0');

  const day = String(
    date.getDate(),
  ).padStart(2, '0');

  const hours = String(
    date.getHours(),
  ).padStart(2, '0');

  const minutes = String(
    date.getMinutes(),
  ).padStart(2, '0');

  return {
    departureDate: `${year}-${month}-${day}`,
    departureTime: `${hours}:${minutes}`,
  };
}

function getDefaultValues(
  ride: MyRide,
): OfferRideFormData {
  return {
    vehicle: ride.vehicle?._id ?? '',
    pickup: ride.origin.address,
    destination: ride.destination.address,
    ...getDepartureFields(ride.departureTime),
    price: ride.price,
    description: ride.description ?? '',
  };
}

export default function EditRidePage() {
  const { token } = useAuth();

  const { rideId } = useParams<{
    rideId: string;
  }>();

  if (!token || !rideId ||
      !/^[a-fA-F0-9]{24}$/.test(rideId)) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12">

        <Alert
          variant="error"
          title="Unable to edit ride"
        >
          The ride link is invalid or authentication
          is required.
        </Alert>

        <Link
          to="/rides/my"
          className="mt-6 inline-flex items-center gap-2 font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to my rides
        </Link>

      </section>
    );
  }

  return (
    <EditRideContent
      key={`${token}:${rideId}`}
      token={token}
      rideId={rideId}
    />
  );
}

interface EditRideContentProps {
  token: string;
  rideId: string;
}

function EditRideContent({
  token,
  rideId,
}: EditRideContentProps) {
  const [ride, setRide] =
    useState<MyRide | null>(null);

  const [vehicles, setVehicles] =
    useState<Vehicle[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState('');

  const [reloadKey, setReloadKey] =
    useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setIsLoading(true);
      setLoadError('');

      try {
        const [ridesResponse, vehiclesResponse] =
          await Promise.all([
            getMyRides(token),
            getVehicles(token),
          ]);

        if (cancelled) {
          return;
        }

        const selectedRide =
          ridesResponse.data.rides.find(
            (item) => item._id === rideId,
          );

        if (!selectedRide) {
          setRide(null);
          setLoadError(
            'Ride not found in your ride history.',
          );
          return;
        }

        setRide(selectedRide);

        setVehicles(
          vehiclesResponse.data.vehicles.filter(
            (vehicle) =>
              vehicle.isActive &&
              vehicle.passengerCapacity === 1,
          ),
        );

      } catch (error) {
        if (!cancelled) {
          setRide(null);
          setLoadError(getApiErrorMessage(error));
        }

      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };

  }, [token, rideId, reloadKey]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">

      <Link
        to="/rides/my"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to my rides
      </Link>

      <h1 className="text-3xl font-bold text-heading sm:text-4xl">
        Edit ride
      </h1>

      <p className="mt-2 text-muted">
        Update your published journey information.
      </p>

      {isLoading ? (
        <Card className="mt-8 flex flex-col items-center gap-4 py-16">

          <Spinner
            size="lg"
            label="Loading ride information"
          />

          <p className="text-sm text-muted">
            Loading ride information...
          </p>

        </Card>
      ) : loadError || !ride ? (
        <Card className="mt-8 space-y-5">

          <Alert
            variant="error"
            title="Unable to load ride"
          >
            {loadError || 'Ride not found.'}
          </Alert>

          <Button
            variant="outline"
            onClick={() =>
              setReloadKey((previous) => previous + 1)
            }
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>

        </Card>
      ) : !canEditRide(ride) ? (
        <Alert
          variant="warning"
          title="Ride cannot be edited"
          className="mt-8"
        >
          Only upcoming, published and unbooked
          rides can be edited.
        </Alert>
      ) : (
        <EditRideForm
          key={`${ride._id}:${ride.updatedAt}`}
          ride={ride}
          vehicles={vehicles}
          token={token}
        />
      )}

    </section>
  );
}

interface EditRideFormProps {
  ride: MyRide;
  vehicles: Vehicle[];
  token: string;
}

function EditRideForm({
  ride,
  vehicles,
  token,
}: EditRideFormProps) {
  const navigate = useNavigate();

  const submittingRef = useRef(false);

  const [actionError, setActionError] =
    useState('');

  const defaultValues = getDefaultValues(ride);

  const initialOrigin =
    getRideCoordinates(ride.origin);

  const initialDestination =
    getRideCoordinates(ride.destination);

  const [originCoordinates, setOriginCoordinates] =
    useState<Coordinates | null>(initialOrigin);

  const [destinationCoordinates, setDestinationCoordinates] =
    useState<Coordinates | null>(initialDestination);

  const coordinatesChanged =
    !coordinatesEqual(
      originCoordinates,
      initialOrigin,
    ) ||
    !coordinatesEqual(
      destinationCoordinates,
      initialDestination,
    );

  const {
    register,
    handleSubmit,
    setValue,
    formState: {
      errors,
      isSubmitting,
      isDirty,
    },
  } = useForm<OfferRideFormData>({
    resolver: zodResolver(offerRideSchema),

    defaultValues: {
      ...defaultValues,
      vehicle: vehicles.some(
        (vehicle) =>
          vehicle._id === defaultValues.vehicle,
      )
        ? defaultValues.vehicle
        : '',
    },

    mode: 'onBlur',
  });

  async function onSubmit(
    data: OfferRideFormData,
  ) {
    if (submittingRef.current) {
      return;
    }

    setActionError('');

    if (!canEditRide(ride)) {
      setActionError(
        'This ride is no longer eligible for editing.',
      );
      return;
    }

    const selectedVehicle = vehicles.find(
      (vehicle) => vehicle._id === data.vehicle,
    );

    if (!selectedVehicle) {
      setActionError(
        'Please select an active registered vehicle.',
      );
      return;
    }

    // Send only changed fields.
    const payload: UpdateRideRequest = {};

    if (data.vehicle !== defaultValues.vehicle) {
      payload.vehicle = data.vehicle;
    }

    if (
      data.pickup !== defaultValues.pickup ||
      !coordinatesEqual(
        originCoordinates,
        initialOrigin,
      )
    ) {
      payload.origin = buildLocationPayload(
        data.pickup,
        originCoordinates,
      );
    }

    if (
      data.destination !== defaultValues.destination ||
      !coordinatesEqual(
        destinationCoordinates,
        initialDestination,
      )
    ) {
      payload.destination = buildLocationPayload(
        data.destination,
        destinationCoordinates,
      );
    }

    if (
      data.departureDate !== defaultValues.departureDate ||
      data.departureTime !== defaultValues.departureTime
    ) {
      payload.departureTime = toDepartureISOString(
        data.departureDate,
        data.departureTime,
      );
    }

    if (data.price !== defaultValues.price) {
      payload.price = data.price;
    }

    if (
      data.description !== defaultValues.description
    ) {
      payload.description = data.description;
    }

    if (Object.keys(payload).length === 0) {
      setActionError(
        'Change at least one field before saving.',
      );
      return;
    }

    submittingRef.current = true;

    try {
      await updateRide(
        ride._id,
        payload,
        token,
      );

      navigate('/rides/my', {
        replace: true,
      });

    } catch (error) {
      setActionError(
        getApiErrorMessage(error),
      );

    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">

      <Card>

        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(onSubmit)(event);
          }}
          className="space-y-6"
        >

          <h2 className="text-xl font-bold text-heading">
            Journey information
          </h2>

          {vehicles.length === 0 && (
            <Alert
              variant="warning"
              title="No active vehicles"
            >
              Register an active vehicle before
              updating this ride.

              <Link
                to="/vehicles"
                className="mt-2 block font-semibold underline"
              >
                Manage vehicles
              </Link>
            </Alert>
          )}

          <fieldset
            disabled={isSubmitting}
            className="space-y-6"
          >

            {/* Vehicle */}
            <div className="space-y-2">

              <label
                htmlFor="edit-vehicle"
                className="block text-sm font-medium text-heading"
              >
                Select vehicle
              </label>

              <select
                id="edit-vehicle"
                aria-invalid={Boolean(errors.vehicle)}
                aria-describedby={
                  errors.vehicle
                    ? 'edit-vehicle-error'
                    : undefined
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-heading outline-none focus:border-primary focus:ring-2 focus:ring-green-100"
                {...register('vehicle')}
              >

                <option value="">
                  Select your vehicle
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
                  id="edit-vehicle-error"
                  className="text-sm text-red-600"
                >
                  {errors.vehicle.message}
                </p>
              )}

            </div>

            {/* Locations */}
            <Input
              label="Pickup location"
              placeholder="Enter pickup location"
              maxLength={200}
              error={errors.pickup?.message}
              {...register('pickup', {
                onChange: () => {
                  setOriginCoordinates(null);
                },
              })}
            />

            <Input
              label="Destination"
              placeholder="Enter destination"
              maxLength={200}
              error={errors.destination?.message}
              {...register('destination', {
                onChange: () => {
                  setDestinationCoordinates(null);
                },
              })}
            />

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
              savedRoute={
                !coordinatesChanged &&
                ride.routeGeometry &&
                typeof ride.routeDistanceMeters === 'number' &&
                ride.routeDistanceMeters > 0 &&
                typeof ride.routeDurationSeconds === 'number' &&
                ride.routeDurationSeconds > 0
                  ? {
                      geometry: ride.routeGeometry,
                      distanceMeters: ride.routeDistanceMeters,
                      durationSeconds: ride.routeDurationSeconds,
                    }
                  : null
              }
              origin={originCoordinates}
              destination={destinationCoordinates}
              onOriginChange={setOriginCoordinates}
              onDestinationChange={setDestinationCoordinates}
              disabled={isSubmitting}
            />

            {/* Departure */}
            <div className="grid gap-5 sm:grid-cols-2">

              <Input
                label="Departure date"
                type="date"
                min={getLocalDate()}
                error={errors.departureDate?.message}
                {...register('departureDate')}
              />

              <Input
                label="Departure time"
                type="time"
                error={errors.departureTime?.message}
                {...register('departureTime')}
              />

            </div>

            {/* Price */}
            <Input
              label="Price per passenger (₹)"
              type="number"
              min={0}
              max={1000}
              step={1}
              helperText="Enter 0 to offer a free ride."
              error={errors.price?.message}
              {...register('price', {
                valueAsNumber: true,
              })}
            />

            {/* Passenger capacity */}
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-4">

              <Bike className="h-5 w-5 text-primary" />

              <div>
                <p className="text-sm font-semibold text-heading">
                  Passenger capacity
                </p>

                <p className="text-sm text-muted">
                  1 passenger
                </p>
              </div>

            </div>

            {/* Description */}
            <div className="space-y-2">

              <label
                htmlFor="edit-description"
                className="block text-sm font-medium text-heading"
              >
                Additional information (optional)
              </label>

              <textarea
                id="edit-description"
                rows={4}
                maxLength={500}
                placeholder="Enter pickup instructions or other information"
                aria-invalid={Boolean(errors.description)}
                aria-describedby={
                  errors.description
                    ? 'edit-description-error'
                    : undefined
                }
                className="w-full resize-y rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-green-100"
                {...register('description')}
              />

              {errors.description && (
                <p
                  id="edit-description-error"
                  className="text-sm text-red-600"
                >
                  {errors.description.message}
                </p>
              )}

            </div>

          </fieldset>

          {actionError && (
            <Alert
              variant="error"
              title="Unable to update ride"
            >
              {actionError}
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-6">

            <Button
              type="submit"
              size="lg"
              isLoading={isSubmitting}
              disabled={
                (!isDirty && !coordinatesChanged) ||
                vehicles.length === 0
              }
            >
              <Save className="h-5 w-5" />
              Save changes
            </Button>

            {isSubmitting ? (
              <span className="px-4 py-2 text-sm text-muted">
                Saving ride...
              </span>
            ) : (
              <Link
                to="/rides/my"
                className="inline-flex items-center rounded-lg border border-slate-300 px-5 py-3 text-sm font-medium text-heading hover:bg-slate-50"
              >
                Discard changes
              </Link>
            )}

          </div>

        </form>

      </Card>

      {/* Editing guidelines */}
      <aside>

        <Card className="space-y-4">

          <h2 className="flex items-center gap-2 font-bold text-heading">

            <Info className="h-5 w-5 text-primary" />

            Editing guidelines

          </h2>

          <ul className="list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted">

            <li>
              Only published and unbooked rides
              can be edited.
            </li>

            <li>
              Departure time must be in the future.
            </li>

            <li>
              Pickup and destination must be different.
            </li>

            <li>
              Select an active vehicle registered
              to your account.
            </li>

            <li>
              Your changes will appear in available
              ride search results after saving.
            </li>

          </ul>

        </Card>

      </aside>

    </div>
  );
}
