import React from 'react';

export type SectionCardPadding = 'sm' | 'md' | 'lg';

export interface SectionCardProps {
  readonly title?: string;
  readonly description?: string;
  readonly headerAction?: React.ReactNode;
  readonly children: React.ReactNode;
  readonly padding?: SectionCardPadding;
  readonly className?: string;
}

const PADDING_CLASSES: Record<SectionCardPadding, string> = {
  sm: 'p-4 sm:p-5',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
} as const;

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  description,
  headerAction,
  children,
  padding = 'md',
  className = '',
}) => {
  const paddingClass = PADDING_CLASSES[padding];

  return (
    <section
      className={`rounded-2xl border border-gray-light bg-white shadow-card ${paddingClass} ${className}`}
    >
      {(title || description || headerAction) && (
        <div className="mb-5 flex flex-col gap-3 border-b border-gray-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {title && (
              <h2 className="text-base font-semibold tracking-tight text-charcoal-dark sm:text-lg">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-1 text-sm leading-relaxed text-gray-muted">
                {description}
              </p>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      {children}
    </section>
  );
};
