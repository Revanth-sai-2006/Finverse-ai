"use client";
import { inrCompact } from "@/lib/format";

/** Number input with ₹ prefix and live lakh/crore hint. */
export function MoneyInput({ value, onChange, placeholder, label, invalid, id }: { value: number; onChange: (v: number) => void; placeholder?: string; label?: string; invalid?: boolean; id?: string }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-subtle">₹</span>
      <input
        className="input num pl-7 pr-20"
        inputMode="numeric"
        aria-label={label}
        id={id}
        aria-invalid={invalid || undefined}
        value={value ? value.toLocaleString("en-IN") : ""}
        placeholder={placeholder ?? "0"}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/[^\d]/g, ""));
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
      {value >= 1000 && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-2xs font-medium text-subtle">{inrCompact(value)}</span>}
    </div>
  );
}
