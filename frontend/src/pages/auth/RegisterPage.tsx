
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  Bike,
  CheckCircle,
  ArrowRight,
} from 'lucide-react';

import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PasswordInput from '../../components/ui/PasswordInput';
import Alert from '../../components/ui/Alert';

import { useAuth } from '../../hooks/useAuth';
import { getApiErrorMessage } from '../../utils/apiError';

import {
  registerSchema,
  type RegisterInput,
} from '../../validators/auth.validator';

const benefits = [
  'Share commuting expenses',
  'Connect with fellow commuters',
  'Discover shared rides along your route',
  'Offer your available seat',
];

export default function RegisterPage() {
  const navigate = useNavigate();

  const { register: registerAccount } = useAuth();

  const [apiError, setApiError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
  });

  // Submit registration details to the backend.
  const onSubmit = async (data: RegisterInput) => {
    setApiError('');

    try {
      await registerAccount({
        name: data.name,
        email: data.email,
        password: data.password,
        ...(data.phone ? { phone: data.phone } : {}),
      });

      navigate('/dashboard', { replace: true });
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  };

  return (
    <section className="bg-background px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2">

        {/* Left branding section */}
        <div className="hidden flex-col justify-center bg-primary-dark p-12 text-white lg:flex">

          <div className="mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15">
            <Bike className="h-10 w-10 text-green-200" />
          </div>

          <h1 className="text-4xl font-bold leading-tight">
            Your journey starts here.
          </h1>

          <p className="mt-5 text-lg leading-relaxed text-green-100">
            Join Ride On and make everyday commuting
            more affordable, convenient and sustainable.
          </p>

          <ul className="mt-10 space-y-5">
            {benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-center gap-3"
              >
                <CheckCircle
                  className="h-5 w-5 shrink-0 text-green-300"
                  aria-hidden="true"
                />

                <span className="text-sm">
                  {benefit}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-12 border-t border-white/20 pt-6">
            <p className="font-semibold text-green-200">
              Same direction. Shared journey.
            </p>
          </div>
        </div>

        {/* Right registration form */}
        <div className="p-6 sm:p-10">

          <div className="mb-8">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-light lg:hidden">
              <Bike className="h-7 w-7 text-primary" />
            </div>

            <h2 className="text-3xl font-bold text-heading">
              Create your account
            </h2>

            <p className="mt-2 text-sm text-muted">
              Start your shared journey today.
            </p>
          </div>

          {/* Backend API error message */}
          {apiError && (
            <div className="mb-6" role="alert">
              <Alert variant="error">
                {apiError}
              </Alert>
            </div>
          )}

          {/* Registration form */}
          <form
            noValidate
            onChange={() => {
              if (apiError) {
                setApiError('');
              }
            }}
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
          >
            <Input
              label="Full name"
              placeholder="Enter your full name"
              autoComplete="name"
              error={errors.name?.message}
              disabled={isSubmitting}
              {...register('name')}
            />

            <Input
              label="Email address"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              error={errors.email?.message}
              disabled={isSubmitting}
              {...register('email')}
            />

            <Input
              label="Phone number (optional)"
              type="tel"
              placeholder="Enter mobile number"
              autoComplete="tel"
              inputMode="numeric"
              maxLength={10}
              error={errors.phone?.message}
              disabled={isSubmitting}
              {...register('phone')}
            />

            <div>
              <PasswordInput
                label="Password"
                placeholder="Create a password"
                autoComplete="new-password"
                error={errors.password?.message}
                disabled={isSubmitting}
                {...register('password')}
              />

              <p className="mt-2 text-xs leading-relaxed text-muted">
                Use at least 8 characters, including
                uppercase, lowercase, a number and
                a special character.
              </p>
            </div>

            <PasswordInput
              label="Confirm password"
              placeholder="Confirm your password"
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              disabled={isSubmitting}
              {...register('confirmPassword')}
            />

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                'Creating account...'
              ) : (
                <>
                  Create account
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-primary hover:underline"
            >
              Log in
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
