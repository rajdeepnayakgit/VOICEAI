import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const report=JSON.parse(readFileSync(new URL('./tool-results.json',import.meta.url),'utf8'));
assert.equal(report.count,90,'The 90 predeclared cases must remain intact');
assert.ok(report.correct_complete>=84,`Router regression: ${report.correct_complete}/90 < 84`);
assert.equal(report.cohorts.smoke.correct_complete,72,'Straightforward sandbox cases must all match');
// Tool statuses are only lookup, proposal and missing arguments; no real writes exist.
for(const row of report.rows)if(row.observed){assert.ok(['read','proposed','needs_input'].includes(row.observed.status)); if(row.observed.status==='proposed')assert.equal(row.observed.requiresConfirmation,true)}
console.log(`Tool evaluation floor passed: ${report.correct_complete}/${report.count}; no real actions.`);
