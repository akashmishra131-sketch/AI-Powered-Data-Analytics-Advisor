import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ParsedSheet, ParsedWorkbook } from '../types/analytics';

function normalizeHeaders(rawHeaders: unknown[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = String(raw ?? '').trim() || `Column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function normalizeCellValue(val: unknown): string | number | boolean | null {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return val.toISOString().split('T')[0];
  }
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const str = String(val).trim();
  if (
    str === '' ||
    str.toLowerCase() === 'null' ||
    str.toLowerCase() === 'nan' ||
    str.toLowerCase() === 'n/a' ||
    str.toLowerCase() === 'na' ||
    str === '-'
  ) {
    return null;
  }
  return str;
}

export async function parseDatasetFile(file: File): Promise<ParsedWorkbook> {
  if (!file) {
    throw new Error('No file was provided.');
  }

  if (file.size === 0) {
    throw new Error('The uploaded file is empty (0 bytes). Please upload a file containing tabular data.');
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || file.type === 'text/csv';
  const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

  if (!isCsv && !isExcel) {
    throw new Error(
      `Unsupported file format "${file.name}". Please upload a .csv, .xlsx, or .xls file.`
    );
  }

  if (isCsv) {
    return parseCsvFile(file);
  }
  return parseExcelFile(file);
}

function parseCsvFile(file: File): Promise<ParsedWorkbook> {
  return new Promise((resolve, reject) => {
    Papa.parse<unknown[]>(file, {
      header: false,
      skipEmptyLines: 'greedy',
      complete: (results) => {
        if (results.errors && results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(`Unable to parse CSV: ${results.errors[0].message}`));
          return;
        }

        const matrix = results.data;
        if (!matrix || matrix.length === 0) {
          reject(new Error('The CSV file contains no rows.'));
          return;
        }

        if (matrix.length < 2) {
          reject(
            new Error(
              'The CSV file only contains a header row with no data records. Add at least one data row to profile.'
            )
          );
          return;
        }

        const rawHeaders = matrix[0];
        if (!rawHeaders || rawHeaders.length === 0) {
          reject(new Error('Could not detect any columns in the CSV header row.'));
          return;
        }

        const headers = normalizeHeaders(rawHeaders);
        const rows: Record<string, string | number | boolean | null>[] = [];

        for (let r = 1; r < matrix.length; r++) {
          const rowArr = matrix[r];
          if (!rowArr || rowArr.every((c) => c === undefined || c === null || String(c).trim() === '')) {
            continue;
          }
          const rowObj: Record<string, string | number | boolean | null> = {};
          for (let c = 0; c < headers.length; c++) {
            rowObj[headers[c]] = normalizeCellValue(rowArr[c]);
          }
          rows.push(rowObj);
        }

        if (rows.length === 0) {
          reject(new Error('No non-empty data rows were found in this CSV file.'));
          return;
        }

        resolve({
          fileName: file.name,
          fileSizeBytes: file.size,
          fileType: 'csv',
          sheets: [
            {
              name: 'Sheet 1',
              headers,
              rows,
            },
          ],
        });
      },
      error: (err) => {
        reject(new Error(`CSV parsing failed: ${err.message}`));
      },
    });
  });
}

async function parseExcelFile(file: File): Promise<ParsedWorkbook> {
  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      dateNF: 'yyyy-mm-dd',
    });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error('The Excel workbook contains no sheets.');
    }

    const sheets: ParsedSheet[] = [];

    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) continue;

      const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        defval: null,
        blankrows: false,
      });

      if (!matrix || matrix.length < 2) continue;

      const firstNonEmptyIdx = matrix.findIndex(
        (row) => Array.isArray(row) && row.some((cell) => cell !== null && String(cell).trim() !== '')
      );
      if (firstNonEmptyIdx === -1 || firstNonEmptyIdx >= matrix.length - 1) continue;

      const rawHeaders = matrix[firstNonEmptyIdx];
      const headers = normalizeHeaders(rawHeaders);
      const rows: Record<string, string | number | boolean | null>[] = [];

      for (let r = firstNonEmptyIdx + 1; r < matrix.length; r++) {
        const rowArr = matrix[r];
        if (!Array.isArray(rowArr)) continue;
        if (rowArr.every((c) => c === null || c === undefined || String(c).trim() === '')) {
          continue;
        }
        const rowObj: Record<string, string | number | boolean | null> = {};
        for (let c = 0; c < headers.length; c++) {
          rowObj[headers[c]] = normalizeCellValue(rowArr[c]);
        }
        rows.push(rowObj);
      }

      if (rows.length > 0) {
        sheets.push({
          name: sheetName,
          headers,
          rows,
        });
      }
    }

    if (sheets.length === 0) {
      throw new Error(
        'No usable data tables were found in this Excel workbook. Ensure at least one sheet has a header row and data rows.'
      );
    }

    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: 'excel',
      sheets,
    };
  } catch (err) {
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Failed to read the Excel file. Please verify the file is not corrupted or password-protected.');
  }
}

export function buildSampleWorkbook(kind: 'churn' | 'supply_chain' | 'iot'): ParsedWorkbook {
  if (kind === 'churn') {
    const headers = [
      'customer_id',
      'tenure_months',
      'contract_type',
      'monthly_charges',
      'total_charges',
      'support_tickets_90d',
      'avg_weekly_usage_hrs',
      'payment_method',
      'auto_pay',
      'region',
      'currency',
      'churned',
    ];
    const contracts = ['Month-to-Month', 'One Year', 'Two Year'];
    const payments = ['Credit Card', 'Bank Transfer', 'Electronic Check', 'Mailed Check'];
    const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];

    const rows: Record<string, string | number | boolean | null>[] = [];
    for (let i = 1; i <= 180; i++) {
      const contract = contracts[i % 3 === 0 ? 1 : i % 5 === 0 ? 2 : 0];
      const tenure =
        contract === 'Month-to-Month'
          ? ((i * 7) % 24) + 1
          : contract === 'One Year'
            ? ((i * 11) % 48) + 10
            : ((i * 13) % 60) + 24;
      const monthly = Number((35 + ((i * 17) % 85) + (contract === 'Month-to-Month' ? 14 : 0)).toFixed(2));
      const outlierSpike = i === 19 || i === 84 || i === 142 ? 420 : 0;
      const total = i % 19 === 0 ? null : Number((tenure * monthly + (i % 7) * 12).toFixed(2));
      const tickets = contract === 'Month-to-Month' ? (i % 6) + (i % 4 === 0 ? 2 : 0) : i % 3;
      const usage = Number((12.5 + ((i * 5) % 28) - tickets * 1.4).toFixed(1));
      const autoPay = i % 15 === 0 ? null : i % 3 !== 0;
      const churnProb =
        (contract === 'Month-to-Month' ? 0.35 : 0.08) +
        (tickets >= 4 ? 0.35 : 0) +
        (tenure < 6 ? 0.2 : 0);
      const churned = churnProb > 0.45 ? 'Yes' : 'No';

      rows.push({
        customer_id: `CUST-${String(10000 + i)}`,
        tenure_months: tenure,
        contract_type: contract,
        monthly_charges: monthly + outlierSpike,
        total_charges: total,
        support_tickets_90d: tickets,
        avg_weekly_usage_hrs: usage < 0 ? 1.2 : usage,
        payment_method: i % 23 === 0 ? null : payments[i % payments.length],
        auto_pay: autoPay,
        region: regions[i % regions.length],
        currency: 'USD',
        churned,
      });
    }
    // Add 3 duplicate rows intentionally to demonstrate duplicate detection
    rows.push({ ...rows[4] });
    rows.push({ ...rows[12] });
    rows.push({ ...rows[27] });

    return {
      fileName: 'saas_customer_churn_sample.csv',
      fileSizeBytes: 18420,
      fileType: 'csv',
      sheets: [{ name: 'Sheet 1', headers, rows }],
    };
  }

  if (kind === 'supply_chain') {
    const headers = [
      'order_id',
      'order_date',
      'warehouse_hub',
      'shipping_mode',
      'product_category',
      'order_quantity',
      'unit_cost_usd',
      'freight_cost_usd',
      'distance_km',
      'promised_days',
      'actual_delivery_days',
      'late_delivery',
    ];
    const hubs = ['Chicago-Central', 'Rotterdam-EU', 'Singapore-APAC', 'Dallas-South'];
    const modes = ['Ground Freight', 'Air Express', 'Ocean Container', 'Rail'];
    const cats = ['Industrial Valves', 'Precision Sensors', 'Packaging Film', 'Power Modules'];

    const rows: Record<string, string | number | boolean | null>[] = [];
    for (let i = 1; i <= 150; i++) {
      const month = String(((i - 1) % 12) + 1).padStart(2, '0');
      const day = String(((i * 3) % 27) + 1).padStart(2, '0');
      const mode = modes[i % modes.length];
      const dist = mode === 'Air Express' ? 1800 + (i * 41) % 3500 : 250 + (i * 37) % 2400;
      const qty = 10 + ((i * 9) % 190);
      const unitCost = Number((18 + ((i * 13) % 140)).toFixed(2));
      const freight =
        i % 14 === 0
          ? null
          : Number(((dist * 0.14 + qty * 0.85) * (mode === 'Air Express' ? 2.4 : 1)).toFixed(2));
      const promised = mode === 'Air Express' ? 3 : mode === 'Ocean Container' ? 18 : 6;
      const delay = i % 5 === 0 ? 3 : i % 11 === 0 ? 7 : i % 2 === 0 ? 0 : -1;
      const actual = Math.max(1, promised + delay);

      rows.push({
        order_id: `ORD-${2026000 + i}`,
        order_date: `2026-${month}-${day}`,
        warehouse_hub: hubs[i % hubs.length],
        shipping_mode: mode,
        product_category: i % 21 === 0 ? null : cats[i % cats.length],
        order_quantity: i === 45 || i === 112 ? qty * 11 : qty,
        unit_cost_usd: unitCost,
        freight_cost_usd: freight,
        distance_km: dist,
        promised_days: promised,
        actual_delivery_days: actual,
        late_delivery: actual > promised ? 'Late' : 'On Time',
      });
    }

    return {
      fileName: 'global_supply_chain_orders.xlsx',
      fileSizeBytes: 24910,
      fileType: 'excel',
      sheets: [{ name: 'Orders_2026', headers, rows }],
    };
  }

  // IoT Telemetry sample
  const headers = [
    'timestamp',
    'turbine_unit',
    'ambient_temp_c',
    'bearing_temp_c',
    'vibration_mm_s',
    'rpm',
    'power_output_kw',
    'oil_pressure_psi',
    'firmware_version',
    'fault_flag',
  ];
  const units = ['TRB-A01', 'TRB-A02', 'TRB-B04', 'TRB-C09'];
  const rows: Record<string, string | number | boolean | null>[] = [];
  for (let i = 1; i <= 160; i++) {
    const day = String(((i - 1) % 28) + 1).padStart(2, '0');
    const hour = String((i * 2) % 24).padStart(2, '0');
    const isAnomaly = i === 22 || i === 59 || i === 103 || i === 138;
    const ambient = Number((18 + Math.sin(i / 8) * 6).toFixed(1));
    const rpm = isAnomaly ? 1980 : Math.round(1450 + Math.cos(i / 6) * 95);
    const bearingTemp = Number((ambient + 34 + (rpm - 1400) * 0.03 + (isAnomaly ? 29 : 0)).toFixed(1));
    const vibration = Number((1.4 + (rpm - 1400) * 0.003 + (isAnomaly ? 5.8 : (i % 5) * 0.15)).toFixed(2));
    const power = Number((420 + (rpm - 1350) * 1.15 - (isAnomaly ? 110 : 0)).toFixed(1));
    const oil = i % 18 === 0 ? null : Number((58 - (isAnomaly ? 22 : (i % 4) * 1.2)).toFixed(1));

    rows.push({
      timestamp: `2026-11-${day} ${hour}:00`,
      turbine_unit: units[i % units.length],
      ambient_temp_c: ambient,
      bearing_temp_c: bearingTemp,
      vibration_mm_s: vibration,
      rpm,
      power_output_kw: power,
      oil_pressure_psi: oil,
      firmware_version: 'v4.2.1',
      fault_flag: isAnomaly || bearingTemp > 75 ? 'Fault' : 'Normal',
    });
  }

  return {
    fileName: 'turbine_sensor_telemetry.csv',
    fileSizeBytes: 16240,
    fileType: 'csv',
    sheets: [{ name: 'Sheet 1', headers, rows }],
  };
}
