import { useRef, useState } from 'react';
import { AlertCircle, FileSpreadsheet, Upload } from 'lucide-react';

interface UploadZoneProps {
  onFileSelected: (file: File) => void;
  onLoadSample: (kind: 'churn' | 'supply_chain' | 'iot') => void;
  isParsing: boolean;
  error: string | null;
  compact?: boolean;
}

export function UploadZone({
  onFileSelected,
  onLoadSample,
  isParsing,
  error,
  compact = false,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <div className={compact ? 'w-full' : 'max-w-4xl mx-auto py-8'}>
      {!compact && (
        <div className="mb-8">
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900"
            style={{ textWrap: 'balance' }}
          >
            Profile tabular data locally and generate tailored ML strategies
          </h1>
          <p className="text-base text-slate-600 mt-3 max-w-2xl leading-relaxed">
            Drop any CSV or Excel workbook to compute column statistics, outlier checks, missingness charts, and correlations in your browser—then request structured algorithm recommendations from Gemini.
          </p>
        </div>
      )}

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Upload CSV or Excel dataset"
        className={`relative border-2 border-dashed rounded-xl transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
          isDragging
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/50'
        } ${compact ? 'p-6' : 'p-10 sm:p-12'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.tsv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          onChange={handleInputChange}
          className="hidden"
        />

        <div className="flex flex-col items-center text-center">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors ${
              isDragging ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {isParsing ? (
              <div className="w-5 h-5 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin" />
            ) : (
              <Upload className="w-5 h-5" />
            )}
          </div>

          <p className="text-sm font-semibold text-slate-900">
            {isParsing
              ? 'Parsing and profiling dataset...'
              : isDragging
                ? 'Drop your file to start profiling'
                : 'Drag and drop a CSV or Excel file here, or click to browse'}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Supports .csv, .xlsx, and .xls · Parsed 100% client-side · Only summary stats + 20 sample rows are sent for AI advice
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-red-900">Unable to load dataset</div>
            <p className="mt-0.5 leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {!compact && (
        <div className="mt-8 pt-6 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-700 mb-3">
            Or explore immediately with a built-in sample dataset
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => onLoadSample('churn')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-4 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                  SaaS Customer Churn
                </span>
                <FileSpreadsheet className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0" />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                183 rows · 12 columns · Includes missingness, duplicates, constant column, and IQR outliers
              </p>
            </button>

            <button
              type="button"
              onClick={() => onLoadSample('supply_chain')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-4 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Supply Chain Logistics
                </span>
                <FileSpreadsheet className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0" />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                150 rows · 12 columns · Dates, freight costs, distances, and delivery SLA classification
              </p>
            </button>

            <button
              type="button"
              onClick={() => onLoadSample('iot')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-4 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Turbine Sensor Telemetry
                </span>
                <FileSpreadsheet className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0" />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                160 rows · 10 columns · Time-stamped vibration, thermal spikes, and fault anomalies
              </p>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
