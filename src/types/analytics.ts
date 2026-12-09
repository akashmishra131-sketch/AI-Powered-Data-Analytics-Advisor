export type InferredColumnType =
  | 'numeric'
  | 'categorical'
  | 'datetime'
  | 'boolean'
  | 'text'
  | 'empty';

export interface CategoryCount {
  value: string;
  count: number;
  pct: number;
}

export interface HistogramBin {
  label: string;
  start: number;
  end: number;
  count: number;
}

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  std: number;
  q1: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  outlierCount: number;
  outlierPct: number;
  histogram: HistogramBin[];
}

export interface ColumnProfile {
  name: string;
  inferredType: InferredColumnType;
  totalCount: number;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  uniquePct: number;
  isConstant: boolean;
  isHighCardinality: boolean;
  numericStats?: NumericStats;
  topCategories?: CategoryCount[];
  sampleValues: string[];
}

export interface CorrelationPair {
  columnA: string;
  columnB: string;
  r: number;
  strength: 'strong' | 'moderate' | 'weak';
  direction: 'positive' | 'negative';
}

export interface CorrelationMatrix {
  columns: string[];
  matrix: number[][];
  topPairs: CorrelationPair[];
}

export interface DatasetProfile {
  fileName: string;
  fileSizeBytes: number;
  sheetName?: string;
  rowCount: number;
  columnCount: number;
  completenessPct: number;
  totalMissingCells: number;
  duplicateRowCount: number;
  duplicateRowPct: number;
  constantColumns: string[];
  highCardinalityColumns: string[];
  totalOutlierCount: number;
  columns: ColumnProfile[];
  correlations: CorrelationMatrix;
  sampleRows: Record<string, string | number | boolean | null>[];
}

export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: Record<string, string | number | boolean | null>[];
}

export interface ParsedWorkbook {
  fileName: string;
  fileSizeBytes: number;
  fileType: 'csv' | 'excel';
  sheets: ParsedSheet[];
}

export interface DataQualityIssue {
  columnName: string;
  severity: 'high' | 'medium' | 'low';
  issue: string;
  preprocessingSteps: string[];
}

export interface RankedAlgorithm {
  name: string;
  suitabilityScore: number;
  reasoning: string;
  keyHyperparametersOrNotes: string;
}

export interface AnalyticalObjective {
  title: string;
  problemType: string;
  targetVariable: string;
  inputFeatures: string[];
  objectiveDescription: string;
  rankedAlgorithms: RankedAlgorithm[];
  bestAlgorithm: {
    name: string;
    justification: string;
    evaluationMetrics: string[];
  };
}

export interface StatisticalTechnique {
  technique: string;
  purpose: string;
  applicableColumns: string[];
}

export interface AIRecommendations {
  datasetOverview: {
    domainGuess: string;
    granularity: string;
    summary: string;
    keyObservations: string[];
  };
  dataQualityIssues: DataQualityIssue[];
  analyticalObjectives: AnalyticalObjective[];
  statisticalTechniques: StatisticalTechnique[];
  businessImpact: {
    applications: string[];
    expectedOutcomes: string[];
    limitationsAndRisks: string[];
  };
}

export interface SavedAnalysisRecord {
  id: string;
  ownerId: string;
  title: string;
  fileName: string;
  sheetName?: string;
  domainGuess?: string;
  rowCount: number;
  columnCount: number;
  completenessPct: number;
  hasRecommendations: boolean;
  profile: DatasetProfile;
  recommendations: AIRecommendations | null;
  createdAtMs: number;
  updatedAtMs: number;
}
