import React from 'react';

/**
 * Reusable search input with leading magnifying glass icon.
 */
export function SearchInput({ id, value, onChange, placeholder = 'Search...', className = '', ...props }) {
  return (
    <div className={['search-wrap', className].filter(Boolean).join(' ')}>
      <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        {...props}
      />
    </div>
  );
}
