import React from 'react';

export interface Sort<K extends string> {
  key: K;
  descending: boolean;
}

/** Sorts by one value. Rows without that value go last either way. */
export function sortRows<T>(rows: T[], valueOf: (row: T) => string | number | null | undefined, descending: boolean) {
  return [...rows].sort((a, b) => {
    const x = valueOf(a);
    const y = valueOf(b);
    if (x == null || y == null) return (x == null ? 1 : 0) - (y == null ? 1 : 0);
    const order = x < y ? -1 : x > y ? 1 : 0;
    return descending ? -order : order;
  });
}

interface SortHeaderProps<K extends string> {
  column: K;
  label: string;
  sort: Sort<K>;
  onSort: (sort: Sort<K>) => void;
  align?: 'left' | 'right';
}

/** Column heading that sorts the table, and reverses the order when chosen again. */
export function SortHeader<K extends string>({ column, label, sort, onSort, align = 'right' }: SortHeaderProps<K>) {
  const active = sort.key === column;
  return (
    <th
      aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}
      className={`p-0 font-medium ${align === 'left' ? 'text-left' : 'text-right'}`}
    >
      <button
        onClick={() => onSort({ key: column, descending: active ? !sort.descending : false })}
        className={`section-label w-full px-3 py-3 hover:bg-white/5 transition-colors ${
          align === 'left' ? 'text-left' : 'text-right'
        } ${active ? '!text-emerald-400' : ''}`}
      >
        {label}
        {active && <span className="ml-1 text-xs" aria-hidden>{sort.descending ? '▼' : '▲'}</span>}
      </button>
    </th>
  );
}

interface SortMenuProps<K extends string> {
  id: string;
  columns: { key: K; label: string }[];
  sort: Sort<K>;
  onSort: (sort: Sort<K>) => void;
}

/** The same choice as the headings, for lists on small screens. */
export function SortMenu<K extends string>({ id, columns, sort, onSort }: SortMenuProps<K>) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-white/75 shrink-0 max-[359px]:sr-only">Sort by</label>
      <select
        id={id}
        value={sort.key}
        onChange={(e) => onSort({ key: e.target.value as K, descending: false })}
        className="flex-1 min-w-0 border rounded-lg px-3 py-2.5"
      >
        {columns.map((c) => (
          <option key={c.key} value={c.key}>{c.label}</option>
        ))}
      </select>
      <button
        onClick={() => onSort({ ...sort, descending: !sort.descending })}
        className="shrink-0 border border-white/30 rounded-lg px-3 py-2.5"
      >
        {sort.key === 'ticker' ? (sort.descending ? 'Z to A' : 'A to Z') : sort.descending ? 'High first' : 'Low first'}
      </button>
    </div>
  );
}
