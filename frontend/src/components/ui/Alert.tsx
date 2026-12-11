
import type { ReactNode } from 'react';
import {
  CheckCircle,
  CircleAlert,
  AlertTriangle,
  Info,
} from 'lucide-react';

import { cn } from '../../utils/cn';

interface AlertProps {
  variant?: 'success' | 'error' | 'warning' | 'info';
  title?: string;
  children: ReactNode;
  className?: string;
}

const variants = {
  success: {
    icon: CheckCircle,
    styles: 'border-green-200 bg-green-50 text-green-800',
  },
  error: {
    icon: CircleAlert,
    styles: 'border-red-200 bg-red-50 text-red-800',
  },
  warning: {
    icon: AlertTriangle,
    styles: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  info: {
    icon: Info,
    styles: 'border-blue-200 bg-blue-50 text-blue-800',
  },
};

export default function Alert({
  variant = 'info',
  title,
  children,
  className,
}: AlertProps) {
  const { icon: Icon, styles } = variants[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-lg border p-4',
        styles,
        className,
      )}
    >
      <Icon
        className="mt-0.5 h-5 w-5 shrink-0"
        aria-hidden="true"
      />

      <div className="text-sm">
        {title && (
          <p className="mb-1 font-semibold">{title}</p>
        )}

        <div>{children}</div>
      </div>
    </div>
  );
}
