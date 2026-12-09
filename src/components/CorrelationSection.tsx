import type { CorrelationMatrix } from '../types/analytics';

interface CorrelationSectionProps {
  correlations: CorrelationMatrix;
}

function getCorrelationCellStyle(r: number, isDiagonal: boolean): string {
  if (isDiagonal) return 'bg-slate-100 text-slate-500';
  const abs = Math.abs(r);
  if (r > 0) {
    if (abs >= 0.7) return 'bg-blue-700 text-white';
    if (abs >= 0.45) return 'bg-blue-200 text-blue-950';
    if (abs >= 0.2) return 'bg-blue-50 text-blue-900';
    return 'bg-white text-slate-500';
  } else {
    if (abs >= 0.7) return 'bg-rose-700 text-white';
    if (abs >= 0.45) return 'bg-rose-200 text-rose-950';
    if (abs >= 0.2) return 'bg-rose-50 text-rose-900';
    return 'bg-white text-slate-500';
  }
}

export function CorrelationSection({ correlations }: CorrelationSectionProps) {
  const { columns, matrix, topPairs } = correlations;

  if (columns.length < 2) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-900">Correlation Summary</h3>
        <p className="text-xs text-slate-500 mt-1">
          At least two non-constant numeric columns are required to compute Pearson correlations.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Numeric Correlation Summary</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pairwise Pearson correlation coefficients across {columns.length} numeric columns (blue = positive, rose = negative).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 mt-5">
        {/* Matrix Heatmap */}
        <div className="xl:col-span-7 overflow-x-auto">
          <table className="border-collapse text-xs w-full">
            <thead>
              <tr>
                <th className="p-1.5 text-left font-medium text-slate-500 min-w-[110px]" />
                {columns.map((col) => (
                  <th
                    key={col}
                    className="p-1.5 font-medium text-slate-700 text-center max-w-[78px] truncate"
                    title={col}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {columns.map((rowCol, i) => (
                <tr key={rowCol} className="border-t border-slate-100">
                  <th
                    className="p-1.5 text-left font-medium text-slate-700 max-w-[140px] truncate"
                    title={rowCol}
                  >
                    {rowCol}
                  </th>
                  {columns.map((colName, j) => {
                    const val = matrix[i][j];
                    const isDiag = i === j;
                    return (
                      <td
                        key={`${rowCol}-${colName}`}
                        className={`p-1.5 text-center font-mono tabular-nums border border-white ${getCorrelationCellStyle(
                          val,
                          isDiag
                        )}`}
                        title={`${rowCol} vs ${colName}: r = ${val.toFixed(2)}`}
                      >
                        {val.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Top Correlated Pairs */}
        <div className="xl:col-span-5">
          <h4 className="text-sm font-semibold text-slate-900 mb-3">Notable Pairwise Relationships</h4>
          {topPairs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 border-t border-slate-100">
              No numeric feature pairs exhibit |r| ≥ 0.25. Numeric features appear largely linearly independent.
            </p>
          ) : (
            <div className="border-t border-slate-200 divide-y divide-slate-100">
              {topPairs.slice(0, 8).map((pair) => (
                <div
                  key={`${pair.columnA}-${pair.columnB}`}
                  className="py-2.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">
                      {pair.columnA} <span className="text-slate-400">×</span> {pair.columnB}
                    </div>
                    <div className="text-slate-500 capitalize">
                      {pair.strength} {pair.direction}
                    </div>
                  </div>
                  <div
                    className={`font-mono tabular-nums font-semibold shrink-0 ${
                      pair.r >= 0 ? 'text-blue-700' : 'text-rose-700'
                    }`}
                  >
                    {pair.r >= 0 ? `+${pair.r.toFixed(3)}` : pair.r.toFixed(3)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
