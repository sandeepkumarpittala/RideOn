import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
  UserRound,
  ShieldCheck,
  CalendarDays,
  ArrowLeft,
  Mail,
  Phone,
  Save,
  LockKeyhole,
} from 'lucide-react';

import Input from '../../components/ui/Input';
import PasswordInput from '../../components/ui/PasswordInput';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Card from '../../components/ui/Card';

import { useAuth } from '../../hooks/useAuth';

import {
  changeUserPassword,
} from '../../services/user.service';

import {
  updateProfileSchema,
  changePasswordSchema,
} from '../../validators/user.validator';

import type {
  UpdateProfileFormData,
  ChangePasswordFormData,
} from '../../validators/user.validator';

import type {
  UpdateProfileRequest,
} from '../../types/user.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

export default function ProfilePage() {
  const {
    user,
    token,
    updateProfile,
  } = useAuth();

  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  // Personal information form
  const profileForm = useForm<UpdateProfileFormData>({
    resolver: zodResolver(updateProfileSchema),

    defaultValues: {
      name: user?.name ?? '',
      phone: user?.phone ?? '',
    },
  });

  // Change password form
  const passwordForm = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),

    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const isProfileSubmitting =
    profileForm.formState.isSubmitting;

  const isPasswordSubmitting =
    passwordForm.formState.isSubmitting;

  // Handle profile updates
  async function handleProfileUpdate(
    values: UpdateProfileFormData,
  ) {
    setProfileError('');
    setProfileSuccess('');

    if (!user) {
      setProfileError('Authentication required');
      return;
    }

    const payload: UpdateProfileRequest = {};

    // Send only changed fields
    if (values.name !== user.name) {
      payload.name = values.name;
    }

    const existingPhone = user.phone ?? '';

    if (values.phone !== existingPhone) {
      if (!values.phone && existingPhone) {
        profileForm.setError('phone', {
          type: 'manual',
          message: 'An existing phone number cannot be removed.',
        });

        return;
      }

      if (values.phone) {
        payload.phone = values.phone;
      }
    }

    // Prevent unnecessary API requests
    if (Object.keys(payload).length === 0) {
      setProfileError('No changes to save.');
      return;
    }

    try {
      const updatedUser = await updateProfile(payload);

      profileForm.reset({
        name: updatedUser.name,
        phone: updatedUser.phone ?? '',
      });

      setProfileSuccess(
        'Your profile has been updated successfully.',
      );
    } catch (error) {
      setProfileError(getApiErrorMessage(error));
    }
  }

  // Reset personal information form
  function handleCancelProfile() {
    profileForm.reset({
      name: user?.name ?? '',
      phone: user?.phone ?? '',
    });

    setProfileError('');
    setProfileSuccess('');
  }

  // Handle password changes
  async function handlePasswordChange(
    values: ChangePasswordFormData,
  ) {
    setPasswordError('');
    setPasswordSuccess('');

    if (!token) {
      setPasswordError('Authentication required');
      return;
    }

    try {
      const response = await changeUserPassword(
        {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
        token,
      );

      passwordForm.reset();

      setPasswordSuccess(response.message);
    } catch (error) {
      setPasswordError(getApiErrorMessage(error));
    }
  }

  if (!user) {
    return null;
  }

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0))
    .join('')
    .toUpperCase();

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(
        'en-IN',
        {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        },
      )
    : 'Not available';

  return (
    <section className="min-h-screen bg-background py-8 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">

        {/* Back navigation */}
        <Link
          to="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>

        {/* Page heading */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-heading sm:text-4xl">
            My Profile
          </h1>

          <p className="mt-2 text-muted">
            Manage your personal information and account security.
          </p>
        </div>

        {/* Profile overview */}
        <div className="relative mb-8 overflow-hidden rounded-2xl bg-primary p-6 text-white sm:p-8">

          <div
            aria-hidden="true"
            className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10"
          />

          <div
            aria-hidden="true"
            className="absolute -bottom-24 right-32 h-56 w-56 rounded-full bg-white/5"
          />

          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">

            {/* Avatar */}
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-white/30 bg-white text-3xl font-bold text-primary">
              {initials}
            </div>

            {/* User information */}
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-3">

                <h2 className="break-words text-2xl font-bold">
                  {user.name}
                </h2>

                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-medium capitalize">
                  {user.role}
                </span>
              </div>

              <div className="space-y-2 text-sm text-white/90">

                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0" />
                  <span className="break-all">
                    {user.email}
                  </span>
                </p>

                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0" />
                  {user.phone || 'Phone number not added'}
                </p>

                <p className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  Member since {memberSince}
                </p>

              </div>
            </div>

            <div className="flex items-center gap-2 self-start rounded-full bg-white/15 px-4 py-2 text-sm font-medium">
              <ShieldCheck className="h-4 w-4" />
              {user.isActive === false
                ? 'Inactive account'
                : 'Signed in'}
            </div>

          </div>
        </div>

        {/* Reputation and safety */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2">
          <Link
            to={`/users/${encodeURIComponent(user.id)}/reviews`}
            className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-primary"
          >
            <h2 className="font-semibold text-heading">
              My reputation and reviews
            </h2>

            <p className="mt-2 text-sm text-muted">
              View your driver and passenger ratings,
              and feedback from completed journeys.
            </p>

            <p className="mt-3 text-sm font-medium text-primary">
              View my reviews
            </p>
          </Link>

          <Link
            to="/reports/my"
            className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-primary"
          >
            <h2 className="font-semibold text-heading">
              My safety reports
            </h2>

            <p className="mt-2 text-sm text-muted">
              View your confidential safety reports
              and track their current status.
            </p>

            <p className="mt-3 text-sm font-medium text-primary">
              View my reports
            </p>
          </Link>
        </div>

        {/* Profile and security forms */}
        <div className="grid items-start gap-6 lg:grid-cols-2">

          {/* Personal information */}
          <Card>
            <div className="mb-6 flex items-start gap-4">

              <div className="rounded-xl bg-primary-light p-3 text-primary">
                <UserRound className="h-6 w-6" />
              </div>

              <div>
                <h2 className="text-xl font-semibold text-heading">
                  Personal information
                </h2>

                <p className="mt-1 text-sm text-muted">
                  Update your personal and contact details.
                </p>
              </div>

            </div>

            <form
              noValidate
              onSubmit={profileForm.handleSubmit(
                handleProfileUpdate,
              )}
              className="space-y-5"
            >

              {profileError && (
                <Alert variant="error">
                  {profileError}
                </Alert>
              )}

              {profileSuccess && (
                <Alert variant="success">
                  {profileSuccess}
                </Alert>
              )}

              <Input
                label="Full name"
                placeholder="Enter your full name"
                autoComplete="name"
                disabled={isProfileSubmitting}
                error={
                  profileForm.formState.errors.name?.message
                }
                {...profileForm.register('name')}
              />

              <Input
                label="Email address"
                type="email"
                value={user.email}
                disabled
                helperText="Email address cannot currently be changed."
              />

              <Input
                label="Phone number"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="Enter your mobile number"
                maxLength={10}
                disabled={isProfileSubmitting}
                helperText="Enter a valid 10-digit Indian mobile number."
                error={
                  profileForm.formState.errors.phone?.message
                }
                {...profileForm.register('phone')}
              />

              <div className="border-t border-slate-200 pt-5">
                <div className="flex flex-wrap gap-3">

                  <Button
                    type="submit"
                    isLoading={isProfileSubmitting}
                    disabled={!profileForm.formState.isDirty}
                  >
                    {!isProfileSubmitting && (
                      <Save className="h-4 w-4" />
                    )}

                    {isProfileSubmitting
                      ? 'Saving...'
                      : 'Save changes'}
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isProfileSubmitting}
                    onClick={handleCancelProfile}
                  >
                    Cancel
                  </Button>

                </div>
              </div>

            </form>
          </Card>

          {/* Account security */}
          <Card>
            <div className="mb-6 flex items-start gap-4">

              <div className="rounded-xl bg-primary-light p-3 text-primary">
                <ShieldCheck className="h-6 w-6" />
              </div>

              <div>
                <h2 className="text-xl font-semibold text-heading">
                  Account security
                </h2>

                <p className="mt-1 text-sm text-muted">
                  Keep your account secure by using a strong password.
                </p>
              </div>

            </div>

            <form
              noValidate
              onSubmit={passwordForm.handleSubmit(
                handlePasswordChange,
              )}
              className="space-y-5"
            >

              {passwordError && (
                <Alert variant="error">
                  {passwordError}
                </Alert>
              )}

              {passwordSuccess && (
                <Alert variant="success">
                  {passwordSuccess}
                </Alert>
              )}

              <PasswordInput
                label="Current password"
                placeholder="Enter current password"
                autoComplete="current-password"
                disabled={isPasswordSubmitting}
                error={
                  passwordForm.formState.errors
                    .currentPassword?.message
                }
                {...passwordForm.register('currentPassword')}
              />

              <PasswordInput
                label="New password"
                placeholder="Enter new password"
                autoComplete="new-password"
                disabled={isPasswordSubmitting}
                error={
                  passwordForm.formState.errors
                    .newPassword?.message
                }
                {...passwordForm.register('newPassword')}
              />

              <PasswordInput
                label="Confirm new password"
                placeholder="Confirm new password"
                autoComplete="new-password"
                disabled={isPasswordSubmitting}
                error={
                  passwordForm.formState.errors
                    .confirmPassword?.message
                }
                {...passwordForm.register('confirmPassword')}
              />

              {/* Password requirements */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">

                <p className="mb-2 text-sm font-semibold text-heading">
                  Password requirements
                </p>

                <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
                  <li>At least 8 characters</li>
                  <li>At least one uppercase letter</li>
                  <li>At least one lowercase letter</li>
                  <li>At least one number</li>
                  <li>At least one special character</li>
                  <li>Maximum 72 UTF-8 bytes</li>
                  <li>Different from your current password</li>
                </ul>

              </div>

              <div className="border-t border-slate-200 pt-5">

                <Button
                  type="submit"
                  isLoading={isPasswordSubmitting}
                  className="w-full sm:w-auto"
                >
                  {!isPasswordSubmitting && (
                    <LockKeyhole className="h-4 w-4" />
                  )}

                  {isPasswordSubmitting
                    ? 'Changing password...'
                    : 'Change password'}
                </Button>

              </div>

            </form>
          </Card>

        </div>

        {/* Bottom information */}
        <div className="mt-8 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-5">

          <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />

          <div>
            <p className="text-sm font-semibold text-heading">
              Protect your account
            </p>

            <p className="mt-1 text-sm leading-relaxed text-muted">
              Never share your password or authentication
              credentials with other users. Ride On will
              never ask you to share your password.
            </p>
          </div>

        </div>

      </div>
    </section>
  );
}