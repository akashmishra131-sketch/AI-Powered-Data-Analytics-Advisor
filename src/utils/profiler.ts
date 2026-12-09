import type {
  CategoryCount,
  ColumnProfile,
  CorrelationMatrix,
  CorrelationPair,
  DatasetProfile,
  HistogramBin,
  InferredColumnType,
  NumericStats,
  ParsedSheet,
} from '../types/analytics';

const BOOLEAN_TRUE = new Set(['true', 'yes', 'y', '1', 't']);
const BOOLEAN_FALSE = new Set(['false', 'no', 'n', '0', 'f']);

function parseNumeric(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,%]/g, '').replace(/,/g, '').trim();
    if (cleaned === '') return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function isLikelyDateString(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (trimmed.length < 6 || trimmed.length > 32) return false;
  // Reject pure numbers like "202601" or "123456"
  if (/^\d+(\.\d+)?$/.test(trimmed)) return false;
  // Require date separators like -, /, or :
  if (!/[-/:T]/.test(trimmed)) return false;
  const parsed = Date.parse(trimmed);
  return !Number.isNaN(parsed);
}

function inferType(nonNullValues: (string | number | boolean)[]): InferredColumnType {
  if (nonNullValues.length === 0) return 'empty';

  let numericHits = 0;
  let boolHits = 0;
  let dateHits = 0;

  for (const v of nonNullValues) {
    if (typeof v === 'boolean') {
      boolHits++;
      continue;
    }
    const lower = String(v).trim().toLowerCase();
    if (BOOLEAN_TRUE.has(lower) || BOOLEAN_FALSE.has(lower)) {
      // Only count 0/1 as boolean if there are no other numbers later
      boolHits++;
    }
    if (parseNumeric(v) !== null) {
      numericHits++;
    } else if (isLikelyDateString(v)) {
      dateHits++;
    }
  }

  const total = nonNullValues.length;

  // Check strict boolean (e.g. true/false, yes/no, or exclusively 0/1)
  const allStrictBool = nonNullValues.every((v) => {
    if (typeof v === 'boolean') return true;
    const s = String(v).trim().toLowerCase();
    return BOOLEAN_TRUE.has(s) || BOOLEAN_FALSE.has(s);
  });
  if (allStrictBool) {
    return 'boolean';
  }

  if (numericHits / total >= 0.85) {
    return 'numeric';
  }

  if (dateHits / total >= 0.8) {
    return 'datetime';
  }

  // Distinguish short categorical vs long free-text
  const avgLen =
    nonNullValues.reduce<number>((acc, v) => acc + String(v).length, 0) / Math.max(1, total);
  const uniqueRatio = new Set(nonNullValues.map((v) => String(v))).size / total;

  if (avgLen > 45 && uniqueRatio > 0.6) {
    return 'text';
  }

  return 'categorical';
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function buildHistogram(values: number[], min: number, max: number, binCount = 10): HistogramBin[] {
  if (values.length === 0) return [];
  if (min === max) {
    return [
      {
        label: formatCompactNum(min),
        start: min,
        end: max,
        count: values.length,
      },
    ];
  }

  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);

  for (const v of values) {
    let idx = Math.floor((v - min) / width);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }

  return counts.map((count, idx) => {
    const start = min + idx * width;
    const end = idx === binCount - 1 ? max : min + (idx + 1) * width;
    return {
      label: `${formatCompactNum(start)}–${formatCompactNum(end)}`,
      start,
      end,
      count,
    };
  });
}

export function formatCompactNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return n.toLocaleString();
  if (abs < 1 && abs > 0) return n.toFixed(3);
  return n.toFixed(2);
}

function computeNumericStats(numbers: number[]): NumericStats {
  const sorted = [...numbers].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  let varianceSum = 0;
  let outlierCount = 0;
  for (const v of sorted) {
    const diff = v - mean;
    varianceSum += diff * diff;
    if (iqr > 0 && (v < lowerFence || v > upperFence)) {
      outlierCount++;
    }
  }
  const std = n > 1 ? Math.sqrt(varianceSum / (n - 1)) : 0;
  const outlierPct = n > 0 ? (outlierCount / n) * 100 : 0;

  return {
    min,
    max,
    mean,
    median,
    std,
    q1,
    q3,
    iqr,
    lowerFence,
    upperFence,
    outlierCount,
    outlierPct,
    histogram: buildHistogram(sorted, min, max, Math.min(12, Math.max(5, Math.ceil(Math.sqrt(n))))),
  };
}

function computeTopCategories(values: (string | number | boolean)[]): CategoryCount[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    const key = String(v);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = values.length;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([value, count]) => ({
      value,
      count,
      pct: total > 0 ? (count / total) * 100 : 0,
    }));
}

function pearsonCorrelation(xs: (number | null)[], ys: (number | null)[]): number {
  let n = 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  let sumY2 = 0;

  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x === null || y === null) continue;
    n++;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;
  }

  if (n < 3) return 0;
  const num = n * sumXY - sumX * sumY;
  const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  if (den === 0 || !Number.isFinite(den)) return 0;
  return Math.max(-1, Math.min(1, num / den));
}

export function profileDataset(
  fileName: string,
  fileSizeBytes: number,
  sheet: ParsedSheet
): DatasetProfile {
  const { headers, rows, name: sheetName } = sheet;
  const rowCount = rows.length;
  const columnCount = headers.length;

  // Duplicate row detection
  const rowSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const sig = headers.map((h) => (row[h] === null ? '__NULL__' : String(row[h]))).join('\u0001');
    if (rowSignatures.has(sig)) {
      duplicateRowCount++;
    } else {
      rowSignatures.add(sig);
    }
  }

  const columns: ColumnProfile[] = [];
  const numericVectors = new Map<string, (number | null)[]>();
  let totalMissingCells = 0;
  let totalOutlierCount = 0;
  const constantColumns: string[] = [];
  const highCardinalityColumns: string[] = [];

  for (const colName of headers) {
    const nonNullValues: (string | number | boolean)[] = [];
    let missingCount = 0;

    for (const row of rows) {
      const val = row[colName];
      if (val === null || val === undefined || val === '') {
        missingCount++;
      } else {
        nonNullValues.push(val);
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = nonNullValues.length;
    const missingPct = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;
    const inferredType = inferType(nonNullValues);

    const uniqueSet = new Set(nonNullValues.map((v) => String(v)));
    const uniqueCount = uniqueSet.size;
    const uniquePct = nonNullCount > 0 ? (uniqueCount / nonNullCount) * 100 : 0;

    const isConstant = nonNullCount > 0 && uniqueCount <= 1;
    if (isConstant) {
      constantColumns.push(colName);
    }

    const isHighCardinality =
      (inferredType === 'categorical' || inferredType === 'text') &&
      nonNullCount >= 10 &&
      uniqueCount > 20 &&
      uniqueCount / nonNullCount > 0.7;

    if (isHighCardinality) {
      highCardinalityColumns.push(colName);
    }

    let numericStats: NumericStats | undefined;
    let topCategories: CategoryCount[] | undefined;

    if (inferredType === 'numeric') {
      const vec: (number | null)[] = [];
      const nums: number[] = [];
      for (const row of rows) {
        const parsed = parseNumeric(row[colName]);
        vec.push(parsed);
        if (parsed !== null) nums.push(parsed);
      }
      if (nums.length > 0) {
        numericStats = computeNumericStats(nums);
        totalOutlierCount += numericStats.outlierCount;
      }
      if (!isConstant) {
        numericVectors.set(colName, vec);
      }
    } else if (inferredType !== 'empty') {
      topCategories = computeTopCategories(nonNullValues);
    }

    const sampleValues = Array.from(uniqueSet).slice(0, 4);

    columns.push({
      name: colName,
      inferredType,
      totalCount: rowCount,
      nonNullCount,
      missingCount,
      missingPct,
      uniqueCount,
      uniquePct,
      isConstant,
      isHighCardinality,
      numericStats,
      topCategories,
      sampleValues,
    });
  }

  // Correlation matrix (limit to top 14 non-constant numeric columns so matrix stays legible)
  const numericCols = Array.from(numericVectors.keys()).slice(0, 14);
  const matrix: number[][] = numericCols.map(() => new Array<number>(numericCols.length).fill(0));
  const topPairs: CorrelationPair[] = [];

  for (let i = 0; i < numericCols.length; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < numericCols.length; j++) {
      const r = pearsonCorrelation(
        numericVectors.get(numericCols[i])!,
        numericVectors.get(numericCols[j])!
      );
      const rounded = Number(r.toFixed(3));
      matrix[i][j] = rounded;
      matrix[j][i] = rounded;

      const absR = Math.abs(rounded);
      if (absR >= 0.25) {
        topPairs.push({
          columnA: numericCols[i],
          columnB: numericCols[j],
          r: rounded,
          strength: absR >= 0.7 ? 'strong' : absR >= 0.45 ? 'moderate' : 'weak',
          direction: rounded >= 0 ? 'positive' : 'negative',
        });
      }
    }
  }

  topPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  const totalCells = rowCount * columnCount;
  const completenessPct = totalCells > 0 ? ((totalCells - totalMissingCells) / totalCells) * 100 : 100;

  return {
    fileName,
    fileSizeBytes,
    sheetName,
    rowCount,
    columnCount,
    completenessPct,
    totalMissingCells,
    duplicateRowCount,
    duplicateRowPct: rowCount > 0 ? (duplicateRowCount / rowCount) * 100 : 0,
    constantColumns,
    highCardinalityColumns,
    totalOutlierCount,
    columns,
    correlations: {
      columns: numericCols,
      matrix,
      topPairs: topPairs.slice(0, 12),
    },
    sampleRows: rows.slice(0, 20),
  };
}

export function buildCompactProfilePayload(profile: DatasetProfile) {
  return {
    fileName: profile.fileName,
    sheetName: profile.sheetName,
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    completenessPct: Number(profile.completenessPct.toFixed(2)),
    duplicateRowCount: profile.duplicateRowCount,
    duplicateRowPct: Number(profile.duplicateRowPct.toFixed(2)),
    constantColumns: profile.constantColumns,
    highCardinalityColumns: profile.highCardinalityColumns,
    totalOutlierCount: profile.totalOutlierCount,
    columns: profile.columns.map((c) => ({
      name: c.name,
      type: c.inferredType,
      missingCount: c.missingCount,
      missingPct: Number(c.missingPct.toFixed(2)),
      uniqueCount: c.uniqueCount,
      uniquePct: Number(c.uniquePct.toFixed(2)),
      isConstant: c.isConstant,
      isHighCardinality: c.isHighCardinality,
      numeric: c.numericStats
        ? {
            min: Number(c.numericStats.min.toFixed(4)),
            max: Number(c.numericStats.max.toFixed(4)),
            mean: Number(c.numericStats.mean.toFixed(4)),
            median: Number(c.numericStats.median.toFixed(4)),
            std: Number(c.numericStats.std.toFixed(4)),
            q1: Number(c.numericStats.q1.toFixed(4)),
            q3: Number(c.numericStats.q3.toFixed(4)),
            outlierCount: c.numericStats.outlierCount,
          }
        : undefined,
      topCategories: c.topCategories?.slice(0, 6).map((cat) => ({
        value: cat.value,
        count: cat.count,
        pct: Number(cat.pct.toFixed(1)),
      })),
      sampleValues: c.sampleValues,
    })),
    strongestCorrelations: profile.correlations.topPairs.slice(0, 10),
    sampleRows: profile.sampleRows.slice(0, 20),
  };
}
