
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../utils/cn';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

const sizes = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-10 w-10',
};

export default function Spinner({
  size = 'md',
  className,
  label = 'Loading...',
}: SpinnerProps) {
  return (
    <span
      role="status"
      className="inline-flex items-center justify-center"
    >
      <LoaderCircle
        aria-hidden="true"
        className={cn(
          'animate-spin text-primary',
          sizes[size],
          className,
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
