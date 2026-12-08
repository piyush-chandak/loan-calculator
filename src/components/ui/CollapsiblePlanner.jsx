import React from 'react';
import { Switch } from './Switch';

/**
 * Reusable collapsible planner section with toggle switch.
 */
export function CollapsiblePlanner({
  id,
  icon,
  title,
  badge,
  enabled,
  onToggle,
  children,
}) {
  return (
    <div className="planner-box">
      <label className="planner-toggle" htmlFor={id}>
        <span className="planner-title">
          {icon && <i className={icon} aria-hidden="true" />}
          {title}
          {badge && <span className="mini-tag">{badge}</span>}
        </span>
        <Switch id={id} checked={enabled} onChange={(e) => onToggle(e.target.checked)} />
      </label>

      {enabled && <div className="planner-body">{children}</div>}
    </div>
  );
}
