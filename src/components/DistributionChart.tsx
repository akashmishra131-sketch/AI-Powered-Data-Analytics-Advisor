import { useEffect, useState } from 'react';
import type { ColumnProfile } from '../types/analytics';
import { formatCompactNum } from '../utils/profiler';

interface DistributionChartProps {
  columns: ColumnProfile[];
}

export function DistributionChart({ columns }: DistributionChartProps) {
  const defaultCol =
    columns.find((c) => c.inferredType === 'numeric' && !c.isConstant)?.name ??
    columns.find((c) => c.inferredType !== 'empty')?.name ??
    columns[0]?.name ??
    '';

  const [selectedName, setSelectedName] = useState<string>(defaultCol);
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);

  useEffect(() => {
    if (!columns.some((c) => c.name === selectedName)) {
      setSelectedName(defaultCol);
    }
  }, [columns, selectedName, defaultCol]);

  const col = columns.find((c) => c.name === selectedName) ?? columns[0];

  if (!col) {
    return null;
  }

  const histogram = col.numericStats?.histogram ?? [];
  const categories = col.topCategories ?? [];
  const maxHistCount = histogram.reduce((m, b) => Math.max(m, b.count), 0);
  const maxCatCount = categories.reduce((m, c) => Math.max(m, c.count), 0);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Column Distribution</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {col.inferredType} · {col.uniqueCount.toLocaleString()} unique ·{' '}
            {col.nonNullCount.toLocaleString()} non-null
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span className="sr-only">Select column</span>
          <select
            value={col.name}
            onChange={(e) => {
              setSelectedName(e.target.value);
              setHoveredBin(null);
            }}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 max-w-[220px]"
          >
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.inferredType})
              </option>
            ))}
          </select>
        </label>
      </div>

      {col.inferredType === 'empty' ? (
        <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-500">
          This column contains only missing values.
        </div>
      ) : col.inferredType === 'numeric' && col.numericStats ? (
        <div className="mt-4 flex-1 flex flex-col justify-between">
          {/* Histogram SVG / Flex Bars */}
          <div className="relative pt-6 pb-2">
            {hoveredBin !== null && histogram[hoveredBin] && (
              <div className="absolute top-0 right-0 text-xs font-mono tabular-nums text-slate-700 bg-slate-100 px-2.5 py-1 rounded">
                Range {histogram[hoveredBin].label}: {histogram[hoveredBin].count.toLocaleString()} rows
              </div>
            )}
            <div className="h-44 flex items-end gap-1.5 border-b border-slate-200 pb-1">
              {histogram.map((bin, idx) => {
                const heightPct = maxHistCount > 0 ? (bin.count / maxHistCount) * 100 : 0;
                const isHovered = hoveredBin === idx;
                return (
                  <div
                    key={`${bin.label}-${idx}`}
                    className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                    onMouseEnter={() => setHoveredBin(idx)}
                    onMouseLeave={() => setHoveredBin(null)}
                  >
                    <div
                      className={`w-full rounded-t-sm transition-colors duration-150 ${
                        isHovered ? 'bg-blue-700' : 'bg-blue-600/85'
                      }`}
                      style={{
                        height: `${bin.count > 0 ? Math.max(4, heightPct) : 0}%`,
                      }}
                      title={`${bin.label}: ${bin.count} rows`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 mt-1.5">
              <span>{formatCompactNum(col.numericStats.min)}</span>
              <span>Median {formatCompactNum(col.numericStats.median)}</span>
              <span>{formatCompactNum(col.numericStats.max)}</span>
            </div>
          </div>

          {/* Numeric Summary Strip */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-4 mt-3 border-t border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Mean</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCompactNum(col.numericStats.mean)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Std Dev</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCompactNum(col.numericStats.std)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Q1 (25%)</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCompactNum(col.numericStats.q1)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Q3 (75%)</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCompactNum(col.numericStats.q3)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">IQR</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatCompactNum(col.numericStats.iqr)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">IQR Outliers</div>
              <div
                className={`font-mono tabular-nums font-medium mt-0.5 ${
                  col.numericStats.outlierCount > 0 ? 'text-amber-700' : 'text-slate-900'
                }`}
              >
                {col.numericStats.outlierCount.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {categories.map((cat) => {
            const widthPct = maxCatCount > 0 ? (cat.count / maxCatCount) * 100 : 0;
            return (
              <div key={cat.value}>
                <div className="flex items-center justify-between text-xs mb-1 gap-3">
                  <span className="text-slate-800 font-medium truncate max-w-[65%]" title={cat.value}>
                    {cat.value}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                    {cat.count.toLocaleString()} ({cat.pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-slate-700 transition-all duration-200"
                    style={{ width: `${Math.max(2, widthPct)}%` }}
                  />
                </div>
              </div>
            );
          })}
          {col.uniqueCount > categories.length && (
            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              Showing top {categories.length} of {col.uniqueCount.toLocaleString()} unique values.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
