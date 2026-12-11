
import { useId } from 'react';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../utils/cn';

interface InputProps extends ComponentPropsWithRef<'input'> {
  label?: string;
  error?: string;
  helperText?: string;
}

export default function Input({
  label,
  error,
  helperText,
  className,
  id,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-heading"
        >
          {label}
        </label>
      )}

      <input
        {...props}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error
            ? `${inputId}-error`
            : helperText
              ? `${inputId}-helper`
              : undefined
        }
        className={cn(
          'w-full rounded-lg border bg-white px-4 py-3',
          'text-sm text-heading outline-none',
          'placeholder:text-slate-400',
          'transition-colors',
          'disabled:cursor-not-allowed disabled:bg-slate-100',
          error
            ? 'border-red-500 focus:ring-2 focus:ring-red-100'
            : 'border-slate-300 focus:border-primary focus:ring-2 focus:ring-green-100',
          className,
        )}
      />

      {error ? (
        <p
          id={`${inputId}-error`}
          className="text-sm text-red-600"
        >
          {error}
        </p>
      ) : helperText ? (
        <p
          id={`${inputId}-helper`}
          className="text-sm text-muted"
        >
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
