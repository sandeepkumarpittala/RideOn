
import type { HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

type CardProps = HTMLAttributes<HTMLDivElement>;

export default function Card({
  children,
  className,
  ...props
}: CardProps) {
  return (
    <div
      {...props}
      className={cn(
        'rounded-xl border border-slate-200',
        'bg-white p-6 shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}
