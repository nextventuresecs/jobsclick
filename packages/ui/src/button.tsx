import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly isLoading?: boolean;
  readonly children: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[theme(colors.brand.orange)] text-white hover:bg-[theme(colors.brand.orange-hover)] shadow-xs motion-safe:active:scale-[0.98]',
  secondary:
    'bg-brand-yellow-light text-charcoal-dark border border-brand-yellow/40 hover:bg-brand-yellow/25 motion-safe:active:scale-[0.98]',
  outline:
    'bg-white text-charcoal-dark border border-gray-light hover:bg-gray-surface hover:border-gray-300 shadow-xs motion-safe:active:scale-[0.98]',
  ghost:
    'bg-transparent text-gray-text hover:text-charcoal-dark hover:bg-gray-soft motion-safe:active:scale-[0.98]',
} as const;

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-11 min-w-11 px-3.5 py-2 text-sm rounded-lg font-medium',
  md: 'min-h-12 min-w-12 px-5 py-2.5 text-base rounded-xl font-semibold',
  lg: 'min-h-[52px] min-w-12 px-7 py-3.5 text-base rounded-xl font-semibold',
} as const;

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  className = '',
  disabled,
  children,
  ...props
}) => {
  const variantClass = VARIANT_CLASSES[variant];
  const sizeClass = SIZE_CLASSES[size];

  return (
    <button
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 font-sans cursor-pointer motion-safe:transition-[background-color,color,border-color,box-shadow,transform] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50 disabled:cursor-not-allowed ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {isLoading && (
        <svg
          aria-hidden="true"
          className="motion-safe:animate-spin -ml-1 mr-2 h-4 w-4 text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
      )}
      {children}
    </button>
  );
};
