
import { useId, useState } from 'react';
import type { ComponentPropsWithRef } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../utils/cn';

interface PasswordInputProps
  extends Omit<ComponentPropsWithRef<'input'>, 'type'> {
  label?: string;
  error?: string;
}

export default function PasswordInput({
  label = 'Password',
  error,
  className,
  id,
  disabled,
  ...props
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false);

  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="w-full space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-heading"
      >
        {label}
      </label>

      <div className="relative">
        <input
          {...props}
          id={inputId}
          type={showPassword ? 'text' : 'password'}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${inputId}-error` : undefined
          }
          className={cn(
            'w-full rounded-lg border bg-white px-4 py-3 pr-12',
            'text-sm text-heading outline-none',
            'placeholder:text-slate-400',
            'disabled:bg-slate-100',
            error
              ? 'border-red-500 focus:ring-2 focus:ring-red-100'
              : 'border-slate-300 focus:border-primary focus:ring-2 focus:ring-green-100',
            className,
          )}
        />

        <button
          type="button"
          disabled={disabled}
          aria-label={
            showPassword ? 'Hide password' : 'Show password'
          }
          onClick={() =>
            setShowPassword((previous) => !previous)
          }
          className="absolute inset-y-0 right-0 flex items-center px-4 text-slate-500 hover:text-primary"
        >
          {showPassword ? (
            <EyeOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {error && (
        <p
          id={`${inputId}-error`}
          className="text-sm text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}
