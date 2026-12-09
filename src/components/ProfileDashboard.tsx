import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react';
import type { DatasetProfile, InferredColumnType } from '../types/analytics';
import { formatCompactNum } from '../utils/profiler';
import { CorrelationSection } from './CorrelationSection';
import { DistributionChart } from './DistributionChart';
import { MissingValuesChart } from './MissingValuesChart';

interface ProfileDashboardProps {
  profile: DatasetProfile;
}

export function ProfileDashboard({ profile }: ProfileDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | InferredColumnType>('all');

  const filteredColumns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profile.columns.filter((c) => {
      const matchesQuery = !q || c.name.toLowerCase().includes(q);
      const matchesType = typeFilter === 'all' || c.inferredType === typeFilter;
      return matchesQuery && matchesType;
    });
  }, [profile.columns, searchQuery, typeFilter]);

  const availableTypes = useMemo(() => {
    const set = new Set<InferredColumnType>();
    profile.columns.forEach((c) => set.add(c.inferredType));
    return Array.from(set);
  }, [profile.columns]);

  const hasQualityFlags =
    profile.duplicateRowCount > 0 ||
    profile.constantColumns.length > 0 ||
    profile.highCardinalityColumns.length > 0 ||
    profile.totalOutlierCount > 0;

  return (
    <div className="space-y-6">
      {/* KPI Overview Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Rows</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {profile.rowCount.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Columns</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {profile.columnCount.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Completeness</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {profile.completenessPct.toFixed(1)}%
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Duplicate Rows</div>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              profile.duplicateRowCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {profile.duplicateRowCount.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Constant / High-Card</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {profile.constantColumns.length} / {profile.highCardinalityColumns.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">IQR Outliers</div>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              profile.totalOutlierCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {profile.totalOutlierCount.toLocaleString()}
          </div>
        </div>
      </section>

      {/* Structural & Quality Diagnostics */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            {hasQualityFlags ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <h3 className="text-base font-semibold text-slate-900">
              Automated Data Quality Screening
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {profile.totalMissingCells.toLocaleString()} missing cells total
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pt-4 text-xs">
          <div>
            <div className="font-semibold text-slate-800">Duplicate Records</div>
            <p className="text-slate-600 mt-1">
              {profile.duplicateRowCount > 0
                ? `${profile.duplicateRowCount.toLocaleString()} exact duplicate rows detected (${profile.duplicateRowPct.toFixed(1)}% of dataset).`
                : 'No exact duplicate rows detected.'}
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-800">Constant Columns</div>
            <p className="text-slate-600 mt-1">
              {profile.constantColumns.length > 0
                ? profile.constantColumns.join(', ')
                : 'None — all columns vary across rows.'}
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-800">High-Cardinality Columns</div>
            <p className="text-slate-600 mt-1">
              {profile.highCardinalityColumns.length > 0
                ? profile.highCardinalityColumns.join(', ')
                : 'None detected above 70% uniqueness threshold.'}
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-800">Outlier Cells (1.5 × IQR)</div>
            <p className="text-slate-600 mt-1">
              {profile.totalOutlierCount > 0
                ? `${profile.totalOutlierCount.toLocaleString()} values fall outside 1.5×IQR fences across numeric features.`
                : 'No extreme IQR outliers detected in numeric columns.'}
            </p>
          </div>
        </div>
      </section>

      {/* Two-Column Visual Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <MissingValuesChart columns={profile.columns} rowCount={profile.rowCount} />
        <DistributionChart columns={profile.columns} />
      </div>

      {/* Correlation Summary */}
      <CorrelationSection correlations={profile.correlations} />

      {/* Detailed Column Statistics Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Column Profile & Statistics</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every column with inferred type, missingness, cardinality, numeric dispersion, and top categories.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter columns..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({profile.columns.length})
              </button>
              {availableTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    typeFilter === t
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 whitespace-nowrap">Column</th>
                <th className="py-3 px-4 whitespace-nowrap">Type</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Missing</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Unique</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Min / Max</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Mean / Std</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Outliers (IQR)</th>
                <th className="py-3 px-4 whitespace-nowrap">Top Categories / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredColumns.map((col) => (
                <tr key={col.name} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    <div>{col.name}</div>
                    {(col.isConstant || col.isHighCardinality) && (
                      <div className="text-[11px] font-normal text-amber-700 mt-0.5">
                        {col.isConstant ? 'Constant value' : 'High cardinality'}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-700 capitalize whitespace-nowrap">
                    {col.inferredType}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      col.missingPct >= 20
                        ? 'text-red-700 font-medium'
                        : col.missingCount > 0
                          ? 'text-amber-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {col.missingCount.toLocaleString()} ({col.missingPct.toFixed(1)}%)
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {col.uniqueCount.toLocaleString()} ({col.uniquePct.toFixed(0)}%)
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {col.numericStats
                      ? `${formatCompactNum(col.numericStats.min)} / ${formatCompactNum(
                          col.numericStats.max
                        )}`
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {col.numericStats
                      ? `${formatCompactNum(col.numericStats.mean)} / ${formatCompactNum(
                          col.numericStats.std
                        )}`
                      : '—'}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      col.numericStats && col.numericStats.outlierCount > 0
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-500'
                    }`}
                  >
                    {col.numericStats ? col.numericStats.outlierCount.toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-600 max-w-xs">
                    {col.topCategories && col.topCategories.length > 0 ? (
                      <span className="line-clamp-2">
                        {col.topCategories
                          .slice(0, 3)
                          .map((cat) => `${cat.value} (${cat.pct.toFixed(0)}%)`)
                          .join(' · ')}
                      </span>
                    ) : col.numericStats ? (
                      <span className="font-mono tabular-nums text-slate-500">
                        Median {formatCompactNum(col.numericStats.median)} · IQR{' '}
                        {formatCompactNum(col.numericStats.iqr)}
                      </span>
                    ) : (
                      'All values missing'
                    )}
                  </td>
                </tr>
              ))}
              {filteredColumns.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No columns match your search or type filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sample Rows Preview */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex items-baseline justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Sample Data Preview</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              First {profile.sampleRows.length} rows inspected locally (and sent alongside the profile summary when requesting AI recommendations).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              <tr>
                <th className="py-2.5 px-3 font-mono text-slate-400 font-medium">#</th>
                {profile.columns.map((c) => (
                  <th key={c.name} className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profile.sampleRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-400">{idx + 1}</td>
                  {profile.columns.map((c) => {
                    const val = row[c.name];
                    const isNull = val === null || val === undefined || val === '';
                    return (
                      <td
                        key={c.name}
                        className={`py-2 px-3 whitespace-nowrap max-w-[220px] truncate font-mono tabular-nums ${
                          isNull ? 'text-rose-500 italic' : 'text-slate-700'
                        }`}
                        title={isNull ? 'null' : String(val)}
                      >
                        {isNull ? 'null' : String(val)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
