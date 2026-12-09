// Run with Node from any directory: node scripts/verify_jee_main_category_ranks.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const data = JSON.parse(read('data/jee-main-category-ranks.json'));
const fields = {
  'jee-exam': { value: 'main' },
  'jee-input-mode': { value: 'percentile' },
  'jee-category': { value: 'OBC-NCL' },
  'jee-shift': { value: 'moderate' },
  'jee-marks': { value: '150' },
  'jee-rank-basis': { value: 'air' },
  'jee-percentile': { value: '98.5' },
  'jee-rank': { value: '' }
};
// Evaluate the exact browser functions without exporting test hooks on the page.
const source = read('js/predictors.js').replace(/\}\)\(\);\s*$/,
  'return { configureMainCategoryRanks, configureMainModels, evaluateMainCategoryBand, jeeProfile, jeeTrajectoryModel, jeeRowRank, chanceFor, matchEstimatedMainRow, dedupeEstimatedMainSeatRows, compareEstimatedMainBestMatch };})();');
const api = vm.runInNewContext(source, {
  document: { addEventListener() {}, querySelector: selector => fields[selector.slice(1)] }
});
api.configureMainCategoryRanks(data);
api.configureMainModels(JSON.parse(read('data/jee-marks-percentile.json')));
const categories = ['EWS', 'OBC-NCL', 'SC', 'ST'];
const lists = [...categories, 'OPEN-PwD', ...categories.map(category => category + '-PwD')];
const population = data.referencePopulation;
let slopeMinimum = Infinity, slopeMaximum = 0;

const caps = lists.map(list => data.bands[list].at(-1));
const previous = lists.map(() => [1, 1, 1]);
const sampled = new Array(lists.length);
for (let crl = 1; crl <= population; crl++) {
  for (let i = 0; i < lists.length; i++) {
    const ranks = api.evaluateMainCategoryBand(crl, lists[i]);
    if (!(ranks[0] >= 1 && ranks[0] <= ranks[1] && ranks[1] <= ranks[2] && ranks[2] <= crl)) {
      throw Error('Unordered or invalid rank for ' + lists[i] + ' at ' + crl);
    }
    for (let band = 0; band < 3; band++) {
      if (ranks[band] > caps[i][band] + 1e-9) throw Error('Participation cap exceeded at ' + crl);
      if (crl > 1) {
        const slope = ranks[band] - previous[i][band];
        if (!(slope > 0 && slope < 1) || Math.round(ranks[band]) < Math.round(previous[i][band])) {
          throw Error('Invalid slope for ' + lists[i] + ' at ' + crl + ': ' + slope);
        }
        slopeMinimum = Math.min(slopeMinimum, slope);
        slopeMaximum = Math.max(slopeMaximum, slope);
      }
    }
    sampled[i] = ranks;
    previous[i] = ranks;
  }
  // At every CRL, category-PwD ranks must remain inside the common PwD band.
  for (let i = 5; i < lists.length; i++) {
    for (let band = 0; band < 3; band++) {
      if (sampled[i][band] > sampled[4][band] + 1e-9) throw Error('PwD subgroup exceeds common PwD at ' + crl);
    }
  }
}

for (const list of lists) {
  for (const knot of data.crlKnots.slice(1, -1)) {
    const step = .001;
    const a = api.evaluateMainCategoryBand(knot - step, list);
    const b = api.evaluateMainCategoryBand(knot, list);
    const c = api.evaluateMainCategoryBand(knot + step, list);
    for (let band = 0; band < 3; band++) {
      const left = (b[band] - a[band]) / step, right = (c[band] - b[band]) / step;
      assert.ok(Math.abs(left - right) < .00002, 'Slope discontinuity in ' + list + ' at ' + knot);
    }
  }
}
for (const [index, pool] of Object.values(data.populationScenarios).entries()) {
  const rankCap = list => Math.round(api.evaluateMainCategoryBand(pool, list, pool)[index]);
  const projected = categories.map(rankCap);
  const general = pool - projected.reduce((sum, rank) => sum + rank, 0);
  assert.ok(general > 0);
  assert.equal(general + projected.reduce((sum, rank) => sum + rank, 0), pool);
  for (const list of lists) {
    const refCaps = data.bands[list].at(-1);
    const expected = 1 + (refCaps[index] - 1) * (pool - 1) / (population - 1);
    assert.equal(rankCap(list), Math.round(expected));
  }
}
const seatTypes = ['OPEN', ...categories, ...lists.filter(list => list.endsWith('-PwD'))];
const cutoffRows = Object.fromEntries(seatTypes.map(list => [list, {
  college: 'Test Institute', program: 'Test degree', quota: 'AI', gender: 'Gender-Neutral',
  category: list.replace(/-PwD$/, ' (PWD)')
}]));
const labelsFor = summary => summary.map(card => card.match(/<span>([^<]+)<\/span>/)[1]);
const routedLists = profile => seatTypes.filter(list => api.jeeRowRank(cutoffRows[list], profile));
for (const mode of ['marks', 'percentile', 'air']) {
  fields['jee-input-mode'].value = mode;
  fields['jee-rank'].value = '123';
  for (const list of seatTypes) {
    const pwd = list.endsWith('-PwD');
    const base = list.replace(/-PwD$/, '');
    fields['jee-category'].value = list;
    // PwD selections must override even a stale CRL basis.
    fields['jee-rank-basis'].value = pwd || list === 'OPEN' ? 'air' : 'category';
    const profile = api.jeeProfile();
    assert.equal(profile.error, '', list + ' / ' + mode);
    const expected = mode === 'air' || list.startsWith('OPEN') ? [list] :
      pwd ? ['OPEN', base, 'OPEN-PwD', list] : ['OPEN', list];
    assert.equal(routedLists(profile).sort().join('|'), expected.sort().join('|'), list + ' / ' + mode);
    if (mode === 'air') {
      assert.equal(api.jeeRowRank(cutoffRows[list], profile).avgRank, 123);
    } else {
      if (expected.includes('OPEN')) assert.equal(api.jeeRowRank(cutoffRows.OPEN, profile), profile.airRange);
      if (expected.includes(base) && base !== 'OPEN') assert.equal(api.jeeRowRank(cutoffRows[base], profile), profile.catRange);
      if (pwd) {
        assert.equal(api.jeeRowRank(cutoffRows[list], profile), profile.pwdRange);
        assert.equal(api.jeeRowRank(cutoffRows['OPEN-PwD'], profile), profile.openPwdRange);
        if (base !== 'OPEN') assert.notEqual(profile.pwdRange, profile.openPwdRange);
      }
    }
    const labels = labelsFor(api.jeeTrajectoryModel().summary);
    assert.equal(labels.filter(label => label.endsWith('rank range')).join('|'), list === 'OPEN' ? '' : list + ' rank range');
  }
}
for (const category of categories) {
  fields['jee-category'].value = category;
  fields['jee-rank-basis'].value = 'air';
  const profile = api.jeeProfile();
  assert.equal(routedLists(profile).join('|'), 'OPEN');
  assert.equal(profile.airRange.avgRank, 123);
}

fields['jee-exam'].value = 'advanced';
for (const list of ['OPEN-PwD', 'EWS-PwD']) {
  fields['jee-category'].value = list;
  fields['jee-rank-basis'].value = 'air';
  const profile = api.jeeProfile();
  assert.equal(routedLists(profile).join('|'), list);
  assert.equal(api.jeeRowRank(cutoffRows[list], profile).avgRank, 123);
}
fields['jee-input-mode'].value = 'marks';
assert.equal(api.jeeRowRank(cutoffRows['EWS-PwD'], api.jeeProfile()), null);

const demoRange = { minRank: 77, avgRank: 83, maxRank: 96 };
assert.equal(api.chanceFor(83, 100), 'Safe');
const reservedRow = api.matchEstimatedMainRow(cutoffRows['OBC-NCL'], demoRange, 100);
const openRow = api.matchEstimatedMainRow(cutoffRows.OPEN, demoRange, 100);
assert.equal(reservedRow.chance, 'Moderate');
assert.equal(openRow.chance, 'Safe');
const strongest = api.dedupeEstimatedMainSeatRows([reservedRow, openRow]);
assert.equal(strongest.length, 1);
assert.equal(strongest[0].rankBasis, 'CRL');

const commonPwd = cutoffRows['OPEN-PwD'];
assert.equal(api.matchEstimatedMainRow(commonPwd, { minRank: 2, avgRank: 100, maxRank: 400 }, 43), null);
const nearbyStretch = api.matchEstimatedMainRow(commonPwd, { minRank: 2, avgRank: 51, maxRank: 100 }, 43);
assert.equal(nearbyStretch.chance, 'Outside range');
assert.equal(nearbyStretch._optimisticReachable, true);
assert.ok(api.compareEstimatedMainBestMatch(openRow, nearbyStretch) < 0);
assert.ok(api.compareEstimatedMainBestMatch(reservedRow, nearbyStretch) < 0);
console.log('Passed 30 JEE Main category/mode combinations, explicit CRL and Advanced PwD routing, card counts and stretch guards.');
console.log('Passed ' + (population * lists.length * 3).toLocaleString('en-IN') +
  ' integer CRL/list/band checks, knot derivatives, demographic caps, OPEN/category/PwD routing and known-rank passthrough.');
console.log('Unrounded one-rank increments: ' + slopeMinimum.toPrecision(5) + ' to ' + slopeMaximum.toPrecision(5) + '.');
