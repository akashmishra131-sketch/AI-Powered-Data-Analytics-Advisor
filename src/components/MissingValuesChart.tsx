import { useState } from 'react';
import type { ColumnProfile } from '../types/analytics';

interface MissingValuesChartProps {
  columns: ColumnProfile[];
  rowCount: number;
}

export function MissingValuesChart({ columns, rowCount }: MissingValuesChartProps) {
  const [showAll, setShowAll] = useState(false);

  const columnsWithMissing = columns
    .filter((c) => c.missingCount > 0)
    .sort((a, b) => b.missingPct - a.missingPct);

  const displayCols = showAll
    ? [...columns].sort((a, b) => b.missingPct - a.missingPct)
    : columnsWithMissing.slice(0, 10);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Missing Values by Column</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {columnsWithMissing.length === 0
              ? `All ${columns.length} columns are 100% populated across ${rowCount.toLocaleString()} rows.`
              : `${columnsWithMissing.length} of ${columns.length} columns contain missing cells.`}
          </p>
        </div>
        {columns.length > 0 && columnsWithMissing.length > 0 && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAll ? 'Missing only' : `Show all (${columns.length})`}
          </button>
        )}
      </div>

      {columnsWithMissing.length === 0 && !showAll ? (
        <div className="flex-1 flex flex-col justify-center py-8">
          <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
            <span className="font-medium text-emerald-700">Complete Dataset</span>
            <span className="font-mono tabular-nums text-slate-700">0 missing cells (0.0%)</span>
          </div>
          <div className="h-3 w-full bg-emerald-50 border border-emerald-200 rounded-sm overflow-hidden">
            <div className="h-full w-full bg-emerald-600" />
          </div>
          <p className="text-xs text-slate-500 mt-3">
            No imputation is required for missingness across the {columns.length} profiled columns.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3 max-h-80 overflow-y-auto pr-1">
          {displayCols.map((col) => {
            const pct = col.missingPct;
            const barColor =
              pct >= 30 ? 'bg-red-600' : pct >= 5 ? 'bg-amber-500' : pct > 0 ? 'bg-blue-600' : 'bg-slate-200';
            return (
              <div key={col.name} className="group">
                <div className="flex items-center justify-between text-xs mb-1 gap-3">
                  <span
                    className="font-medium text-slate-800 truncate max-w-[60%]"
                    title={col.name}
                  >
                    {col.name}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                    {col.missingCount.toLocaleString()} ({pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${barColor}`}
                    style={{ width: `${Math.max(pct > 0 ? 2 : 0, Math.min(100, pct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
