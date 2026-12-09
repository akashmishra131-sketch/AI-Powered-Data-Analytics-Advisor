import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Info,
  RefreshCw,
} from 'lucide-react';
import type { AIRecommendations, DatasetProfile } from '../types/analytics';

interface RecommendationsDashboardProps {
  profile: DatasetProfile;
  recommendations: AIRecommendations | null;
  isLoading: boolean;
  error: string | null;
  onGenerate: () => void;
}

export function RecommendationsDashboard({
  profile,
  recommendations,
  isLoading,
  error,
  onGenerate,
}: RecommendationsDashboardProps) {
  const [selectedObjectiveIdx, setSelectedObjectiveIdx] = useState(0);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Generating AI Analytics Strategy
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sending profile summary ({profile.columnCount} columns) and {profile.sampleRows.length} sample rows to Gemini...
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 animate-pulse">
          <div className="h-5 w-48 bg-slate-200 rounded" />
          <div className="h-4 w-full bg-slate-100 rounded" />
          <div className="h-4 w-5/6 bg-slate-100 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
            <div className="h-24 bg-slate-100 rounded-lg" />
            <div className="h-24 bg-slate-100 rounded-lg" />
            <div className="h-24 bg-slate-100 rounded-lg" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse">
          <div className="h-5 w-64 bg-slate-200 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="bg-white border border-red-200 rounded-xl p-8 max-w-2xl mx-auto my-8"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-base font-semibold text-slate-900">
              Could not generate AI recommendations
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{error}</p>
            <div className="mt-5">
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Analysis
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!recommendations) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto my-8">
        <h3 className="text-lg font-semibold text-slate-900">
          Ready for AI Analytics Recommendations
        </h3>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Your dataset <span className="font-mono text-slate-800">{profile.fileName}</span> has been profiled locally ({profile.rowCount.toLocaleString()} rows, {profile.columnCount} columns). Click below to send only the computed statistical summary and {profile.sampleRows.length} sample rows to Gemini for domain detection, preprocessing guidance, ML algorithm rankings, and statistical testing recommendations.
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={onGenerate}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
          >
            Get AI Recommendations
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const {
    datasetOverview,
    dataQualityIssues,
    analyticalObjectives,
    statisticalTechniques,
    businessImpact,
  } = recommendations;

  const filteredIssues = dataQualityIssues.filter((issue) => {
    if (severityFilter === 'all') return true;
    return issue.severity?.toLowerCase() === severityFilter;
  });

  const safeObjectiveIdx =
    selectedObjectiveIdx < analyticalObjectives.length ? selectedObjectiveIdx : 0;
  const activeObjective = analyticalObjectives[safeObjectiveIdx];

  return (
    <div className="space-y-8">
      {/* 01. Dataset Overview & Domain Guess */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="text-xs font-medium text-blue-700">01. Dataset Overview & Domain</div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              {datasetOverview.domainGuess}
            </h2>
          </div>
          <div className="text-xs text-slate-600">
            Row granularity: <span className="font-medium text-slate-900">{datasetOverview.granularity}</span>
          </div>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed mt-4">{datasetOverview.summary}</p>

        {datasetOverview.keyObservations.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-800 mb-3">Key Structural Observations</h3>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5 text-sm text-slate-700">
              {datasetOverview.keyObservations.map((obs, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-blue-600 font-semibold mt-0.5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="leading-relaxed">{obs}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 02. Data Quality Issues & Preprocessing Steps */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-blue-700">02. Data Hygiene & Feature Engineering</div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Data Quality Issues & Preprocessing Plan
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'high', 'medium', 'low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  severityFilter === sev
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No data quality issues matching severity "{severityFilter}".
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6 whitespace-nowrap">Column / Scope</th>
                  <th className="py-3 px-4 whitespace-nowrap">Severity</th>
                  <th className="py-3 px-4">Observed Issue</th>
                  <th className="py-3 px-6">Recommended Preprocessing Steps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIssues.map((item, idx) => {
                  const sev = item.severity?.toLowerCase() ?? 'medium';
                  return (
                    <tr key={`${item.columnName}-${idx}`} className="align-top hover:bg-slate-50/70">
                      <td className="py-4 px-6 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {item.columnName}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize ${
                            sev === 'high'
                              ? 'text-red-700'
                              : sev === 'medium'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {sev === 'high' ? (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          ) : sev === 'medium' ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Info className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {sev}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-slate-700 text-xs leading-relaxed max-w-sm">
                        {item.issue}
                      </td>
                      <td className="py-4 px-6 text-slate-700 text-xs leading-relaxed">
                        <ul className="space-y-1.5">
                          {item.preprocessingSteps.map((step, sIdx) => (
                            <li key={sIdx} className="flex items-start gap-2">
                              <span className="text-slate-400 select-none">•</span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 03. Analytical Objectives & Ranked ML Algorithms */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <div className="text-xs font-medium text-blue-700">03. Modeling & Algorithm Selection</div>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Analytical Objectives & Ranked ML Algorithms
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Select an analytical objective below to inspect its target variable, feature set, single best algorithm recommendation, and ranked alternatives.
          </p>

          {analyticalObjectives.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-5 p-1 bg-slate-100 rounded-lg w-fit max-w-full">
              {analyticalObjectives.map((obj, idx) => (
                <button
                  key={`${obj.title}-${idx}`}
                  type="button"
                  onClick={() => setSelectedObjectiveIdx(idx)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[260px] truncate ${
                    safeObjectiveIdx === idx
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title={obj.title}
                >
                  {idx + 1}. {obj.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeObjective && (
          <div className="p-6 sm:p-8 space-y-6">
            {/* Objective Header & Metadata */}
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="font-semibold text-blue-700">{activeObjective.problemType}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Target:{' '}
                  <span className="font-mono font-medium text-slate-900">
                    {activeObjective.targetVariable}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeObjective.inputFeatures.length} input features selected</span>
              </div>

              <h3 className="text-lg font-bold text-slate-900 mt-2">{activeObjective.title}</h3>
              <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                {activeObjective.objectiveDescription}
              </p>

              <div className="mt-4 pt-4 border-t border-slate-100 text-xs">
                <span className="font-semibold text-slate-700">Input Features: </span>
                <span className="font-mono text-slate-600">
                  {activeObjective.inputFeatures.join(', ')}
                </span>
              </div>
            </div>

            {/* Single Best Algorithm Spotlight */}
            <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-blue-800">
                  <Award className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-semibold">Single Best Algorithm for This Objective</span>
                </div>
                <span className="text-xs font-mono text-blue-800">
                  Metrics: {activeObjective.bestAlgorithm.evaluationMetrics.join(' · ')}
                </span>
              </div>

              <div className="text-lg font-bold text-slate-900 mt-2">
                {activeObjective.bestAlgorithm.name}
              </div>
              <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                {activeObjective.bestAlgorithm.justification}
              </p>
            </div>

            {/* Ranked Algorithms Table */}
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">
                Ranked Algorithm Candidates
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4 w-12">Rank</th>
                      <th className="py-3 px-4 whitespace-nowrap">Algorithm</th>
                      <th className="py-3 px-4 w-44 whitespace-nowrap">Suitability Score</th>
                      <th className="py-3 px-4">Reasoning</th>
                      <th className="py-3 px-4">Modeling Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...activeObjective.rankedAlgorithms]
                      .sort((a, b) => b.suitabilityScore - a.suitabilityScore)
                      .map((algo, idx) => (
                        <tr key={`${algo.name}-${idx}`} className="align-top hover:bg-slate-50/70">
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 font-semibold">
                            #{idx + 1}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                            {algo.name}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono tabular-nums font-semibold text-slate-900 w-9">
                                {algo.suitabilityScore}/100
                              </span>
                              <div className="flex-1 h-2 bg-slate-100 rounded-sm overflow-hidden min-w-[64px]">
                                <div
                                  className={`h-full ${
                                    idx === 0 ? 'bg-blue-600' : 'bg-slate-500'
                                  }`}
                                  style={{
                                    width: `${Math.max(5, Math.min(100, algo.suitabilityScore))}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 leading-relaxed">
                            {algo.reasoning}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 leading-relaxed">
                            {algo.keyHyperparametersOrNotes}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 04. Relevant Statistical & Analytical Techniques */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <div className="text-xs font-medium text-blue-700">04. Statistical Validation & EDA</div>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Recommended Statistical & Analytical Techniques
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-6 whitespace-nowrap">Technique / Test</th>
                <th className="py-3 px-4">Analytical Purpose</th>
                <th className="py-3 px-6">Applicable Columns</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statisticalTechniques.map((tech, idx) => (
                <tr key={`${tech.technique}-${idx}`} className="align-top hover:bg-slate-50/70">
                  <td className="py-3.5 px-6 font-semibold text-slate-900 whitespace-nowrap">
                    {tech.technique}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 leading-relaxed">{tech.purpose}</td>
                  <td className="py-3.5 px-6 font-mono text-slate-600">
                    {tech.applicableColumns.join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 05. Business Applications, Expected Outcomes & Limitations */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <div className="text-xs font-medium text-blue-700">05. Decision Impact & Governance</div>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Business Applications, Expected Outcomes & Limitations
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-6">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Business Applications</h3>
            <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              {businessImpact.applications.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-6">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Expected Outcomes</h3>
            <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              {businessImpact.expectedOutcomes.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-6">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Limitations & Risks</h3>
            <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              {businessImpact.limitationsAndRisks.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
