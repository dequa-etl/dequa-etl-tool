const fs = require('fs');
const path = require('path');

const dir = 'frontend/src/components';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.tsx'));

const cardPages = [];
const tablePages = [];
const customCards = [];

for (const file of files) {
  const content = fs.readFileSync(path.join(dir, file), 'utf8');
  const hasTable = content.includes('<table') || content.includes('StandardTable');
  if (hasTable) {
    tablePages.push(file);
  }
  const hasStandard = content.includes('StandardMetricsCard') || content.includes('KpiCard');
  const hasMetricLayout = (content.includes('grid-cols-') || content.includes('grid grid-cols')) && 
                          (content.includes('text-2xl') || content.includes('text-3xl'));
  if (hasStandard || hasMetricLayout) {
    cardPages.push(file);
    if (!hasStandard && hasMetricLayout) {
      customCards.push(file);
    }
  }
}

console.log('--- PAGES WITH TABLES (' + tablePages.length + ') ---');
console.log(tablePages.join('\n'));

console.log('\n--- PAGES WITH METRIC/KPI CARDS (' + cardPages.length + ') ---');
console.log(cardPages.join('\n'));

console.log('\n--- PAGES WITH CUSTOM CARDS (NOT YET USING StandardMetricsCard/KpiCard) (' + customCards.length + ') ---');
console.log(customCards.join('\n'));
