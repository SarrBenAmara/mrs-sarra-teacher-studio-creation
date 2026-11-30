import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { useEffect } from 'react';
import { Persona } from './Persona';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const V: Record<Variant, string> = {
  primary: 'bg-plum-700 text-white hover:bg-plum-800 shadow-sm disabled:bg-plum-300',
  secondary: 'bg-lavender-100 text-plum-800 hover:bg-lavender-200 dark:bg-plum-800 dark:text-plum-100 dark:hover:bg-plum-700',
  ghost: 'text-plum-700 hover:bg-plum-50 dark:text-plum-200 dark:hover:bg-plum-800',
  danger: 'bg-red-600 text-white hover:bg-red-700'
};

export function Button({ variant = 'primary', loading, icon, children, className = '', size = 'md', ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; icon?: ReactNode; size?: 'sm' | 'md' }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm'} ${V[variant]} ${className}`}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-plum-500 dark:text-plum-300">{hint}</span>}
    </label>
  );
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className ?? ''}`} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`input ${p.className ?? ''}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`input ${p.className ?? ''}`} />;

/** Free-text input with suggestions, so custom subjects, years and durations are always possible. */
export function Combo({ options, listId, ...p }: InputHTMLAttributes<HTMLInputElement> & { options: string[]; listId: string }) {
  return (
    <>
      <Input {...p} list={listId} />
      <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}

export function Card({ title, icon, actions, children, className = '' }: { title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-plum-900 dark:text-plum-50">{icon}{title}</h2>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, tone = 'plum' }: { children: ReactNode; tone?: 'plum' | 'green' | 'amber' | 'grey' | 'pink' }) {
  const t = {
    plum: 'bg-plum-100 text-plum-800 dark:bg-plum-800 dark:text-plum-100',
    green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
    grey: 'bg-warm-200 text-plum-700 dark:bg-plum-800 dark:text-plum-300',
    pink: 'bg-blush-100 text-plum-800 dark:bg-blush-400/20 dark:text-blush-200'
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${t}`}>{children}</span>;
}

export function Alert({ tone = 'info', title, children, onClose, action }: { tone?: 'info' | 'error' | 'success' | 'warning'; title?: string; children?: ReactNode; onClose?: () => void; action?: ReactNode }) {
  const styles = {
    info: ['bg-lavender-50 text-plum-800 ring-lavender-200 dark:bg-plum-900 dark:text-plum-100 dark:ring-plum-700', Info],
    error: ['bg-red-50 text-red-800 ring-red-200 dark:bg-red-950/50 dark:text-red-200 dark:ring-red-900', AlertTriangle],
    warning: ['bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:ring-amber-900', AlertTriangle],
    success: ['bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-100 dark:ring-emerald-900', CheckCircle2]
  } as const;
  const [cls, Icon] = styles[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`fade-in flex gap-3 rounded-xl p-3 text-sm ring-1 ${cls}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="whitespace-pre-line">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onClose && <button onClick={onClose} aria-label="Dismiss" className="shrink-0 opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-plum-200 px-6 py-10 text-center dark:border-plum-700">
      <Persona size={72} />
      <p className="font-display text-lg text-plum-800 dark:text-plum-100">{title}</p>
      {children && <div className="max-w-md text-sm text-plum-600 dark:text-plum-300">{children}</div>}
      {action}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-plum-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`fade-in card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-plum-900 dark:text-plum-50">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 hover:bg-plum-50 dark:hover:bg-plum-800"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHeader({ icon, title, subtitle, actions }: { icon?: ReactNode; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        {icon && <div className="grid h-11 w-11 place-items-center rounded-2xl bg-plum-100 text-plum-700 dark:bg-plum-800 dark:text-plum-100">{icon}</div>}
        <div>
          <h1 className="font-display text-2xl font-semibold text-plum-900 dark:text-plum-50 sm:text-3xl">{title}</h1>
          {subtitle && <p className="text-sm text-plum-600 dark:text-plum-300">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
