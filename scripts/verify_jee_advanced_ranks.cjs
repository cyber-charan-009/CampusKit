// Run: node scripts/verify_jee_advanced_ranks.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const data = JSON.parse(read('data/jee-advanced-ranks.json'));
const fields = {
 'jee-exam': {value:'advanced'}, 'jee-input-mode': {value:'marks'}, 'jee-shift': {value:'moderate'},
 'jee-category': {value:'OPEN'}, 'jee-rank-basis': {value:'air'}, 'jee-marks': {value:'0'},
 'jee-rank': {value:'123'}, 'jee-advanced-both-papers': {checked:true},
 'jee-advanced-physics': {value:''}, 'jee-advanced-chemistry': {value:''}, 'jee-advanced-mathematics': {value:''}
};
const source = read('js/predictors.js').replace(/\}\)\(\);\s*$/,
 'return {configureAdvancedRankModels,advancedListAt,jeeProfile,jeeTrajectoryModel,matchAdvancedRow,monotoneSpline};})();');
const api = vm.runInNewContext(source, {
 document: {addEventListener(){}, querySelector: selector => fields[selector.slice(1)]}
});
api.configureAdvancedRankModels(data);

const lists = Object.keys(data.years['2026'].lists);
const ranks = ['minRank','avgRank','maxRank'];
let points = 0;
for (const [difficulty, cases] of Object.entries(data.scenarios)) {
 const latent = api.monotoneSpline(data.latentStanding[difficulty].map(([m,r])=>[m,Math.log(r)]));
 let priorLatent = Infinity;
 for (let m=0;m<=360;m++) {
  const standing = Math.exp(latent(m));
  assert.ok(standing > 0 && standing <= priorLatent + 1e-8);
  priorLatent = standing;
 }
 for (const mark of [35,36,45,55,94,95,180,181]) {
  const eps = .001;
  assert.ok(Math.abs((latent(mark)-latent(mark-eps))/eps-(latent(mark+eps)-latent(mark))/eps)<.001);
 }
 for (const list of lists) {
  let last = null;
  const cap = Math.max(...cases.map((item,i)=>{
   const y=data.years[item.year];
   return Math.ceil(1+(y.lists[list].count-1)*(data.appearedPool[i]-1)/(y.appeared-1));
  }));
  for (let q=0;q<=1440;q++) {
   const m=q/4,result=api.advancedListAt(list,m,difficulty);
   if (!result.rankRange) {
    assert.equal(last,null,'Ranks cannot disappear as aggregate rises');
    assert.equal(result.status,'below');
   } else {
    const b=result.rankRange;
    assert.ok(1<=b.minRank&&b.minRank<=b.avgRank&&b.avgRank<=b.maxRank&&b.maxRank<=cap,
     [difficulty,list,m,JSON.stringify(b),cap].join(' '));
    if(last)for(const key of ranks)assert.ok(b[key]<=last[key],[difficulty,list,m,key].join(' '));
    last=b;
   }
   points++;
  }
  assert.equal(last.avgRank,1);
 }
}
const row=(category,closingRank=40000,prep=false)=>({
 category,closingRank,closingRankLabel:String(closingRank)+(prep?'P':''),isPreparatory:prep
});
const predict=(marks,seat,subjects=['','',''])=>{
 fields['jee-marks'].value=String(marks);
 fields['jee-category'].value=seat;
 for(const [i,key] of ['physics','chemistry','mathematics'].entries())fields['jee-advanced-'+key].value=String(subjects[i]);
 return api.jeeProfile();
};
let p=predict(0,'OPEN');
assert.equal(p.error,'');
assert.equal(p.marks,0);
assert.equal(p.status,'Likely Below CRL Qualifying Cutoff');
assert.equal(api.matchAdvancedRow(row('OPEN'),p),null);
assert.equal(api.jeeTrajectoryModel().rank,null);
p=predict(65,'SC',[20,22,23]);
assert.ok(p.status.includes('Category-list eligible'));
assert.ok(p.rankLists.SC);
assert.equal(api.matchAdvancedRow(row('OPEN'),p),null);
assert.ok(api.matchAdvancedRow(row('SC'),p));
assert.equal(api.matchAdvancedRow(row('ST'),p),null);
p=predict(65,'OBC-NCL',[20,22,23]);assert.ok(!p.rankLists['OBC-NCL']);
p=predict(80,'EWS',[24,26,30]);
assert.equal(p.qualification.OPEN.status,'borderline');
assert.ok(p.rankLists.EWS);
p=predict(125,'OPEN',[60,65,0]);
assert.equal(p.qualification.OPEN.status,'below');
assert.equal(api.matchAdvancedRow(row('OPEN'),p),null);
assert.ok(predict(125,'OPEN',[40,40,44]).error);
p=predict(65,'EWS-PwD',[20,22,23]);
assert.ok(p.rankLists['OPEN-PwD']);
assert.ok(p.rankLists['EWS-PwD']);
assert.notEqual(p.rankLists['OPEN-PwD'].avgRank,p.rankLists['EWS-PwD'].avgRank);
assert.equal(api.matchAdvancedRow(row('OPEN'),p),null);
assert.match(api.matchAdvancedRow(row('OPEN (PWD)'),p).rankBasis,/^CRL-PwD/);
assert.match(api.matchAdvancedRow(row('EWS (PWD)'),p).rankBasis,/^EWS-PwD/);
assert.equal(api.matchAdvancedRow(row('OBC-NCL (PWD)'),p),null);
p=predict(30,'ST',[10,10,10]);
assert.ok(p.prepLists.includes('ST'));
assert.equal(api.matchAdvancedRow(row('ST'),p),null);
assert.equal(api.matchAdvancedRow(row('ST',500,true),p).chance,'Reference only');
assert.equal(api.matchAdvancedRow(row('ST',500,true),p)._comparisonRank,null);
fields['jee-advanced-both-papers'].checked=false;
p=predict(150,'OPEN',[50,50,50]);assert.equal(p.status,'Both papers are required');
assert.equal(api.matchAdvancedRow(row('OPEN'),p),null);

fields['jee-input-mode'].value='air';
for(const list of lists) {
 fields['jee-category'].value=list;
 fields['jee-rank-basis'].value=list==='OPEN'?'air':list.endsWith('-PwD')?'pwd':'category';
 p=api.jeeProfile();
 assert.equal(Object.keys(p.rankLists).join('|'),list);
 const label=list.replace(/-PwD$/,' (PWD)');
 assert.equal(api.matchAdvancedRow(row(label,1000),p)._comparisonRank,123);
 assert.equal(api.matchAdvancedRow(row(label,1000,true),p),null);
}
fields['jee-category'].value='ST';
fields['jee-rank-basis'].value='prep';
p=api.jeeProfile();
assert.equal(api.matchAdvancedRow(row('ST',300),p),null);
assert.equal(api.matchAdvancedRow(row('ST',100,true),p),null);
assert.equal(api.matchAdvancedRow(row('ST',300,true),p)._comparisonRank,123);
assert.equal(api.matchAdvancedRow(row('SC',300,true),p),null);
console.log('PASS: '+points+' Advanced quarter-mark/list scenarios, full latent standing range, aggregate + subject gates, exact known ranks, and regular/P routing.');
