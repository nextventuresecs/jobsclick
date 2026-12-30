'use client';

interface InlineFieldErrorProps {
  readonly id?: string;
  readonly message?: string | null;
}

export function InlineFieldError({ id, message }: InlineFieldErrorProps) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-red-600">
      {message}
    </p>
  );
}
