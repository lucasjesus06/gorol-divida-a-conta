"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatItemName, iconFor, suggestItems } from "@/domain/item-catalog";
import { inputClass } from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";

/**
 * A text field for what was bought: it suggests names while typing (what this person used before first, then the
 * catalog) with an icon, and writes the name in the standard way when the field is left. It stays a plain field in a form.
 */
export function ItemInput({
  name,
  defaultValue = "",
  history = [],
  placeholder,
  maxLength,
  required,
  ariaLabel,
  className,
}: {
  name: string;
  defaultValue?: string;
  history?: string[];
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // A form reset (cancel, or leaving after a send) brings the field back to what it started with.
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onReset = (event: Event) => {
      // A reset the form cancels (a refused send keeps what was typed) leaves the field as it is.
      queueMicrotask(() => {
        if (event.defaultPrevented) return;
        setValue(defaultValue);
        setOpen(false);
      });
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue]);

  const suggestions = useMemo(() => (open ? suggestItems(value, history) : []), [open, value, history]);
  const icon = iconFor(value);

  function choose(chosen: string) {
    setValue(chosen);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="relative">
      {icon && (
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base leading-none">
          {icon}
        </span>
      )}
      <input
        ref={input}
        name={name}
        value={value}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={suggestions.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        className={cn(inputClass, icon && "pl-10", className)}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setValue((current) => formatItemName(current));
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && suggestions.length > 0) {
            event.preventDefault();
            setActive((current) => (current + 1) % suggestions.length);
          } else if (event.key === "ArrowUp" && suggestions.length > 0) {
            event.preventDefault();
            setActive((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
          } else if (event.key === "Enter" && active >= 0 && suggestions[active]) {
            event.preventDefault();
            choose(suggestions[active].name);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {suggestions.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute left-0 right-0 top-full z-30 mt-1 flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              // Chosen on press, before the field loses focus and closes the list.
              onMouseDown={(event) => {
                event.preventDefault();
                choose(suggestion.name);
              }}
              className={cn("flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm", index === active && "bg-accent")}
            >
              <span aria-hidden className="w-5 text-center text-base">
                {suggestion.icon ?? "•"}
              </span>
              <span className="flex-1 truncate">{suggestion.name}</span>
              {suggestion.source === "historico" && <span className="text-xs text-muted-foreground">já usou</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
