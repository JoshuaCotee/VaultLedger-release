'use client';
import {
  Children,
  isValidElement,
  useState,
  type ReactNode,
  type SelectHTMLAttributes,
  type ChangeEvent,
  type Ref,
} from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
type Option = { value: string; label: string; disabled: boolean };
function options(children: ReactNode): Option[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string; children?: ReactNode; disabled?: boolean }>(child))
      return [];
    if (child.type === 'option') {
      const label = Children.toArray(child.props.children).join('');
      return [
        { value: String(child.props.value ?? label), label, disabled: !!child.props.disabled },
      ];
    }
    return options(child.props.children);
  });
}
export function Select({
  value,
  defaultValue,
  onChange,
  onBlur,
  children,
  name,
  disabled,
  required,
  id,
  className,
  ref,
  'aria-label': label,
  'aria-labelledby': labelledBy,
}: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLButtonElement> }) {
  const items = options(children);
  const [internal, setInternal] = useState(String(defaultValue ?? items[0]?.value ?? ''));
  const selected = value === undefined ? internal : String(value);
  return (
    <SelectPrimitive.Root
      value={selected}
      name={name}
      disabled={disabled}
      required={required}
      onValueChange={(next) => {
        setInternal(next);
        onChange?.({
          type: 'change',
          target: { value: next, name },
          currentTarget: { value: next, name },
        } as ChangeEvent<HTMLSelectElement>);
      }}
    >
      <SelectPrimitive.Trigger
        ref={ref}
        id={id}
        className={cn('input custom-select-trigger', className)}
        aria-label={label}
        aria-labelledby={labelledBy}
        onBlur={() => onBlur?.({ target: { name, value: selected }, type: 'blur' } as never)}
      >
        <SelectPrimitive.Value placeholder="Choose an option" />
        <SelectPrimitive.Icon>
          <ChevronDown size={16} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          className="custom-select-content"
          position="popper"
          sideOffset={6}
          collisionPadding={12}
        >
          <SelectPrimitive.ScrollUpButton className="custom-select-scroll">
            <ChevronUp size={15} />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport>
            {items
              .filter((item) => item.value !== '')
              .map((item) => (
                <SelectPrimitive.Item
                  className="custom-select-item"
                  key={item.value}
                  value={item.value}
                  disabled={item.disabled}
                >
                  <SelectPrimitive.ItemText>{item.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator>
                    <Check size={15} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="custom-select-scroll">
            <ChevronDown size={15} />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
