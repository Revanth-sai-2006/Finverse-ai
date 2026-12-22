"use client";
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from "lucide-react";
import { useMemo, useState } from "react";
import { cn, downloadCsv } from "@/lib/format";
import { Button } from "./primitives";

export interface Column<T> {
  key: string;
  label: string;
  align?: "left" | "right";
  sortable?: boolean;
  value: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
  className?: string;
  hideOnMobile?: boolean;
}

/** Sortable, accessible data table with hairline rows, tabular numerals and CSV export. */
export function DataTable<T>({ rows, columns, rowKey, initialSort, exportName, onRowClick, dense, caption, footer }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string | number; initialSort?: { key: string; dir: "asc" | "desc" };
  exportName?: string; onRowClick?: (r: T) => void; dense?: boolean; caption?: string; footer?: React.ReactNode;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const x = col.value(a), y = col.value(b);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.dir === "asc" ? r : -r;
    });
  }, [rows, columns, sort]);
  const toggle = (k: string) => setSort((s) => (s?.key === k ? { key: k, dir: s.dir === "desc" ? "asc" : "desc" } : { key: k, dir: "desc" }));
  return (
    <div className="pt-2">
      {exportName && (
        <div className="flex justify-end px-4 pb-3 sm:px-5">
          <Button size="sm" variant="secondary" icon={<Download className="h-3.5 w-3.5" />} onClick={() => downloadCsv(exportName, [columns.map((c) => c.label), ...sorted.map((r) => columns.map((c) => c.value(r)))])}>Export CSV</Button>
        </div>
      )}
      <div className="overflow-x-auto border-t border-line" data-scroll>
        <table className="w-full text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line bg-fg/[0.025]">
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th key={c.key} scope="col" aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("whitespace-nowrap px-4 py-2.5 text-2xs font-semibold uppercase tracking-[0.1em] text-subtle first:pl-5 last:pr-5", c.align === "right" ? "text-right" : "text-left", c.hideOnMobile && "hidden sm:table-cell")}>
                    {c.sortable !== false ? (
                      <button onClick={() => toggle(c.key)} className={cn("inline-flex items-center gap-1 uppercase tracking-[0.06em] transition-colors hover:text-fg", active && "text-brand")}>
                        {c.label}
                        {active ? (sort!.dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                      </button>
                    ) : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.key === "Enter") onRowClick(r); } : undefined} tabIndex={onRowClick ? 0 : undefined}
                className={cn("border-b border-line last:border-0 transition-colors duration-150 odd:bg-transparent hover:bg-fg/[0.03]", onRowClick && "cursor-pointer focus-visible:bg-brand/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/60")}>
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 first:pl-5 last:pr-5", dense ? "py-2" : "py-3", c.align === "right" ? "num text-right" : "text-left", c.hideOnMobile && "hidden sm:table-cell", c.className)}>
                    {c.render ? c.render(r) : c.value(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
