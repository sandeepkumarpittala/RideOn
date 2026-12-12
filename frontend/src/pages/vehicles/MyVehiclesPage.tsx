import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  ArrowLeft,
  Bike,
  Plus,
  Pencil,
  Trash2,
  ShieldCheck,
  Users,
  Save,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import { useAuth } from '../../hooks/useAuth';

import {
  getVehicles,
  createVehicle,
  updateVehicle,
  deleteVehicle,
} from '../../services/vehicle.service';

import {
  vehicleSchema,
  type VehicleFormInput,
  type VehicleFormData,
} from '../../validators/vehicle.validator';

import type {
  Vehicle,
} from '../../types/vehicle.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

const defaultValues: VehicleFormInput = {
  vehicleType: 'motorcycle',
  brand: '',
  modelName: '',
  registrationNumber: '',
  color: '',
  passengerCapacity: 1,
};

export default function MyVehiclesPage() {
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

  return (
    <VehicleManager key={token} token={token} />
  );
}

function VehicleManager({
  token,
}: {
  token: string;
}) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  const [isLoading, setIsLoading] = useState(true);

  const [loadError, setLoadError] = useState('');

  const [actionError, setActionError] = useState('');

  const [successMessage, setSuccessMessage] =
    useState('');

  const [showForm, setShowForm] = useState(false);

  const [editingVehicle, setEditingVehicle] =
    useState<Vehicle | null>(null);

  const [deletingVehicle, setDeletingVehicle] =
    useState<Vehicle | null>(null);

  const [isDeleting, setIsDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  const {
    register,
    handleSubmit,
    reset,
    formState: {
      errors,
      isSubmitting,
    },
  } = useForm<
    VehicleFormInput,
    unknown,
    VehicleFormData
  >({
    resolver: zodResolver(vehicleSchema),
    defaultValues,
  });

  const isBusy = isSubmitting || isDeleting;

  // Load vehicles from the backend
  useEffect(() => {
    let cancelled = false;

    async function loadVehicles() {
      try {
        const response = await getVehicles(token);

        if (!cancelled) {
          setVehicles(response.data.vehicles);
          setLoadError('');
        }
      } catch (error) {
        if (!cancelled) {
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
  }, [token, reloadKey]);

  function clearMessages() {
    setActionError('');
    setSuccessMessage('');
  }

  function handleRefresh() {
    setIsLoading(true);
    setLoadError('');
    setReloadKey((previous) => previous + 1);
  }

  // Open add vehicle form
  function handleAddVehicle() {
    clearMessages();
    setEditingVehicle(null);
    setDeletingVehicle(null);
    reset(defaultValues);
    setShowForm(true);
  }

  // Open edit vehicle form
  function handleEditVehicle(vehicle: Vehicle) {
    clearMessages();

    setDeletingVehicle(null);
    setEditingVehicle(vehicle);

    reset({
      vehicleType: vehicle.vehicleType,
      brand: vehicle.brand,
      modelName: vehicle.modelName,
      registrationNumber: vehicle.registrationNumber,
      color: vehicle.color,
      passengerCapacity: 1,
    });

    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  // Close vehicle form
  function handleCancelForm() {
    setShowForm(false);
    setEditingVehicle(null);
    setActionError('');
    reset(defaultValues);
  }

  // Create or update vehicle
  async function onSubmit(data: VehicleFormData) {
    clearMessages();

    try {
      if (editingVehicle) {
        const response = await updateVehicle(
          editingVehicle._id,
          data,
          token,
        );

        const updatedVehicle = response.data.vehicle;

        setVehicles((previous) =>
          previous.map((vehicle) =>
            vehicle._id === updatedVehicle._id
              ? updatedVehicle
              : vehicle,
          ),
        );

        setSuccessMessage(
          'Vehicle updated successfully.',
        );
      } else {
        const response = await createVehicle(
          data,
          token,
        );

        setVehicles((previous) => [
          response.data.vehicle,
          ...previous,
        ]);

        setSuccessMessage(
          'Vehicle registered successfully.',
        );
      }

      setShowForm(false);
      setEditingVehicle(null);
      reset(defaultValues);
    } catch (error) {
      setActionError(getApiErrorMessage(error));
    }
  }

  // Open removal confirmation
  function handleRemoveVehicle(vehicle: Vehicle) {
    clearMessages();
    setShowForm(false);
    setEditingVehicle(null);
    setDeletingVehicle(vehicle);
  }

  // Confirm vehicle removal
  async function handleConfirmDelete() {
    if (!deletingVehicle || isDeleting) {
      return;
    }

    clearMessages();
    setIsDeleting(true);

    try {
      await deleteVehicle(
        deletingVehicle._id,
        token,
      );

      setVehicles((previous) =>
        previous.filter(
          (vehicle) =>
            vehicle._id !== deletingVehicle._id,
        ),
      );

      setDeletingVehicle(null);

      setSuccessMessage(
        'Vehicle removed successfully.',
      );
    } catch (error) {
      setActionError(getApiErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  }

  const activeVehicleCount = vehicles.filter(
    (vehicle) => vehicle.isActive,
  ).length;

  return (
    <section className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">

        {/* Back to dashboard */}
        <Link
          to="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>

        {/* Page header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-heading sm:text-4xl">
              My Vehicles
            </h1>

            <p className="mt-2 text-muted">
              Register and manage your vehicles for
              shared journeys.
            </p>
          </div>

          <Button
            onClick={handleAddVehicle}
            disabled={
              isBusy ||
              isLoading ||
              Boolean(loadError) ||
              showForm ||
              Boolean(deletingVehicle)
            }
          >
            <Plus className="h-5 w-5" />
            Add new vehicle
          </Button>
        </div>

        {/* Success message */}
        {successMessage && (
          <Alert
            variant="success"
            className="mb-6"
          >
            {successMessage}
          </Alert>
        )}

        {/* General action error */}
        {actionError &&
          !showForm &&
          !deletingVehicle && (
            <Alert
              variant="error"
              className="mb-6"
            >
              {actionError}
            </Alert>
          )}

        {/* Statistics */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2">

          <Card>
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-primary-light p-4 text-primary">
                <Bike className="h-7 w-7" />
              </div>

              <div>
                <p className="text-sm text-muted">
                  My vehicles
                </p>

                <p className="text-3xl font-bold text-heading">
                  {isLoading || loadError
                    ? '—'
                    : vehicles.length}
                </p>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-green-50 p-4 text-green-700">
                <ShieldCheck className="h-7 w-7" />
              </div>

              <div>
                <p className="text-sm text-muted">
                  Active vehicles
                </p>

                <p className="text-3xl font-bold text-primary">
                  {isLoading || loadError
                    ? '—'
                    : activeVehicleCount}
                </p>
              </div>
            </div>
          </Card>

        </div>

        {/* Add and edit vehicle form */}
        {showForm && (
          <Card className="mb-8">

            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-xl bg-primary-light p-3 text-primary">
                <Bike className="h-6 w-6" />
              </div>

              <div>
                <h2 className="text-xl font-semibold text-heading">
                  {editingVehicle
                    ? 'Edit vehicle'
                    : 'Register a new vehicle'}
                </h2>

                <p className="mt-1 text-sm text-muted">
                  Enter your vehicle information.
                </p>
              </div>
            </div>

            {actionError && (
              <Alert
                variant="error"
                className="mb-6"
              >
                {actionError}
              </Alert>
            )}

            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
            >
              <fieldset
                disabled={isSubmitting}
                className="space-y-5"
              >

                {/* Vehicle type */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="vehicleType"
                    className="block text-sm font-medium text-heading"
                  >
                    Vehicle type
                  </label>

                  <select
                    id="vehicleType"
                    {...register('vehicleType')}
                    aria-invalid={Boolean(
                      errors.vehicleType,
                    )}
                    className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-heading outline-none focus:border-primary focus:ring-2 focus:ring-green-100"
                  >
                    <option value="motorcycle">
                      Motorcycle
                    </option>

                    <option value="scooter">
                      Scooter
                    </option>
                  </select>

                  {errors.vehicleType && (
                    <p className="text-sm text-red-600">
                      {errors.vehicleType.message}
                    </p>
                  )}
                </div>

                {/* Brand and model */}
                <div className="grid gap-5 sm:grid-cols-2">
                  <Input
                    label="Brand"
                    placeholder="e.g. Honda"
                    error={errors.brand?.message}
                    {...register('brand')}
                  />

                  <Input
                    label="Model name"
                    placeholder="e.g. Shine"
                    error={errors.modelName?.message}
                    {...register('modelName')}
                  />
                </div>

                {/* Registration number */}
                <Input
                  label="Registration number"
                  placeholder="e.g. TS00AB0001"
                  helperText="Spaces and hyphens will be removed automatically."
                  error={
                    errors.registrationNumber?.message
                  }
                  className="uppercase"
                  {...register('registrationNumber')}
                />

                {/* Color */}
                <Input
                  label="Vehicle color"
                  placeholder="e.g. Black"
                  error={errors.color?.message}
                  {...register('color')}
                />

                {/* Passenger capacity */}
                <div className="space-y-2">
                  <p className="text-sm font-medium text-heading">
                    Passenger capacity
                  </p>

                  <input
                    type="hidden"
                    {...register('passengerCapacity', {
                      valueAsNumber: true,
                    })}
                  />

                  <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-100 px-4 py-3">
                    <Users className="h-5 w-5 text-muted" />

                    <span className="text-sm font-medium text-heading">
                      1 passenger
                    </span>
                  </div>

                  <p className="text-sm text-muted">
                    Ride On supports one passenger per
                    shared ride.
                  </p>
                </div>

                {/* Form actions */}
                <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">

                  <Button
                    type="submit"
                    isLoading={isSubmitting}
                  >
                    <Save className="h-4 w-4" />

                    {editingVehicle
                      ? 'Save changes'
                      : 'Register vehicle'}
                  </Button>

                  <Button
                    variant="secondary"
                    onClick={handleCancelForm}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>

                </div>
              </fieldset>
            </form>
          </Card>
        )}

        {/* Remove confirmation */}
        {deletingVehicle && (
          <Card className="mb-8 border-red-200">

            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-red-50 p-3 text-red-600">
                <AlertTriangle className="h-6 w-6" />
              </div>

              <div>
                <h2 className="text-xl font-semibold text-heading">
                  Remove vehicle?
                </h2>

                <p className="mt-2 text-sm text-muted">
                  Are you sure you want to remove{' '}
                  <strong>
                    {deletingVehicle.brand}{' '}
                    {deletingVehicle.modelName}
                  </strong>{' '}
                  ({deletingVehicle.registrationNumber})?
                </p>

                <p className="mt-2 text-sm text-muted">
                  This vehicle will no longer appear
                  in your active vehicle list.
                </p>
              </div>
            </div>

            {actionError && (
              <Alert
                variant="error"
                className="mt-5"
              >
                {actionError}
              </Alert>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="danger"
                isLoading={isDeleting}
                onClick={handleConfirmDelete}
              >
                <Trash2 className="h-4 w-4" />
                Remove vehicle
              </Button>

              <Button
                variant="secondary"
                disabled={isDeleting}
                onClick={() => {
                  setDeletingVehicle(null);
                  setActionError('');
                }}
              >
                Cancel
              </Button>
            </div>

          </Card>
        )}

        {/* Vehicle list header */}
        <div className="mb-5 flex items-center justify-between gap-3">

          <h2 className="text-xl font-semibold text-heading">
            Your vehicles
          </h2>

          <Button
            variant="secondary"
            size="sm"
            disabled={
              isLoading ||
              isBusy ||
              showForm ||
              Boolean(deletingVehicle)
            }
            onClick={handleRefresh}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>

        </div>

        {/* Loading state */}
        {isLoading ? (
          <Card className="py-16 text-center">
            <Spinner
              size="lg"
              label="Loading vehicles"
            />

            <p className="mt-4 text-sm text-muted">
              Loading your vehicles...
            </p>
          </Card>
        ) : loadError ? (

          /* Error state */
          <Card>
            <Alert variant="error">
              {loadError}
            </Alert>

            <Button
              className="mt-4"
              variant="outline"
              onClick={handleRefresh}
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>
          </Card>

        ) : vehicles.length === 0 ? (

          /* Empty state */
          <Card className="py-14 text-center">

            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-primary-light text-primary">
              <Bike className="h-10 w-10" />
            </div>

            <h3 className="text-xl font-semibold text-heading">
              No vehicles registered
            </h3>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
              Register your first vehicle to start
              offering rides and sharing your journey
              with other passengers.
            </p>

            <Button
              className="mt-6"
              onClick={handleAddVehicle}
              disabled={
                showForm ||
                isBusy ||
                Boolean(deletingVehicle)
              }
            >
              <Plus className="h-5 w-5" />
              Register your first vehicle
            </Button>

          </Card>

        ) : (

          /* Vehicle cards */
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">

            {vehicles.map((vehicle) => (
              <Card
                key={vehicle._id}
                className="flex flex-col"
              >

                {/* Vehicle card header */}
                <div className="flex items-center gap-4">

                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                    <Bike className="h-8 w-8" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-bold text-heading">
                      {vehicle.brand}{' '}
                      {vehicle.modelName}
                    </h3>

                    <p className="mt-1 text-sm capitalize text-muted">
                      {vehicle.vehicleType}
                    </p>

                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-green-600" />
                      Active
                    </span>
                  </div>

                </div>

                {/* Registration plate */}
                <div className="my-5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-center">

                  <p className="text-xs text-muted">
                    Registration number
                  </p>

                  <p className="mt-1 break-all text-lg font-bold tracking-wider text-heading">
                    {vehicle.registrationNumber}
                  </p>

                </div>

                {/* Vehicle details */}
                <div className="grid grid-cols-2 gap-4">

                  <div>
                    <p className="text-xs text-muted">
                      Color
                    </p>

                    <p className="mt-1 break-words text-sm font-medium text-heading">
                      {vehicle.color}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted">
                      Passenger capacity
                    </p>

                    <p className="mt-1 text-sm font-medium text-heading">
                      {vehicle.passengerCapacity}{' '}
                      passenger
                    </p>
                  </div>

                  <div className="col-span-2">
                    <p className="text-xs text-muted">
                      Registered on
                    </p>

                    <p className="mt-1 text-sm font-medium text-heading">
                      {new Date(
                        vehicle.createdAt,
                      ).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </p>
                  </div>

                </div>

                {/* Vehicle actions */}
                <div className="mt-auto pt-5">
                  <div className="flex gap-2 border-t border-slate-200 pt-4">

                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      disabled={
                        isBusy ||
                        showForm ||
                        Boolean(deletingVehicle)
                      }
                      onClick={() =>
                        handleEditVehicle(vehicle)
                      }
                    >
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1 text-red-600 hover:bg-red-50"
                      disabled={
                        isBusy ||
                        showForm ||
                        Boolean(deletingVehicle)
                      }
                      onClick={() =>
                        handleRemoveVehicle(vehicle)
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </Button>

                  </div>
                </div>

              </Card>
            ))}

          </div>
        )}

        {/* Information section */}
        <div className="mt-8 rounded-xl border border-green-100 bg-green-50 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />

            <div>
              <h3 className="text-sm font-semibold text-green-900">
                Ride responsibly
              </h3>

              <p className="mt-1 text-sm leading-relaxed text-green-800">
                Always provide accurate vehicle
                information, carry valid documents
                and ensure both the rider and passenger
                wear helmets.
              </p>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}