'use client';
import * as CheckPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import type { InputHTMLAttributes, ChangeEvent } from 'react';
export function Checkbox({
  checked,
  defaultChecked,
  onChange,
  disabled,
  id,
  name,
  'aria-label': label,
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <CheckPrimitive.Root
      checked={checked}
      defaultChecked={defaultChecked}
      disabled={disabled}
      id={id}
      name={name}
      aria-label={label}
      className="custom-checkbox"
      onCheckedChange={(value) =>
        onChange?.({
          target: { checked: value === true, name },
          currentTarget: { checked: value === true, name },
          type: 'change',
        } as ChangeEvent<HTMLInputElement>)
      }
    >
      <CheckPrimitive.Indicator>
        <Check size={14} strokeWidth={3} />
      </CheckPrimitive.Indicator>
    </CheckPrimitive.Root>
  );
}
