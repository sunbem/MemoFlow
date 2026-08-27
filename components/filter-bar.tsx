import Link from "next/link";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/lib/format";

export type FilterOption = { value: string; label: string };

/**
 * Filtering and sorting are driven by query parameters on a plain GET form, so
 * a filtered view has a shareable URL and keeps working without JavaScript.
 */
export function FilterBar({
  action,
  current,
  departments,
  categories,
  showStatus = true,
  showPriority = true,
  sortOptions,
  children,
}: {
  action: string;
  current: Record<string, string | undefined>;
  departments?: FilterOption[];
  categories?: FilterOption[];
  showStatus?: boolean;
  showPriority?: boolean;
  sortOptions?: FilterOption[];
  children?: React.ReactNode;
}) {
  const hasFilters = Object.entries(current).some(([, v]) => v);

  return (
    <form action={action} method="get" className="card mb-5 flex flex-wrap items-end gap-3 p-4">
      {children}

      {showStatus && (
        <div className="min-w-[150px] flex-1">
          <label htmlFor="status" className="field-label">
            Status
          </label>
          <select id="status" name="status" defaultValue={current.status ?? ""} className="field-input">
            <option value="">Any status</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}

      {showPriority && (
        <div className="min-w-[130px] flex-1">
          <label htmlFor="priority" className="field-label">
            Priority
          </label>
          <select id="priority" name="priority" defaultValue={current.priority ?? ""} className="field-input">
            <option value="">Any priority</option>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}

      {departments && departments.length > 0 && (
        <div className="min-w-[160px] flex-1">
          <label htmlFor="departmentId" className="field-label">
            Department
          </label>
          <select
            id="departmentId"
            name="departmentId"
            defaultValue={current.departmentId ?? ""}
            className="field-input"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {categories && categories.length > 0 && (
        <div className="min-w-[160px] flex-1">
          <label htmlFor="categoryId" className="field-label">
            Category
          </label>
          <select
            id="categoryId"
            name="categoryId"
            defaultValue={current.categoryId ?? ""}
            className="field-input"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {sortOptions && (
        <div className="min-w-[150px] flex-1">
          <label htmlFor="sort" className="field-label">
            Sort by
          </label>
          <select id="sort" name="sort" defaultValue={current.sort ?? ""} className="field-input">
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex gap-2">
        <button type="submit" className="btn-secondary">
          Apply
        </button>
        {hasFilters && (
          <Link href={action} className="btn-secondary">
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}
