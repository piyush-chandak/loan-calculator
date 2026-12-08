import React from 'react';

/**
 * Reusable range slider input.
 */
export function RangeSlider({ className = '', ...props }) {
  return (
    <input
      type="range"
      className={['range-slider no-print', className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}
