import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { ArrowRight } from '../../features/landing/icons.tsx';

export function AuthErrorAlert({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium leading-snug text-rose-800"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

interface AuthInputProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: ReactNode;
}

const INPUT_CLASS_NAME =
  'block w-full min-h-[46px] appearance-none rounded-[14px] border border-line bg-surface-2 px-4 py-2.5 text-[15px] text-ink placeholder:text-subtle transition-colors duration-150 hover:border-dash focus:bg-white focus:border-violet disabled:cursor-not-allowed disabled:opacity-60';

export function AuthField({ id, label, hint, className = '', ...props }: AuthInputProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-semibold text-ink">
        {label}
      </label>
      <input id={id} className={`${INPUT_CLASS_NAME} ${className}`.trim()} {...props} />
      {hint && <div className="pt-0.5">{hint}</div>}
    </div>
  );
}

interface AuthPasswordFieldProps extends Omit<AuthInputProps, 'type'> {
  labelRight?: ReactNode;
}

export function AuthPasswordField({
  id,
  label,
  labelRight,
  hint,
  className = '',
  ...props
}: AuthPasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-[13px] font-semibold text-ink">
          {label}
        </label>
        {labelRight}
      </div>

      <div className="relative">
        <input
          id={id}
          type={isVisible ? 'text' : 'password'}
          className={`${INPUT_CLASS_NAME} pr-12 ${className}`.trim()}
          {...props}
        />
        <button
          type="button"
          onClick={() => setIsVisible((prev) => !prev)}
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isVisible}
          disabled={props.disabled}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-ground hover:text-ink disabled:opacity-50"
        >
          {isVisible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {hint && <div className="pt-0.5">{hint}</div>}
    </div>
  );
}

interface AuthSubmitButtonProps {
  isSubmitting: boolean;
  disabled?: boolean;
  label: string;
  loadingLabel: string;
}

export function AuthSubmitButton({
  isSubmitting,
  disabled = false,
  label,
  loadingLabel,
}: AuthSubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={isSubmitting || disabled}
      className="mp-btn flex w-full min-h-[54px] items-center justify-between gap-3 rounded-full bg-violet pl-5 pr-1.5 py-1.5 text-[15px] font-semibold text-white leading-none active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 disabled:transform-none"
    >
      <span className="w-[42px] shrink-0" aria-hidden="true" />
      <span>{isSubmitting ? loadingLabel : label}</span>
      <span
        className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-white text-ink"
        aria-hidden="true"
      >
        {isSubmitting ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin text-violet" />
        ) : (
          <ArrowRight size={18} className="mp-arrow" />
        )}
      </span>
    </button>
  );
}
