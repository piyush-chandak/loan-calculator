import React from 'react';

/**
 * Reusable Select dropdown field with optional label.
 */
export function Select({
  id,
  label,
  labelHint,
  options = [],
  className = '',
  selectClassName = '',
  ...props
}) {
  return (
    <div className={['field', className].filter(Boolean).join(' ')}>
      {label && (
        <label htmlFor={id}>
          {label} {labelHint && <span>{labelHint}</span>}
        </label>
      )}
      <select id={id} className={selectClassName || undefined} {...props}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
