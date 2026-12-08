import React from 'react';

/**
 * Reusable toggle switch control.
 */
export function Switch({ id, checked, onChange, className = '', ...props }) {
  return (
    <span className={['switch no-print', className].filter(Boolean).join(' ')}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        {...props}
      />
      <span className="slider-switch" />
    </span>
  );
}
