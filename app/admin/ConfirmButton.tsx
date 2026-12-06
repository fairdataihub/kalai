"use client";

import { useFormStatus } from "react-dom";

export function ConfirmButton({
  message,
  label,
  className,
  children,
}: {
  message?: string;
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      aria-label={label}
      disabled={pending}
      className={`${className ?? ""} disabled:cursor-wait disabled:opacity-60`}
      onClick={(e) => {
        if (message && !confirm(message)) e.preventDefault();
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}
