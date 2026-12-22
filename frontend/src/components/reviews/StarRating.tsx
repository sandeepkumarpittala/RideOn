import { useState } from 'react';
import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number;
  onChange?: (value: number) => void;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const ratingLabels = [
  'Select your rating',
  'Very poor',
  'Poor',
  'Average',
  'Good',
  'Excellent',
];

const sizeClasses = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-9 w-9',
};

export default function StarRating({
  value,
  onChange,
  disabled = false,
  size = 'md',
}: StarRatingProps) {
  const [hovered, setHovered] = useState(0);

  const interactive = Boolean(onChange);
  const selected = Math.min(5, Math.max(0, value));
  const displayed = hovered || selected;

  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-label={
          interactive
            ? 'Choose a rating'
            : `Rating ${selected} out of 5`
        }
        className="flex items-center gap-1"
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= displayed;

          const icon = (
            <Star
              aria-hidden="true"
              className={`${sizeClasses[size]} ${
                filled
                  ? 'fill-amber-400 text-amber-400'
                  : 'fill-none text-slate-300'
              }`}
            />
          );

          return interactive ? (
            <button
              key={star}
              type="button"
              disabled={disabled}
              aria-label={`${star} out of 5 stars`}
              aria-pressed={selected === star}
              title={ratingLabels[star]}
              onMouseEnter={() => {
                if (!disabled) setHovered(star);
              }}
              onClick={() => onChange?.(star)}
              className="rounded-md p-1 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {icon}
            </button>
          ) : (
            <span key={star}>
              {icon}
            </span>
          );
        })}
      </div>

      {interactive && (
        <p
          aria-live="polite"
          className="text-sm font-medium text-muted"
        >
          {ratingLabels[Math.round(displayed)]}
        </p>
      )}
    </div>
  );
}
