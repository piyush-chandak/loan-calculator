import React from 'react';

/**
 * Reusable Input field with optional label, secondary label/hint, and prefix (e.g. currency symbol).
 */
export function Input({
  id,
  label,
  labelHint,
  labelHintId,
  prefix,
  className = '',
  inputClassName = '',
  children,
  ...props
}) {
  const inputEl = (
    <input id={id} className={inputClassName || undefined} {...props} />
  );

  return (
    <div className={['field', className].filter(Boolean).join(' ')}>
      {label && (
        <label htmlFor={id}>
          {label}{' '}
          {labelHint !== undefined && (
            <span className={prefix ? 'muted' : undefined} id={labelHintId}>
              {labelHint}
            </span>
          )}
        </label>
      )}
      {prefix ? (
        <div className="input-wrap">
          <span className="currency-prefix">{prefix}</span>
          {inputEl}
        </div>
      ) : (
        inputEl
      )}
      {children}
    </div>
  );
}
