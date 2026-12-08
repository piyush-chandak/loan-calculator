import React from 'react';

const VARIANT_CLASSES = {
  primary: 'primary',
  secondary: 'secondary',
  reset: 'reset',
  header: 'header-btn',
  'header-icon': 'header-btn icon-btn',
  preset: 'preset-chip',
  toggle: 'toggle-btn',
  'tranche-remove': 'tranche-remove',
};

/**
 * Reusable Button component supporting all app variants and sizes.
 */
export function Button({
  variant = 'primary',
  size,
  active = false,
  icon,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] || variant;
  const sizeClass = size === 'sm' ? 'btn-sm' : '';
  const activeClass = active ? 'active' : '';
  const classes = [variantClass, sizeClass, activeClass, className]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...props}>
      {icon && <i className={icon} aria-hidden="true" />}
      {children}
    </button>
  );
}
