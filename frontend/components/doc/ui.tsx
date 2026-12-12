import Link from "next/link";
import { CircleAlert, Clock, Info, Lock } from "lucide-react";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";

// Shared pieces for the document screens. Styles follow docs/DESIGN.md.

/** Gives a small text link a 44px tall tap area without moving anything around it. */
export const tapArea = "relative after:absolute after:-inset-x-1 after:-inset-y-3.5 after:content-['']";

export type ButtonVariant = "primary" | "approve" | "secondary" | "reject" | "delete" | "accent";

const buttonBase =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-[18px] text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-lavender-500 disabled:cursor-not-allowed disabled:opacity-60";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-linear-to-br from-lime-300 to-lime-500 text-forest-900",
  approve: "bg-linear-to-br from-forest-700 to-forest-900 text-white",
  secondary: "border border-line bg-card font-medium text-text hover:bg-surface",
  reject: "border-2 border-[#C2261D] bg-card text-danger hover:bg-[#FFF5F4]",
  delete: "bg-linear-to-br from-[#E5493E] to-[#C2261D] text-white",
  accent: "border border-[#D7D2FB] bg-lavender-50 text-lavender-text",
};

export function buttonClass(variant: ButtonVariant, extra = ""): string {
  return `${buttonBase} ${buttonVariants[variant]} ${extra}`.trim();
}

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function LinkButton({
  variant = "secondary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

type Tone = "info" | "error" | "warn" | "success";

const tones: Record<Tone, { box: string; icon: typeof Info }> = {
  info: { box: "border-[#D7D2FB] bg-lavender-50 text-lavender-text", icon: Info },
  error: { box: "border-[#F3C3BE] bg-[#FDECEA] text-danger", icon: CircleAlert },
  warn: { box: "border-[#F5DDA4] bg-[#FFF4DC] text-[#8A5200]", icon: Clock },
  success: { box: "border-[#C5E6CB] bg-[#E6F5E8] text-[#1D6B33]", icon: Lock },
};

/** A message strip. Errors use role="alert", the rest role="status". */
export function Banner({
  tone,
  children,
  action,
}: {
  tone: Tone;
  children: ReactNode;
  action?: ReactNode;
}) {
  const { box, icon: Icon } = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center gap-3 rounded-[14px] border px-4 py-3 text-sm ${box}`}
    >
      <Icon size={20} aria-hidden className="shrink-0" />
      <div className="min-w-0 flex-1 leading-relaxed">{children}</div>
      {action}
    </div>
  );
}

export function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[22px] border border-[#E7EAE7] bg-card p-5 ${className}`}>
      {title ? <h2 className="mb-3 text-base font-semibold">{title}</h2> : null}
      {children}
    </section>
  );
}

export function inputClass(invalid = false): string {
  return `w-full min-w-0 rounded-xl border px-3.5 text-base text-text outline-none md:text-sm focus-visible:ring-2 focus-visible:ring-lavender-500 disabled:opacity-60 ${
    invalid ? "border-[#C2261D] bg-[#FFF8F7]" : "border-[#DCE1DD] bg-card"
  }`;
}

/** Label, control and message in one block. `children` is the input (give it the same id as htmlFor). */
export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-[#3C4843]">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="flex items-center gap-1.5 text-xs text-danger">
          <CircleAlert size={14} aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
