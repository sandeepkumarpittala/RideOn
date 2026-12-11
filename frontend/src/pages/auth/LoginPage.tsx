
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Bike,
  ArrowRight,
  Wallet,
  Users,
  Route,
} from 'lucide-react';

import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PasswordInput from '../../components/ui/PasswordInput';
import Alert from '../../components/ui/Alert';

import { useAuth } from '../../hooks/useAuth';
import { getApiErrorMessage } from '../../utils/apiError';

import {
  loginSchema,
  type LoginInput,
} from '../../validators/auth.validator';

const benefits = [
  {
    icon: Wallet,
    title: 'Save on everyday travel',
  },
  {
    icon: Users,
    title: 'Connect with fellow commuters',
  },
  {
    icon: Route,
    title: 'Discover shared journeys',
  },
];

export default function LoginPage() {
  const [apiError, setApiError] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: {
      email: '',
      password: '',
    },
  });

  async function onSubmit(data: LoginInput) {
    setApiError('');

    try {
      await login({
        email: data.email,
        password: data.password,
      });

      navigate('/dashboard', { replace: true });
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  }

  return (
    <section className="bg-background px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2">

        {/* Left branding section */}
        <div className="hidden flex-col justify-center bg-primary-dark p-12 text-white lg:flex">

          <div className="mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15">
            <Bike className="h-10 w-10 text-green-200" />
          </div>

          <h1 className="text-4xl font-bold leading-tight">
            Welcome back, rider.
          </h1>

          <p className="mt-5 text-lg leading-relaxed text-green-100">
            Your next shared journey is waiting for you.
            Travel smarter with Ride On.
          </p>

          <ul className="mt-10 space-y-5">
            {benefits.map(({ icon: Icon, title }) => (
              <li
                key={title}
                className="flex items-center gap-3"
              >
                <Icon
                  className="h-5 w-5 shrink-0 text-green-300"
                  aria-hidden="true"
                />

                <span className="text-sm">
                  {title}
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

        {/* Right login form */}
        <div className="flex flex-col justify-center p-6 sm:p-10">

          <div className="mb-8">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-light lg:hidden">
              <Bike className="h-7 w-7 text-primary" />
            </div>

            <h2 className="text-3xl font-bold text-heading">
              Welcome back
            </h2>

            <p className="mt-2 text-sm text-muted">
              Log in to your Ride On account.
            </p>
          </div>

          {/* Backend error message */}
          {apiError && (
            <div className="mb-6" role="alert">
              <Alert variant="error">
                {apiError}
              </Alert>
            </div>
          )}

          <form
            noValidate
            onChange={() => setApiError('')}
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
          >
            <Input
              label="Email address"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              error={errors.email?.message}
              disabled={isSubmitting}
              {...register('email')}
            />

            <PasswordInput
              label="Password"
              placeholder="Enter your password"
              autoComplete="current-password"
              error={errors.password?.message}
              disabled={isSubmitting}
              {...register('password')}
            />

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                'Logging in...'
              ) : (
                <>
                  Log in
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            Don't have an account?{' '}
            <Link
              to="/register"
              className="font-semibold text-primary hover:underline"
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
