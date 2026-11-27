import type { InputHTMLAttributes, Ref } from 'react';

export interface SwitchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  ref?: Ref<HTMLInputElement>;
  triState?: boolean;
}

/**
 * Uniform sliding pill switch built on `<input type="checkbox" switch>`.
 */
export function SwitchInput({ ref, triState = false, ...props }: SwitchInputProps) {
  return (
    <input
      ref={ref}
      type="checkbox"
      {...(!triState ? { role: 'switch' } : {})}
      {...({ switch: '' } as InputHTMLAttributes<HTMLInputElement>)}
      {...props}
    />
  );
}
