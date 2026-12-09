import { jsPDF } from 'jspdf';
import type { AIRecommendations, DatasetProfile } from '../types/analytics';
import { formatCompactNum } from './profiler';

function sanitizeFilename(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
}

export function buildMarkdownReport(
  profile: DatasetProfile,
  recommendations: AIRecommendations | null
): string {
  const lines: string[] = [];

  lines.push(`# AI-Powered Data Analytics Advisor Report`);
  lines.push(`**Dataset:** \`${profile.fileName}\`${profile.sheetName ? ` (Sheet: ${profile.sheetName})` : ''}`);
  lines.push(`**Generated:** ${new Date().toISOString().split('T')[0]}`);
  lines.push('');

  lines.push(`## 1. Automated Data Profile Summary`);
  lines.push(`- **Rows:** ${profile.rowCount.toLocaleString()}`);
  lines.push(`- **Columns:** ${profile.columnCount.toLocaleString()}`);
  lines.push(`- **Completeness:** ${profile.completenessPct.toFixed(1)}% (${profile.totalMissingCells.toLocaleString()} missing cells)`);
  lines.push(`- **Duplicate Rows:** ${profile.duplicateRowCount.toLocaleString()} (${profile.duplicateRowPct.toFixed(1)}%)`);
  lines.push(
    `- **Constant Columns:** ${profile.constantColumns.length > 0 ? profile.constantColumns.join(', ') : 'None'}`
  );
  lines.push(
    `- **High-Cardinality Columns:** ${profile.highCardinalityColumns.length > 0 ? profile.highCardinalityColumns.join(', ') : 'None'}`
  );
  lines.push(`- **Total IQR Outliers:** ${profile.totalOutlierCount.toLocaleString()}`);
  lines.push('');

  lines.push(`### Column Statistics`);
  lines.push(`| Column | Type | Missing | Unique | Min / Max | Mean / Std | Outliers (IQR) | Top Categories |`);
  lines.push(`| --- | --- | --- | --- | --- | --- | --- | --- |`);
  for (const col of profile.columns) {
    const missingStr = `${col.missingCount} (${col.missingPct.toFixed(1)}%)`;
    const uniqueStr = `${col.uniqueCount} (${col.uniquePct.toFixed(0)}%)`;
    const minMax = col.numericStats
      ? `${formatCompactNum(col.numericStats.min)} / ${formatCompactNum(col.numericStats.max)}`
      : '—';
    const meanStd = col.numericStats
      ? `${formatCompactNum(col.numericStats.mean)} / ${formatCompactNum(col.numericStats.std)}`
      : '—';
    const outliers = col.numericStats ? String(col.numericStats.outlierCount) : '—';
    const topCats = col.topCategories
      ? col.topCategories
          .slice(0, 3)
          .map((c) => `${c.value} (${c.pct.toFixed(0)}%)`)
          .join(', ')
      : '—';
    lines.push(
      `| ${col.name} | ${col.inferredType} | ${missingStr} | ${uniqueStr} | ${minMax} | ${meanStd} | ${outliers} | ${topCats} |`
    );
  }
  lines.push('');

  if (profile.correlations.topPairs.length > 0) {
    lines.push(`### Top Numeric Correlations`);
    for (const pair of profile.correlations.topPairs) {
      lines.push(
        `- **${pair.columnA}** × **${pair.columnB}**: r = ${pair.r.toFixed(3)} (${pair.strength} ${pair.direction})`
      );
    }
    lines.push('');
  }

  if (!recommendations) {
    lines.push(`> *AI Recommendations were not generated before this export.*`);
    return lines.join('\n');
  }

  lines.push(`---`);
  lines.push(`## 2. AI Dataset Overview & Domain`);
  lines.push(`- **Domain Guess:** ${recommendations.datasetOverview.domainGuess}`);
  lines.push(`- **Row Granularity:** ${recommendations.datasetOverview.granularity}`);
  lines.push('');
  lines.push(recommendations.datasetOverview.summary);
  lines.push('');
  lines.push(`### Key Observations`);
  for (const obs of recommendations.datasetOverview.keyObservations) {
    lines.push(`- ${obs}`);
  }
  lines.push('');

  lines.push(`## 3. Data Quality Issues & Preprocessing Steps`);
  for (const issue of recommendations.dataQualityIssues) {
    lines.push(`### ${issue.columnName} (${issue.severity.toUpperCase()} severity)`);
    lines.push(`- **Issue:** ${issue.issue}`);
    lines.push(`- **Preprocessing Steps:**`);
    for (const step of issue.preprocessingSteps) {
      lines.push(`  - ${step}`);
    }
    lines.push('');
  }

  lines.push(`## 4. Analytical Objectives & ML Algorithm Recommendations`);
  recommendations.analyticalObjectives.forEach((obj, idx) => {
    lines.push(`### Objective ${idx + 1}: ${obj.title}`);
    lines.push(`- **Problem Type:** ${obj.problemType}`);
    lines.push(`- **Target Variable:** \`${obj.targetVariable}\``);
    lines.push(`- **Input Features:** ${obj.inputFeatures.map((f) => `\`${f}\``).join(', ')}`);
    lines.push('');
    lines.push(obj.objectiveDescription);
    lines.push('');
    lines.push(`#### Best Algorithm: ${obj.bestAlgorithm.name}`);
    lines.push(`- **Justification:** ${obj.bestAlgorithm.justification}`);
    lines.push(`- **Evaluation Metrics:** ${obj.bestAlgorithm.evaluationMetrics.join(', ')}`);
    lines.push('');
    lines.push(`#### Ranked Algorithms`);
    lines.push(`| Rank | Algorithm | Score | Reasoning | Notes |`);
    lines.push(`| --- | --- | --- | --- | --- |`);
    [...obj.rankedAlgorithms]
      .sort((a, b) => b.suitabilityScore - a.suitabilityScore)
      .forEach((algo, rIdx) => {
        lines.push(
          `| #${rIdx + 1} | ${algo.name} | ${algo.suitabilityScore}/100 | ${algo.reasoning} | ${algo.keyHyperparametersOrNotes} |`
        );
      });
    lines.push('');
  });

  lines.push(`## 5. Statistical & Analytical Techniques`);
  for (const tech of recommendations.statisticalTechniques) {
    lines.push(`- **${tech.technique}** (${tech.applicableColumns.join(', ')}): ${tech.purpose}`);
  }
  lines.push('');

  lines.push(`## 6. Business Applications, Expected Outcomes & Limitations`);
  lines.push(`### Applications`);
  recommendations.businessImpact.applications.forEach((a) => lines.push(`- ${a}`));
  lines.push('');
  lines.push(`### Expected Outcomes`);
  recommendations.businessImpact.expectedOutcomes.forEach((o) => lines.push(`- ${o}`));
  lines.push('');
  lines.push(`### Limitations & Risks`);
  recommendations.businessImpact.limitationsAndRisks.forEach((l) => lines.push(`- ${l}`));

  return lines.join('\n');
}

export function downloadMarkdownReport(
  profile: DatasetProfile,
  recommendations: AIRecommendations | null
) {
  const md = buildMarkdownReport(profile, recommendations);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(profile.fileName)}_analytics_report.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadPdfReport(
  profile: DatasetProfile,
  recommendations: AIRecommendations | null
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const addHeading = (text: string, size = 14) => {
    ensureSpace(size + 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(text, maxWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * (size * 1.25) + 4;
  };

  const addParagraph = (text: string, size = 10, color: [number, number, number] = [51, 65, 85]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const wrapped = doc.splitTextToSize(text, maxWidth);
    for (const line of wrapped) {
      ensureSpace(size * 1.4);
      doc.text(line, margin, y);
      y += size * 1.4;
    }
    y += 4;
  };

  const addBullet = (text: string, size = 9.5) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(`• ${text}`, maxWidth - 10);
    for (const line of wrapped) {
      ensureSpace(size * 1.4);
      doc.text(line, margin + 8, y);
      y += size * 1.38;
    }
    y += 2;
  };

  addHeading('AI-Powered Data Analytics Advisor Report', 18);
  addParagraph(
    `Dataset: ${profile.fileName}${profile.sheetName ? ` (${profile.sheetName})` : ''} | Generated: ${
      new Date().toISOString().split('T')[0]
    }`,
    9.5,
    [100, 116, 139]
  );

  y += 6;
  addHeading('1. Automated Data Profile', 13);
  addBullet(`Rows: ${profile.rowCount.toLocaleString()} | Columns: ${profile.columnCount.toLocaleString()}`);
  addBullet(
    `Completeness: ${profile.completenessPct.toFixed(1)}% (${profile.totalMissingCells.toLocaleString()} missing cells)`
  );
  addBullet(
    `Duplicate Rows: ${profile.duplicateRowCount.toLocaleString()} (${profile.duplicateRowPct.toFixed(1)}%)`
  );
  addBullet(
    `Constant Columns: ${profile.constantColumns.length > 0 ? profile.constantColumns.join(', ') : 'None'}`
  );
  addBullet(
    `High-Cardinality Columns: ${
      profile.highCardinalityColumns.length > 0 ? profile.highCardinalityColumns.join(', ') : 'None'
    }`
  );
  addBullet(`Total IQR Outliers: ${profile.totalOutlierCount.toLocaleString()}`);

  y += 4;
  addHeading('Column Summary', 11);
  for (const col of profile.columns) {
    const stats = col.numericStats
      ? `Min ${formatCompactNum(col.numericStats.min)}, Max ${formatCompactNum(
          col.numericStats.max
        )}, Mean ${formatCompactNum(col.numericStats.mean)}, Std ${formatCompactNum(
          col.numericStats.std
        )}, Outliers ${col.numericStats.outlierCount}`
      : col.topCategories
        ? `Top: ${col.topCategories
            .slice(0, 3)
            .map((c) => `${c.value} (${c.pct.toFixed(0)}%)`)
            .join(', ')}`
        : 'All missing';

    addBullet(
      `${col.name} [${col.inferredType}] — Missing: ${col.missingCount} (${col.missingPct.toFixed(
        1
      )}%), Unique: ${col.uniqueCount} | ${stats}`,
      9
    );
  }

  if (recommendations) {
    y += 8;
    addHeading('2. AI Dataset Overview & Domain', 13);
    addParagraph(
      `Domain: ${recommendations.datasetOverview.domainGuess} | Granularity: ${recommendations.datasetOverview.granularity}`,
      10,
      [30, 64, 175]
    );
    addParagraph(recommendations.datasetOverview.summary);
    recommendations.datasetOverview.keyObservations.forEach((obs) => addBullet(obs));

    y += 8;
    addHeading('3. Data Quality Issues & Preprocessing', 13);
    for (const issue of recommendations.dataQualityIssues) {
      addParagraph(
        `${issue.columnName} [${issue.severity.toUpperCase()}]: ${issue.issue}`,
        9.5,
        [15, 23, 42]
      );
      issue.preprocessingSteps.forEach((step) => addBullet(step, 9));
    }

    y += 8;
    addHeading('4. Analytical Objectives & ML Algorithms', 13);
    recommendations.analyticalObjectives.forEach((obj, idx) => {
      addHeading(`${idx + 1}. ${obj.title} (${obj.problemType})`, 11.5);
      addParagraph(`Target: ${obj.targetVariable} | Features: ${obj.inputFeatures.join(', ')}`, 9.5);
      addParagraph(obj.objectiveDescription, 9.5);
      addParagraph(
        `Best Algorithm: ${obj.bestAlgorithm.name} — ${obj.bestAlgorithm.justification} (Metrics: ${obj.bestAlgorithm.evaluationMetrics.join(
          ', '
        )})`,
        9.5,
        [30, 64, 175]
      );
      [...obj.rankedAlgorithms]
        .sort((a, b) => b.suitabilityScore - a.suitabilityScore)
        .forEach((algo, rIdx) => {
          addBullet(
            `#${rIdx + 1} ${algo.name} (${algo.suitabilityScore}/100): ${algo.reasoning}`,
            9
          );
        });
      y += 4;
    });

    y += 6;
    addHeading('5. Statistical & Analytical Techniques', 13);
    recommendations.statisticalTechniques.forEach((tech) => {
      addBullet(`${tech.technique} [${tech.applicableColumns.join(', ')}]: ${tech.purpose}`, 9.5);
    });

    y += 6;
    addHeading('6. Business Applications, Outcomes & Limitations', 13);
    addParagraph('Applications:', 10, [15, 23, 42]);
    recommendations.businessImpact.applications.forEach((a) => addBullet(a, 9.5));
    addParagraph('Expected Outcomes:', 10, [15, 23, 42]);
    recommendations.businessImpact.expectedOutcomes.forEach((o) => addBullet(o, 9.5));
    addParagraph('Limitations & Risks:', 10, [15, 23, 42]);
    recommendations.businessImpact.limitationsAndRisks.forEach((l) => addBullet(l, 9.5));
  }

  doc.save(`${sanitizeFilename(profile.fileName)}_analytics_report.pdf`);
}
