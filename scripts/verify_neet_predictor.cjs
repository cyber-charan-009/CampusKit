// Run from any directory: node scripts/verify_neet_predictor.cjs [baseline-git-ref]
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const baseline = process.argv[2] || '5c52a69';
const readBaseline = file => execFileSync('git', ['show', `${baseline}:${file}`],
  { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

const data = JSON.parse(read('data/neet-score-ranks.json'));
const field = {
  '#neet-input-mode': { value: 'marks' },
  '#neet-score': { value: '0' },
  '#neet-rank': { value: '12345' },
  '#neet-category': { value: 'UR' },
  'input[name="neet-difficulty"]:checked': { value: 'tough' }
};
const source = read('js/predictors.js').replace(/\}\)\(\);\s*$/,
  'return { configureNeetScoreRanks, scoreEstimate, neetQualification, neetProfile, neetTrajectoryModel, matchNeetRow, compareNeetBestMatch, verifiedNeetFinancials, medicalValue, flattenNeetCutoffs };})();');
const api = vm.runInNewContext(source, {
  document: { addEventListener() {}, querySelector: selector => field[selector] }
});
api.configureNeetScoreRanks(data);

function assertBand(point, previous, label) {
  assert.ok(point, `Missing model point: ${label}`);
  const { minRank, maxRank, avgRank } = point.rankRange;
  assert.ok(Number.isInteger(minRank) && Number.isInteger(maxRank), label);
  assert.ok(1 <= minRank && minRank <= avgRank && avgRank <= maxRank && maxRank <= data.candidatePool.high, label);
  assert.ok(point.airBand[0] <= point.airBand[1], `Crossed fractional band: ${label}`);
  if (previous) {
    assert.ok(minRank <= previous.rankRange.minRank && maxRank <= previous.rankRange.maxRank, `Nonmonotone AIR: ${label}`);
    assert.ok(point.airBand.every((rank, i) => rank <= previous.airBand[i] + 1e-8), `Nonmonotone spline: ${label}`);
  }
}

let integers = 0, fractions = 0;
const example = {};
for (const [difficulty, scenario] of Object.entries(data.scenarios)) {
  const at = (score, allowFractional = false) => api.scoreEstimate('neet', score, { difficulty, allowFractional });
  assert.ok(scenario.knots.length >= 28 && scenario.knots.length <= 35);
  let previous = null;
  for (let score = 0; score <= 720; score++) {
    const point = at(score);
    assertBand(point, previous, `${difficulty}/${score}`);
    if (difficulty === 'tough' && score >= 686) assert.equal(point.rankRange.maxRank, 1);
    previous = point;
    integers++;
  }
  previous = null;
  for (let score = 0; score <= 720; score += .25) {
    const point = at(score, true);
    assertBand(point, previous, `${difficulty}/${score}`);
    previous = point;
    if (!Number.isInteger(score)) fractions++;
  }
  for (const [score] of scenario.knots.slice(1, -1)) {
    const step = .00001;
    const left = at(score - step, true).airBand;
    const centre = at(score).airBand;
    const right = at(score + step, true).airBand;
    for (let bound = 0; bound < left.length; bound++) {
      const a = (centre[bound] - left[bound]) / step, b = (right[bound] - centre[bound]) / step;
      assert.ok(Math.abs(a - b) < .002 * Math.max(1, Math.abs(a), Math.abs(b)), `C1 slope mismatch: ${difficulty}/${score}`);
    }
  }
  for (const category of ['UR', 'EWS', 'OBC', 'SC', 'ST']) {
    const group = ['UR', 'EWS'].includes(category) ? 'open' : 'reserved';
    const [low, high] = scenario.qualifyingBands[group];
    const qualify = score => api.neetQualification(score, category, difficulty);
    assert.equal(qualify(low - 1).status, 'below');
    assert.equal(qualify(low).status, 'borderline');
    assert.equal(qualify(high - 1).status, 'borderline');
    assert.equal(qualify(high).status, 'qualified');
    assert.equal(qualify(80).status, 'below');
    assert.equal(qualify(high).percentile, group === 'open' ? 50 : 40);
  }
  assert.ok(at(0).rank >= at(60).rank && at(0).rank < data.candidatePool.mid);
  assert.equal(at(''), null);
  assert.equal(at(-1), null);
  assert.equal(at(721), null);
  assert.equal(at(550.5), null);
  example[difficulty] = at(550).rank;
}
assert.equal(integers, 2163);
assert.ok(example.tough < example.moderate && example.moderate < example.easy);
assert.equal(api.neetProfile().marks, 0);
assert.equal(api.neetTrajectoryModel().marks, 0);
assert.match(api.neetTrajectoryModel().label, /Tough \(2025 reference\)/);
assert.equal(api.neetTrajectoryModel().exploreStep, .25);
assert.equal(api.neetTrajectoryModel().evaluate(550.25).marks, 550.25);

const privateRow = {
  college: 'Example management route', quota: 'AIQ', course: 'MBBS', category: 'UR',
  closingRank: 1_000_000, model: 'fee-tier-scenario'
};
field['#neet-score'].value = '80';
const below = api.neetProfile();
assert.equal(below.qualification.status, 'below');
assert.ok(below.rankRange.avgRank > 0);
assert.equal(api.matchNeetRow(privateRow, below), null);
assert.equal(api.matchNeetRow({ ...privateRow, closingRank: 2_420_000 }, below), null);
field['#neet-score'].value = '144';
assert.equal(api.neetProfile().qualification.status, 'borderline');
const borderlineProfile = api.neetProfile();
const rankProximate = { ...privateRow, closingRank: Math.ceil(borderlineProfile.rank * 1.2) };
assert.equal(api.matchNeetRow(rankProximate, borderlineProfile).chance, 'Reference only');

field['#neet-input-mode'].value = 'rank';
assert.equal(api.neetProfile().qualification, null);
assert.equal(api.neetProfile().rank, 12345);
assert.equal(api.neetProfile().difficulty, 'moderate');
assert.equal(api.matchNeetRow(privateRow, api.neetProfile()).chance, 'Safe');
const ranked = { rank: 100, rankRange: { minRank: 75, avgRank: 100, maxRank: 120 } };
const safe = api.matchNeetRow({ ...privateRow, closingRank: 128 }, ranked);
const moderate = api.matchNeetRow({ ...privateRow, closingRank: 100 }, ranked);
const stretch = api.matchNeetRow({ ...privateRow, closingRank: 79 }, ranked);
assert.equal(stretch.chance, 'Outside range');
assert.ok(stretch._optimisticReachable);
assert.ok(api.compareNeetBestMatch(safe, stretch) < 0);
assert.ok(api.compareNeetBestMatch(moderate, safe) < 0);
assert.equal(api.matchNeetRow({ ...privateRow, closingRank: 40 }, { ...ranked, rankRange: { minRank: 25 } }), null);

const cutoffFile = 'data/neet-cutoffs.json';
const before = JSON.parse(readBaseline(cutoffFile));
const after = JSON.parse(read(cutoffFile));
assert.deepEqual(before.scoreToRank, after.scoreToRank);
assert.deepEqual(before.unmatchedHistoricalCutoffs, after.unmatchedHistoricalCutoffs);
assert.equal(before.records.length, after.records.length);
const { maxAIR } = after.meta.projectionMethodology.categories;
const permitted = new Set(['historical-category-proxy', 'public-college-scenario', 'bds-fee-tier-scenario']);
let historical = 0, air = 0, exact = 0, regenerated = 0, neutral = 0;
for (const [i, college] of before.records.entries()) {
  const { cutoffs, ...beforeDetails } = college;
  const { cutoffs: newRows, ...afterDetails } = after.records[i];
  assert.deepEqual(beforeDetails, afterDetails, college.college);
  historical += college.historicalCutoffs.length;
  air += college.historicalCutoffs.filter(row => row.rankBasis === 'NEET All India Rank').length;
  assert.equal(cutoffs.length, newRows.length);
  for (const [j, row] of cutoffs.entries()) {
    const updated = newRows[j];
    if (row.model === 'historical-air-scenario') {
      exact++;
      assert.deepEqual(row, updated, 'Active exact AIR row changed');
    }
    if (row.categoryBasis.startsWith('Open competition')) {
      neutral++;
      assert.deepEqual(row, updated, 'Open proxy row changed');
    }
    if (JSON.stringify(row) === JSON.stringify(updated)) continue;
    assert.ok(permitted.has(row.model) && row.available && maxAIR[row.category] && row.categoryBasis.startsWith('Category planning proxy'));
    assert.ok(row.quota === 'SQ' && row.annualFeeBasis === 'State / government-quota fee' ||
      row.quota === 'AIQ' && row.quotaLabel === 'AIQ / central counselling');
    assert.ok(updated.closingRank >= 1 && updated.closingRank <= maxAIR[row.category]);
    assert.deepEqual({ ...row, closingRank: updated.closingRank, categoryBasis: updated.categoryBasis }, updated);
    regenerated++;
  }
}
assert.equal(historical, 5423);
assert.equal(air, 5365);
assert.equal(exact, 2909);
assert.ok(regenerated > 2300 && neutral > 850);

// Site-wide updates can change navigation, asset versions or add article schema.
// Keep the original canonical, theme bootstrap and analytics/ads payloads protected.
const protectedHead = html => html.split('</head>')[0].match(
  /<link rel="canonical"[^>]*>|<script id="ck-theme-bootstrap">[^]*?<\/script>|<script async src="https:\/\/www\.googletagmanager\.com\/[^"]+"><\/script>\s*<script>[^]*?<\/script>|<script async src="https:\/\/pagead2\.googlesyndication\.com\/[^"]+"[^>]*><\/script>/g);
for (const file of ['tools/neet-predictor.html', 'guides/neet-2027-aiq-vs-state-quota-cutoff-guide.html',
  'tools/jee-predictor.html', 'tools/kcet-predictor.html']) {
  const previous = protectedHead(readBaseline(file));
  assert.equal(previous.length, 4, `Incomplete head baseline for ${file}`);
  assert.deepEqual(protectedHead(read(file)), previous, `Protected head entries changed in ${file}`);
}
for (const file of ['tools/jee-predictor.html', 'tools/kcet-predictor.html']) {
  const main = html => html.match(/<main\b[^]*?<\/main>/)[0].replaceAll('href="../index.html"', 'href="/"');
  assert.equal(main(read(file)), main(readBaseline(file)), `Engineering calculator markup changed: ${file}`);
}
for (const file of ['css/style.css', 'css/theme.css', 'css/atmosphere.css']) {
  const tokens = css => css.match(/--[\w-]+:[^;}\n]+/g);
  assert.deepEqual(tokens(read(file)), tokens(readBaseline(file)), `Theme tokens changed: ${file}`);
}
assert.equal(read('ads.txt'), readBaseline('ads.txt'));

const archivedFinancials = {
  annualFeeDisplay: 'Archived schedule', annualFeeNumeric: 123,
  internshipStipend: 'Archived stipend', stipendNumeric: 45,
  serviceBond: 'No Bond', hasBond: false,
};
const maskedFinancials = api.verifiedNeetFinancials(archivedFinancials);
assert.ok(Object.values(maskedFinancials).every(value => value === null));
assert.equal(api.medicalValue(maskedFinancials.serviceBond), 'Verify on official college / counselling notice');
const citation = { year: 2026, url: 'https://example.invalid/official-test-notice.pdf' };
const [budgetRow] = api.flattenNeetCutoffs([{
  ...archivedFinancials, college: 'Test college', course: 'MBBS',
  financialSources: { annualFeeDisplay: citation, annualFeeNumeric: citation, serviceBond: citation },
  cutoffs: [{ quota: 'SQ', category: 'UR', annualFeeNumeric: 123 }],
}]);
assert.equal(budgetRow.annualFeeDisplay, archivedFinancials.annualFeeDisplay);
assert.equal(budgetRow.annualFeeNumeric, null, 'A college-level fee citation does not certify the seat price');
assert.equal(budgetRow.hasBond, false, 'A cited no-bond statement is different from unknown');
assert.equal(budgetRow.internshipStipend, null);
const manifest = JSON.parse(read('data/dataset-sources.json'));
const previousManifest = JSON.parse(readBaseline('data/dataset-sources.json'));
const { neet, ...otherSources } = manifest.sources;
const { neet: previousNeet, ...previousOtherSources } = previousManifest.sources;
assert.equal(neet.scoreRankModel.file, 'data/neet-score-ranks.json');
assert.equal(neet.mcc2026Round1Result, previousNeet.mcc2026Round1Result);
assert.deepEqual(otherSources, previousOtherSources);

console.log(`Checked ${integers} whole-score and ${fractions} fractional AIR bands, C1 knots, all qualification gates, rank mode and match sorting.`);
console.log(`Preserved ${historical} historical entries (${air} AIR), ${exact} exact active rows, ${neutral} open proxy rows and all financial fields; refreshed ${regenerated} reserved proxies.`);
