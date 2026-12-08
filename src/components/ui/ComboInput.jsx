import React from 'react';

/**
 * Reusable combined numeric input + unit selector field.
 */
export function ComboInput({
  id,
  label,
  labelHint,
  value,
  onChange,
  selectId,
  selectAriaLabel,
  selectValue,
  onSelectChange,
  options = [],
  min = '0',
  step = 'any',
  placeholder = '0',
  className = '',
}) {
  return (
    <div className={['field', className].filter(Boolean).join(' ')}>
      {label && (
        <label htmlFor={id}>
          {label} {labelHint && <span>{labelHint}</span>}
        </label>
      )}
      <div className="combo-input">
        <input
          id={id}
          type="number"
          min={min}
          step={step}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
        />
        <select
          id={selectId}
          aria-label={selectAriaLabel || label}
          value={selectValue}
          onChange={onSelectChange}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
