import { createElement } from 'react';

/**
 * Renders the inner button and live `<selectedcontent>` slot for customizable
 * `<select>` pickers so long labels truncate with an ellipsis before the
 * trailing chevron instead of pushing `::picker-icon` out of view.
 */
export function SelectValueButton() {
  return (
    <button type="button" className="sf-select-btn">
      <span className="sf-select-val">{createElement('selectedcontent')}</span>
    </button>
  );
}
