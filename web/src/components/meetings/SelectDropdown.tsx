import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  useId,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectDropdownOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  leading?: ReactNode;
  disabled?: boolean;
}

interface SelectDropdownProps<T extends string> {
  id: string;
  labelId: string;
  value: T;
  options: ReadonlyArray<SelectDropdownOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  placeholder?: string;
  align?: 'left' | 'right';
  describedById?: string;
  size?: 'default' | 'compact';
  triggerClassName?: string;
}

export function SelectDropdown<T extends string>({
  id,
  labelId,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = 'Select an option',
  align = 'left',
  describedById,
  size = 'default',
  triggerClassName,
}: SelectDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [menuStyle, setMenuStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const estimatedMenuHeight = Math.min(options.length * 36 + 14, 240);
    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const openUpward = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
    const width = Math.min(Math.max(rect.width, 220), Math.max(220, window.innerWidth - 16));
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const rawLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.min(Math.max(8, rawLeft), maxLeft);

    setMenuStyle(
      openUpward
        ? {
            bottom: window.innerHeight - rect.top + gap,
            left,
            width,
            openUpward: true,
          }
        : {
            top: rect.bottom + gap,
            left,
            width,
            openUpward: false,
          },
    );
  }, [align, options.length]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuStyle(null);
      return;
    }
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const initialIdx =
      selectedIndex >= 0 && !options[selectedIndex]?.disabled
        ? selectedIndex
        : options.findIndex((opt) => !opt.disabled);
    setActiveIndex(initialIdx);
    if (initialIdx >= 0) {
      requestAnimationFrame(() =>
        optionRefs.current[initialIdx]?.focus({ preventScroll: true }),
      );
    }
  }, [isOpen, selectedIndex, options]);

  const moveFocus = (direction: 1 | -1) => {
    if (options.length === 0) return;
    let idx = activeIndex;
    for (let step = 0; step < options.length; step += 1) {
      idx = (idx + direction + options.length) % options.length;
      if (!options[idx]?.disabled) {
        setActiveIndex(idx);
        optionRefs.current[idx]?.focus({ preventScroll: true });
        return;
      }
    }
  };

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setIsOpen(true);
    }
  };

  const handleListboxKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = options.findIndex((opt) => !opt.disabled);
      if (first >= 0) {
        setActiveIndex(first);
        optionRefs.current[first]?.focus();
      }
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i]?.disabled) {
          setActiveIndex(i);
          optionRefs.current[i]?.focus();
          break;
        }
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const handleSelect = (opt: SelectDropdownOption<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-labelledby={`${labelId} ${id}`}
        aria-describedby={describedById}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={
          triggerClassName ??
          (size === 'compact'
            ? 'flex w-full min-h-[36px] sm:min-h-[30px] items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-left text-xs font-medium text-slate-700 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-100/80 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20'
            : 'flex w-full min-h-[44px] sm:min-h-[38px] items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-left text-base sm:text-sm text-slate-900 transition-colors duration-150 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20')
        }
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {selectedOption?.leading && (
            <span className="shrink-0">{selectedOption.leading}</span>
          )}
          <span
            className={`truncate ${
              selectedOption ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ease-[var(--ease-out)] ${
            isOpen ? 'rotate-180 text-indigo-600' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuStyle &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            onKeyDown={handleListboxKeyDown}
            style={{
              position: 'fixed',
              top: menuStyle.top,
              bottom: menuStyle.bottom,
              left: menuStyle.left,
              width: menuStyle.width,
              transformOrigin: menuStyle.openUpward ? 'bottom left' : 'top left',
            }}
            className="mp-dropdown-enter z-[70] max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgb(15_23_42/0.14),0_4px_12px_-4px_rgb(15_23_42/0.06)]"
          >
            {options.map((opt, index) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value || '__empty__'} role="option" aria-selected={isSelected}>
                  <button
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => handleSelect(opt)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                      opt.disabled
                        ? 'cursor-not-allowed text-slate-400 opacity-60'
                        : isSelected
                          ? 'bg-indigo-50 font-semibold text-indigo-700'
                          : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      {opt.leading && <span className="shrink-0">{opt.leading}</span>}
                      <span className="min-w-0 flex-1 truncate">
                        <span className="block truncate">{opt.label}</span>
                        {opt.description && (
                          <span className="block truncate text-[11px] font-normal text-slate-500">
                            {opt.description}
                          </span>
                        )}
                      </span>
                    </span>
                    {isSelected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-indigo-600"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </div>
  );
}
