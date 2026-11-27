import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  children,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  const baseClasses = `btn-reusable btn-${variant} btn-${size} ${className}`.trim();
  return (
    <button className={baseClasses} disabled={disabled} {...props}>
      {icon && <span className="btn-icon-prefix">{icon}</span>}
      {children && <span className="btn-label">{children}</span>}
      {iconRight && <span className="btn-icon-suffix">{iconRight}</span>}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ReactNode; label: string; className?: string }) {
  return (
    <button
      type="button"
      className={`icon-button btn-reusable-icon ${className}`.trim()}
      aria-label={label}
      title={label}
      {...props}
    >
      {icon}
    </button>
  );
}

export function PillButton({
  active,
  icon,
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`pill-btn ${active ? 'active' : ''} ${className}`.trim()}
      aria-pressed={active}
      {...props}
    >
      {icon && <span className="pill-btn-icon">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}
