(()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>v===null||v===undefined||String(v).trim()===''?null:(Number.isFinite(Number(v))?Number(v):null);
const rankfmt=v=>n(v)==null?'?':Number(v).toLocaleString('en-IN',{maximumFractionDigits:2});
const status=(el,msg)=>{if(el)el.textContent=msg};
async function load(name){const r=await fetch(`../data/${name}`);if(!r.ok)throw Error(`Could not load ${name}; serve this site over HTTP(S).`);const data=await r.json(); Object.assign(collegePlacements,data.collegePlacements); return data}
function badge(chance){const cls=chance==='Safe'?'chance-safe':chance==='Moderate'?'chance-moderate':chance==='Ambitious'?'chance-ambitious':'chance-reference';const label=chance==='Ambitious'?'Ambitious / Spot Round':chance||'Reference only';return `<span class="chance-badge ${cls}">${esc(label)}</span>`}
function chanceFor(rank,close){rank=n(rank);close=n(close);if(!rank||!close)return 'Reference only';if(rank<=close*.85)return 'Safe';if(rank<=close*1.15)return 'Moderate';if(rank<=close*1.20)return 'Ambitious';return 'Outside range'}
function trendMarkup(rec){
 const year=n(rec.year),round=String(rec.round||'').replace(/^Round\s*/i,'');
 const source=[year?`Historical reference: ${year}`:'Historical cutoff reference',round?`Round ${round}`:'',rec.source||''].filter(Boolean).join(' · ');
 return `<span class="trend trend-na cutoff-projection-badge" title="${esc(source)}">${ENGINEERING_CUTOFF_LABEL}</span>`;
}
function stat(label,value,sub=''){return `<div class="stat-card"><span>${esc(label)}</span><strong${/^(Eligible|Matching) colleges$/i.test(label)?' data-college-count':''}>${esc(value)}</strong>${sub?`<small class="small">${esc(sub)}</small>`:''}</div>`}
// BEGIN CONTINUOUS SCORE ENGINE
// Monotone cubic Hermite interpolation (PCHIP). Samples between observations
// are modeled, not newly observed exam results. Integer AIR can tie after rounding.
// 2026 NTA reported 1,538,468 unique appearances. 2027 is unknown; use the
// requested 15.8–16.5 lakh planning envelope and its 16.15 lakh midpoint.
const MAIN_POOL_LOW=1580000, MAIN_POOL=1615000, MAIN_POOL_HIGH=1650000;
const MAIN_POOLS={low:MAIN_POOL_LOW,mid:MAIN_POOL,high:MAIN_POOL_HIGH};
function monotoneSpline(knots){
 const p=knots.map(([x,y])=>[Number(x),Number(y)]).sort((a,b)=>a[0]-b[0]);
 if(p.length<2||p.some((point,i)=>!point.every(Number.isFinite)||(i&&point[0]<=p[i-1][0])))throw Error('Invalid score-curve knots.');
 const size=p.length,h=[],d=[],m=Array(size).fill(0);
 for(let i=0;i<size-1;i++){h[i]=p[i+1][0]-p[i][0];d[i]=(p[i+1][1]-p[i][1])/h[i];}
 for(let i=1;i<size-1;i++){
  if(d[i-1]*d[i]>0){const w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1];m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i]);}
 }
 function endSlope(h0,h1,d0,d1){let slope=((2*h0+h1)*d0-h0*d1)/(h0+h1);if(slope*d0<=0)return 0;if(d0*d1<0&&Math.abs(slope)>Math.abs(3*d0))return 3*d0;return slope;}
 if(size===2)m[0]=m[1]=d[0];
 else{m[0]=endSlope(h[0],h[1],d[0],d[1]);m[size-1]=endSlope(h[size-2],h[size-3],d[size-2],d[size-3]);}
 return x=>{
  if(!Number.isFinite(x)||x<p[0][0]||x>p[size-1][0])return null;
  if(x===p[size-1][0])return p[size-1][1];
  let lo=0,hi=size-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(p[mid][0]<=x)lo=mid;else hi=mid;}
  const t=(x-p[lo][0])/h[lo],t2=t*t,t3=t2*t;
  return(2*t3-3*t2+1)*p[lo][1]+(t3-2*t2+t)*h[lo]*m[lo]+(-2*t3+3*t2)*p[lo+1][1]+(t3-t2)*h[lo]*m[lo+1];
 };
}
function denseRankCurve(anchors,max,step=5){
 const seed=monotoneSpline(anchors.map(([x,rank])=>[x,Math.log(rank)]));
 const xs=new Set(anchors.map(p=>p[0]));for(let x=0;x<=max;x+=step)xs.add(x);xs.add(max);
 const knots=[...xs].sort((a,b)=>a-b).map(x=>[x,seed(x)]);
 const spline=monotoneSpline(knots);
 const at=marks=>{const log=spline(marks);return log===null?null:Math.exp(log);};
 return{knots:knots.map(([x,y])=>[x,Math.exp(y)]),at};
}
function mainAir(percentile,pool=MAIN_POOL){
 if(!Number.isFinite(percentile)||percentile<0||percentile>100)return null;
 return Math.max(1,Math.round((100-percentile)/100*pool));
}
function mainAirRange(low,high){
 return {
  minRank:mainAir(high,MAIN_POOL_LOW),
  maxRank:mainAir(low,MAIN_POOL_HIGH),
  avgRank:mainAir((low+high)/2,MAIN_POOL)
 };
}
function validRank(value){const rank=n(value);return Number.isInteger(rank)&&rank>0?rank:null;}
function rankLimit(exam){return exam==='main'?MAIN_POOL_HIGH:exam==='advanced'?179694:exam==='KCET'?350000:120000;}
function rankRange(central,exam,options={},exact=false,densitySpan=0){
 central=validRank(Math.round(n(central)));
 if(central===null)return null;
 const pool=rankLimit(exam);
 if(exact)return{minRank:central,maxRank:central,avgRank:central};
 let spread=exam==='main'?.04:exam==='advanced'?.08:exam==='KCET'?.18:.22;
 if(exam==='main'&&options.difficulty!=='moderate')spread+=.015;
 if(exam==='advanced'&&options.difficulty!=='moderate')spread+=.02;
 const delta=Math.ceil(Math.max(2*Math.sqrt(central),central*spread,Math.max(0,n(densitySpan)||0)*.25));
 let minRank=Math.max(1,central-delta),maxRank=Math.min(pool,central+delta);
 if(minRank===1)maxRank=Math.min(maxRank,Math.max(1,2*central-1));
 if(maxRank===pool)minRank=Math.max(minRank,2*central-pool);
 return{minRank,maxRank,avgRank:Math.round((minRank+maxRank)/2)};
}
function rangeText(range){return range?`${rankfmt(range.minRank)} – ${rankfmt(range.maxRank)}`:'Unavailable'}
function rangeAverageText(range){return range?`Avg: ~${rankfmt(range.avgRank)}`:''}
function exactRankRange(rank){return rankRange(rank,'main',{},true)}
function categoryRankRange(airRange,category){
 if(!airRange)return null;
 return category==='OPEN'?airRange:mainCategoryRankRange(airRange,category);
}
let mainModels=null;
// Each percentile pair is sourced from the supplied integer-mark shift files.
// Only their percentile columns are used; their candidate-rank columns are not.
function configureMainModels(data){
 mainModels=Object.fromEntries(['easy','moderate','tough'].map(shift=>{
  const pairs=data[shift];
  if(!Array.isArray(pairs)||pairs.length!==301 || pairs.some((pair,i)=>
   !Array.isArray(pair)||pair.length!==2 || !pair.every(Number.isFinite) ||
   pair[0]<0||pair[0]>pair[1]||pair[1]>100 ||
   (i>0 && pair.some((p,j)=>p<=pairs[i-1][j]))))throw Error('Invalid JEE Main percentile bands for '+shift+'.');
  const splines=[0,1].map(side=>monotoneSpline(pairs.map((pair,marks)=>[marks,pair[side]])));
  return [shift,marks=>Number.isInteger(marks)?pairs[marks]:splines.map(evaluate=>evaluate(marks))];
 }));
 curveCache.clear();
}
const ADVANCED_RANK_DATASET='jee-advanced-ranks.json';
let advancedRankModels=null;

function advancedRankSpline(knots){
 const curves=[1,2,3].map(i=>monotoneSpline(knots.map(knot=>[knot[0],Math.log(knot[i])])));
 return score=>{
  const marks=Math.max(knots[0][0],Math.min(360,score));
  const [best,mid,worst]=curves.map(curve=>Math.exp(curve(marks)));
  return [Math.min(best,mid),mid,Math.max(worst,mid)];
 };
}

function configureAdvancedRankModels(data){
 if(data?.schemaVersion!==1||data.appearedPool?.length!==3)throw Error('Invalid JEE Advanced rank data.');
 const years=data.years,yearCurves={};
 for(const [year,history] of Object.entries(years)){
  yearCurves[year]={};
  for(const [list,record] of Object.entries(history.lists)){
   if(record.source==='observed')yearCurves[year][list]=advancedRankSpline(record.knots);
  }
 }
 for(const [year,history] of Object.entries(years)){
  const lists=history.lists,models=yearCurves[year],common=lists['OPEN-PwD'];
  const floor=history.cutoff['OPEN-PwD'][0];
  if(common.source==='transfer'){
   const template=years[common.templateYear],sourceFloor=template.cutoff['OPEN-PwD'][0];
   const templateCurve=yearCurves[common.templateYear]['OPEN-PwD'];
   const scale=(common.count-1)/(template.lists['OPEN-PwD'].count-1);
   models['OPEN-PwD']=marks=>templateCurve(sourceFloor+(marks-floor)*(360-sourceFloor)/(360-floor))
    .map(rank=>1+(rank-1)*scale);
  }
  const commonCurve=models['OPEN-PwD'];
  for(const [list,record] of Object.entries(lists)){
   if(record.source!=='modeled-subgroup')continue;
   // The published subgroup counts are real. Only some years report the
   // subgroup leader's CRL; use the common PwD shape and widen uncertainty.
   const onset=record.firstMarks===undefined?1+.10*(common.count-1):commonCurve(record.firstMarks)[1];
   models[list]=marks=>{
    const commonMid=commonCurve(marks)[1];
    const fraction=Math.max(0,Math.min(1,(commonMid-onset)/Math.max(1,common.count-onset)));
    const mid=1+(record.count-1)*fraction;
    return [1+.55*(mid-1),mid,Math.min(record.count,1+1.75*(mid-1))];
   };
  }
 }
 const byDifficulty={};
 for(const [difficulty,scenarios] of Object.entries(data.scenarios)){
  if(scenarios.length!==3)throw Error('Missing JEE Advanced difficulty scenarios.');
  const cases=scenarios.map((scenario,index)=>{
   const history=years[scenario.year],scale=(data.appearedPool[index]-1)/(history.appeared-1);
   const project=rank=>1+(rank-1)*scale;
   const cutoff={};
   for(const list of Object.keys(history.lists)){
    const tier=list==='OPEN'?0:['EWS','OBC-NCL'].includes(list)?1:2;
    cutoff[list]=scenario.gate?.[tier]??history.cutoff[list];
   }
   return {cutoff,preparatoryCutoff:scenario.gate?.[3]??history.preparatoryCutoff,
    preparatoryCounts:history.preparatoryCounts,history,curves:yearCurves[scenario.year],project};
  });
  const curves={};
  for(const list of Object.keys(cases[0].history.lists)){
   // Cap every historical shape at its own last rank. Qualification is then
   // evaluated separately; a capped shape never grants entry to a list.
   const knots=Array.from({length:361},(_,marks)=>{
    const bands=cases.map(({history,cutoff,curves,project})=>{
     const floor=cutoff[list][0],referenceFloor=history.cutoff[list][0];
     const above=Math.max(0,marks-floor);
     const aligned=referenceFloor+above*(360-referenceFloor)/(360-floor);
     return curves[list](aligned).map(project);
    });
    return [marks,Math.min(...bands.map(b=>b[0])),(bands[0][1]+2*bands[1][1]+bands[2][1])/4,Math.max(...bands.map(b=>b[2]))];
   });
   curves[list]=advancedRankSpline(knots);
  }
  byDifficulty[difficulty]={cases,curves};
 }
 advancedRankModels=byDifficulty;
}

function advancedListAt(list,marks,difficulty,subjects=null){
 const model=advancedRankModels?.[difficulty];
 if(!model?.curves[list]||marks===null||marks<0||marks>360)return null;
 const cutoffs=model.cases.map(s=>s.cutoff[list]);
 const passes=cutoffs.map(([total,subject])=>marks>=total&&(!subjects||subjects.every(score=>score>=subject)));
 const count=passes.filter(Boolean).length;
 const values=count?model.curves[list](marks):null;
 return {
  aggregate:[Math.min(...cutoffs.map(c=>c[0])),Math.max(...cutoffs.map(c=>c[0]))],
  subject:[Math.min(...cutoffs.map(c=>c[1])),Math.max(...cutoffs.map(c=>c[1]))],
  passes, status:!count?'below':count===cutoffs.length?'above':'borderline',
  rankRange:values?{minRank:Math.max(1,Math.floor(values[0])),avgRank:Math.round(values[1]),maxRank:Math.ceil(values[2]-1e-9)}:null
 };
}

function advancedScorePoint(marks,difficulty,list='OPEN'){
 const range=advancedListAt(list,marks,difficulty)?.rankRange;
 return range?{marks,rank:range.avgRank,rankRange:range,continuousRank:range.avgRank,percentile:null,composite:null}:null;
}
const NEET_SCORE_DATASET='neet-score-ranks.json';
const NEET_DIFFICULTIES={moderate:'Moderate',easy:'Easy',tough:'Tough'};
let neetScoreModel;
function configureNeetScoreRanks(data){
 const {candidatePool,scenarios,qualificationPercentiles,bulletin}=data;
 const curves=Object.fromEntries(Object.keys(NEET_DIFFICULTIES).map(difficulty=>{
  const scenario=scenarios[difficulty],knots=scenario.knots;
  if(knots[0]?.[0]!==0||knots.at(-1)?.[0]!==720||knots.some(([score,low,high],i)=>
    ![score,low,high].every(Number.isInteger)||low<1||high<low||high>scenario.referenceAppeared||
    (i&&(score<=knots[i-1][0]||low>knots[i-1][1]||high>knots[i-1][2])))){
   throw Error('Invalid NEET score-to-AIR bands.');
  }
  const at=[1,2].map((bound,index)=>{
   const spline=monotoneSpline(knots.map(knot=>[knot[0],Math.log(knot[bound])]));
   const scale=((index?candidatePool.high:candidatePool.low)-1)/(scenario.referenceAppeared-1);
   // Leave AIR 1 fixed, including the Tough plateau above its historical maximum.
   return marks=>1+Math.expm1(spline(marks))*scale;
  });
  return[difficulty,{...scenario,airAt:marks=>at.map(bound=>bound(marks))}];
 }));
 neetScoreModel={candidatePool,curves,qualificationPercentiles,bulletin};
}
function neetScorePoint(marks,difficulty){
 if(marks<0||marks>720)return null;
 const curve=neetScoreModel?.curves[difficulty];if(!curve)return null;
 const airBand=curve.airAt(marks),[minRank,maxRank]=airBand.map(Math.round);
 const avgRank=Math.round((minRank+maxRank)/2);
 return{marks,airBand,continuousRank:(airBand[0]+airBand[1])/2,rank:avgRank,rankRange:{minRank,maxRank,avgRank}};
}
// KCET anchors reconcile conflicting portal bands onto a monotone composite curve.
// The equal-weight formula is official; ranks between published bands are estimates.
const KCET_COMPOSITE_ANCHORS=[[0,350000],[20,320000],[35,275000],[45,220000],[55,150000],[60,115000],[65,80000],[70,30000],[72.5,22000],[75.56,15000],[78.33,10500],[79.56,6000],[82.5,5000],[85,2500],[86.67,1000],[89.44,300],[90,250],[93,70],[95,15],[97,4],[100,1]];
const kcetCompositeModel=denseRankCurve(KCET_COMPOSITE_ANCHORS,100,2.5);
// Public COMEDK marks/rank bands conflict substantially; these are central
// planning anchors, not a reconstruction of its multi-session normalization.
const COMEDK_ANCHORS=[[0,120000],[20,115000],[40,85000],[50,60000],[60,40000],[70,30000],[80,21000],[90,13000],[100,7000],[110,3500],[120,1800],[130,1100],[140,400],[150,100],[160,35],[170,8],[180,1]];
const comedkModel=denseRankCurve(COMEDK_ANCHORS,180);
function scoreEstimate(exam,marks,options={}){
 marks=n(marks);if(marks===null)return null;
 if(exam==='main'){
  marks=Math.max(0,Math.min(300,marks));
  if(!Number.isInteger(marks)&&options.allowFractional!==true)return null;
 }
 else if(!Number.isInteger(marks)&&options.allowFractional!==true)return null;
 const shift=options.difficulty||'moderate';
 let continuousRank,percentile=null,composite=null;
 if(exam==='main'){
  const band=mainModels?.[shift]?.(marks);if(!band)return null;
  const [low,high]=band;
  percentile=(low+high)/2;
  const rankRange=mainAirRange(low,high);
  return {marks,percentile,lowPercentile:low,highPercentile:high,continuousRank:(100-percentile)/100*MAIN_POOL,rank:rankRange.avgRank,rankRange,composite:null};
 }
 if(exam==='advanced')return advancedScorePoint(marks,shift);
 if(exam==='neet')return neetScorePoint(marks,shift);
 if(exam==='COMEDK')continuousRank=comedkModel.at(marks);
 else if(exam==='KCET'){
  const board=n(options.board);if(board===null||board<0||board>100||marks<0||marks>180)return null;
  composite=(board+marks/180*100)/2;continuousRank=kcetCompositeModel.at(composite);
 }
 if(continuousRank===null||continuousRank===undefined||!Number.isFinite(continuousRank))return null;
 const rank=Math.max(1,Math.round(continuousRank)),max=exam==='advanced'?360:180,densitySpan=Math.abs(modelRankAt(exam,Math.min(max,marks+.5),options)-modelRankAt(exam,Math.max(0,marks-.5),options));
 return{marks,continuousRank,rank,rankRange:rankRange(rank,exam,options,false,densitySpan),percentile,composite};
}
const curveCache=new Map();
function scoreCurve(exam,options={}){
 const key=[exam,options.difficulty||'moderate',options.board??''].join('|');
 if(!curveCache.has(key)){
  const max=exam==='main'?300:exam==='advanced'?360:exam==='neet'?720:180;
  const points=Array.from({length:max+1},(_,marks)=>scoreEstimate(exam,marks,options)).filter(Boolean);
  if(curveCache.size>32)curveCache.clear();curveCache.set(key,points);
 }
 return curveCache.get(key);
}
function modelRankAt(exam,marks,options={}){
 if(exam==='main'){
  return scoreEstimate('main',marks,options)?.continuousRank??null;
 }
 if(exam==='COMEDK')return comedkModel.at(marks);
 if(exam==='KCET'){
  const board=n(options.board);if(board===null||board<0||board>100||marks<0||marks>180)return null;
  return kcetCompositeModel.at((board+marks/180*100)/2);
 }
 return null;
}
function inverseScore(evaluate,rank,min,max){
 const value=point=>point?.rankRange?.avgRank??point?.continuousRank??null,low=value(evaluate(min)),high=value(evaluate(max));
 if(n(rank)===null||low===null||high===null)return null;
 if(rank>low||rank<high)return null;
 for(let i=0;i<60;i++){const mid=(min+max)/2;if(value(evaluate(mid))>rank)min=mid;else max=mid;}
 return(min+max)/2;
}
// JEE Main only. Each row contains lower, midpoint and upper category ranks
// on the 1.65M reference CRL grid. Advanced uses its own tables below.
const MAIN_CATEGORY_RANK_LISTS=[
 'EWS','OBC-NCL','SC','ST','OPEN-PwD','EWS-PwD','OBC-NCL-PwD','SC-PwD','ST-PwD'
];
const MAIN_CATEGORY_DATASET='jee-main-category-ranks.json';
let mainCategoryRankModels=null;

function mainCategoryBandSpline(knots,rows,list){
 const secants=rows.slice(1).map((row,i)=>row.map(
  (rank,band)=>(rank-rows[i][band])/(knots[i+1]-knots[i])
 ));
 const smallest=secants.map(segment=>Math.min(...segment));
 const slopes=knots.map((_,i)=>Math.min(smallest[i-1]??Infinity,smallest[i]??Infinity));
 // For a cubic Hermite segment the derivative is a quadratic Bézier curve.
 // Check all three derivative control values, which bound its slope everywhere.
 // Sharing endpoint slopes across bands makes their differences convex blends
 // of the ordered knot gaps, so the bands cannot cross between knots.
 for(const [i,segment] of secants.entries()){
  for(const secant of segment){
   const interior=3*secant-slopes[i]-slopes[i+1];
   if(!(slopes[i]>0&&slopes[i]<1&&slopes[i+1]>0&&slopes[i+1]<1&&interior>0&&interior<1)){
    throw Error('Invalid category density for '+list+' at CRL '+knots[i]+'.');
   }
  }
 }
 return crl=>{
  if(crl===knots.at(-1))return rows.at(-1);
  let lo=0,hi=knots.length-1;
  while(hi-lo>1){
   const middle=(lo+hi)>>1;
   if(knots[middle]<=crl)lo=middle;else hi=middle;
  }
  const span=knots[hi]-knots[lo],t=(crl-knots[lo])/span;
  const weight=t*t*(3-2*t);
  const tangent=span*t*(1-t)*((1-t)*slopes[lo]-t*slopes[hi]);
  return rows[lo].map((rank,band)=>rank+(rows[hi][band]-rank)*weight+tangent);
 };
}

function configureMainCategoryRanks(data){
 const knots=data?.crlKnots;
 if(data?.schemaVersion!==1||data.referencePopulation!==MAIN_POOL_HIGH||
    !Array.isArray(knots)||knots.length!==28||knots[0]!==1||knots.at(-1)!==MAIN_POOL_HIGH||
    !knots.every((value,i)=>Number.isInteger(value)&&(i===0||value>knots[i-1]))){
  throw Error('Invalid JEE Main category rank grid.');
 }
 const models={};
 for(const list of MAIN_CATEGORY_RANK_LISTS){
  const rows=data.bands?.[list];
  if(!Array.isArray(rows)||rows.length!==knots.length||rows.some((row,i)=>
   !Array.isArray(row)||row.length!==3||!row.every(Number.isFinite)||
   row[0]<1||row[0]>row[1]||row[1]>row[2]||row[2]>knots[i])){
   throw Error('Invalid category rank bounds for '+list+'.');
  }
  models[list]=mainCategoryBandSpline(knots,rows,list);
 }
 mainCategoryRankModels=models;
}

function evaluateMainCategoryBand(crl,list,population=MAIN_POOL_HIGH){
 const rank=n(crl),curve=mainCategoryRankModels?.[list];
 if(rank===null||rank<1||!curve||!Object.values(MAIN_POOLS).includes(population))return null;
 // Rescale the rank coordinate and the candidate counts by the same factor.
 // This preserves the curve's slope, ordering and projected participation cap.
 const scale=(population-1)/(MAIN_POOL_HIGH-1);
 const referenceCrl=rank>=population?MAIN_POOL_HIGH:1+(rank-1)/scale;
 return curve(referenceCrl).map(value=>1+(value-1)*scale);
}

function mainCategoryRankRange(airRange,list){
 if(!airRange)return null;
 const low=evaluateMainCategoryBand(airRange.minRank,list,MAIN_POOL_LOW)?.[0];
 const mid=evaluateMainCategoryBand(airRange.avgRank,list,MAIN_POOL)?.[1];
 const high=evaluateMainCategoryBand(airRange.maxRank,list,MAIN_POOL_HIGH)?.[2];
 if(low===undefined||mid===undefined||high===undefined)return null;
 return {
  minRank:Math.round(Math.min(low,mid,high)),
  avgRank:Math.round(mid),
  maxRank:Math.round(Math.max(low,mid,high))
 };
}

function estimateCategoryRank(crl,category){
 const midpoint=evaluateMainCategoryBand(crl,category,MAIN_POOL)?.[1];
 return midpoint===undefined?null:Math.round(midpoint);
}

function pwdRankRange(airRange,category){
 return mainCategoryRankRange(airRange,category+'-PwD');
}
function normalizeState(value){return String(value||'').trim().toLowerCase().replace(/&/g,'and').replace(/\s+/g,' ').replace(/^orissa$/,'odisha').replace(/^pondicherry$/,'puducherry').replace(/^nct of delhi$/,'delhi');}
function jeeQuotaMatches(record,exam,home){
 const quota=String(record.quota||'').trim().toUpperCase(),state=normalizeState(record.collegeState||record.state||stateFor(record.college)),wanted=normalizeState(home);
 if(exam==='advanced')return record.instituteType==='IIT'&&quota==='AI';
 if(record.instituteType==='IIT')return false;
 if(quota==='HS')return Boolean(wanted&&state&&wanted===state);
 if(quota==='OS')return Boolean(wanted&&state&&wanted!==state);
 if(quota==='AI')return true;
 const regional={GO:'Goa',JK:'Jammu and Kashmir',LA:'Ladakh'};
 return regional[quota]?wanted===normalizeState(regional[quota]):false;
}
function jeePoolMatches(pool,femaleEligible){const value=String(pool||'').toLowerCase();return value==='gender-neutral'||(femaleEligible&&value.startsWith('female'));}
function jeeSeatType(value){
 const label=String(value??'').trim().toUpperCase();
 const match=/^(OPEN|EWS|OBC-NCL|SC|ST)(\s*-\s*PWD|\s*\(\s*PWD\s*\))?$/.exec(label);
 return match?match[1]+(match[2]?'-PwD':''):null;
}
function jeeCategoryBase(value){
 return jeeSeatType(value)?.replace(/-PwD$/,'')??null;
}
function jeeRankBasisLabel(seatType){
 if(seatType==='OPEN')return 'CRL';
 if(seatType==='OPEN-PwD')return 'CRL-PwD rank';
 return seatType+' rank';
}
function jeeKnownRankBasis(seatType,requested){
 if(seatType.endsWith('-PwD'))return 'pwd';
 return seatType==='OPEN'||requested==='air'?'air':'category';
}
function jeeRowRank(record,profile){
 const list=jeeSeatType(record.category);
 if(!list)return undefined;
 if(profile.exam==='advanced')return record.isPreparatory?undefined:profile.rankLists[list]??null;
 if(list==='OPEN-PwD')return profile.pwd?profile.openPwdRange:undefined;
 if(profile.pwd&&list===profile.seatType)return profile.pwdRange;
 if(profile.seatType==='OPEN-PwD')return undefined;
 if(list==='OPEN')return profile.airRange;
 if(list===profile.category)return profile.catRange;
 return undefined;
}
// END CONTINUOUS SCORE ENGINE
const NEET_CUTOFF_LABEL='2027 Projected Cutoff';
const ENGINEERING_CUTOFF_LABEL='2027 Projected Cutoff';
const RANK_MILESTONES=[1000000,500000,250000,100000,50000,25000,10000,5000,1000,500,100];
// Visualizations reuse the calculators' models; absent source scores stay absent.
function trajectoryTier(model){
 const rank=n(model.tierRank??model.rank),basis=model.tierRankLabel||model.rankLabel||'AIR';
 if(rank===null)return{value:model.noRankTitle||'Enter a valid input',detail:model.inputNote||'Your next milestone will appear here.'};
 const milestone=RANK_MILESTONES.find(value=>rank>value);
 if(!milestone)return{value:'Top 100 reached',detail:'Already within Top 100 '+basis+'. Rounded ranks can tie near the top.'};
 const goal='Top '+rankfmt(milestone)+' '+basis;
 if(model.rankOnly)return{value:rankfmt(rank-milestone)+' places',detail:'to '+goal+'. A marks jump needs a comparable score model.'};
 if(model.inputKind==='percentile'){
  let needed=Math.ceil((100-(milestone+.5-1e-9)/MAIN_POOL*100)*10000)/10000;
  while(mainAir(needed)>milestone)needed=Number((needed+.0001).toFixed(4));
  const jump=Math.max(0,Math.ceil((needed-model.percentile-1e-10)*10000)/10000);
  return{value:'+'+jump.toFixed(4)+' pp',detail:'to '+goal+' · '+needed.toFixed(4)+' percentile in the same model.'};
 }
 const target=model.points.find(point=>(point.rankRange?.avgRank??point.rank)<=milestone);
 if(!target)return{value:'Beyond this curve',detail:goal+' is not reached within this model'+(model.board!==undefined?' at '+model.board+'% board PCM':'')+'.'};
 const from=model.marks??inverseScore(model.evaluate,rank,model.min,model.max);
 if(from===null)return{value:rankfmt(rank-milestone)+' places',detail:'to '+goal+'. Entered rank is outside the supported model range.'};
 const jump=Math.max(0,Math.ceil((target.marks-from-1e-10)*100)/100);
 return{value:(model.marks===null?'~':'')+'+'+jump+' marks',detail:'to '+goal+' · target '+target.marks+'/'+model.max+' (first whole-mark target in this model).'};
}
function setupRankTrajectory(prefix,form,getModel){
 const panel=$(`#${prefix}-trajectory`),stats=$(`#${prefix}-stats`);if(!panel||!stats)return;
 let model=null,frame=0,plot=null,lastExplore=null;
 function readout(marks){
  if(!model?.points.length)return;
  const point=model.evaluate(marks);if(!point)return;
  if(lastExplore===point.marks)return;lastExplore=point.marks;
  const range=point.rankRange,average=range?.avgRank??point.rank;
  const message=`${point.marks}/${model.max} marks → ${model.rankLabel} ${range?`${rankfmt(range.minRank)} – ${rankfmt(range.maxRank)} · Avg ~${rankfmt(average)}`:`~${rankfmt(average)}`}${point.percentile!==null&&point.percentile!==undefined?` · ${point.percentile.toFixed(4)} percentile`:''}`;
  const output=panel.querySelector('.trajectory-readout');output.textContent=message;
  const control=panel.querySelector('.trajectory-control');control.value=point.marks;control.setAttribute('aria-valuetext',message);
  const cursor=panel.querySelector('[data-trajectory-cursor]');
  if(cursor&&plot){cursor.hidden=false;cursor.setAttribute('cx',plot.x(point.marks));cursor.setAttribute('cy',plot.y(average));cursor.style.display='';}
 }
 function update(){
  frame=0;lastExplore=null;model=getModel();if(!model){panel.hidden=true;stats.querySelector('.next-tier-card')?.remove();return;}
  const collegeStat=stats.querySelector('[data-college-count]')?.closest('.stat-card')?.outerHTML||model.emptyCollegeStat||stat('Eligible colleges','Run prediction','submit to refresh the college matches');
  if(model.summary)stats.innerHTML=model.summary.join('')+collegeStat;
  const tier=trajectoryTier(model),card=document.createElement('div');card.className='stat-card next-tier-card';
  card.innerHTML=`<span>Next tier / marks jump</span><strong class="next-tier-value">${esc(tier.value)}</strong><small class="next-tier-detail">${esc(tier.detail)}</small>`;
  stats.querySelector('.next-tier-card')?.remove();stats.insertBefore(card,stats.children[2]||null);
  panel.hidden=false;
  const heading=`<div class="trajectory-heading"><div><h2 id="${prefix}-trajectory-title">Rank trajectory</h2><p class="trajectory-subtitle">${esc(model.label)} · lower ranks are better</p></div></div>`;
  const description=`<p class="trajectory-note">${esc(model.caption)} Estimates update live; submit to refresh college matches. These are planning estimates, not admission guarantees.</p><p class="trajectory-note">${(model.sources||[]).map(([label,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join(' · ')}</p>`;
  if(!model.points.length){
   panel.innerHTML=heading+`<div class="trajectory-unavailable"><strong>${model.rank!==null?`You: ${esc(model.rankLabel)} ${rankfmt(model.rank)}`:esc(model.noRankTitle||'Enter a valid input')}</strong><p>${esc(model.inputNote||'No supported score curve is available for this input.')}</p></div>`+description;return;
  }
  const width=Math.max(360,Math.min(640,panel.clientWidth-48)),height=300,left=58,right=20,top=42,bottom=44,plotWidth=width-left-right,plotHeight=height-top-bottom;
  const maxRank=Math.max(100000,model.rankRange?.maxRank||model.rank||1,...model.points.map(point=>point.rankRange?.maxRank||point.rank)),logMax=Math.log10(maxRank);
  const x=marks=>left+(marks-model.min)/(model.max-model.min)*plotWidth,y=rank=>top+Math.log10(Math.max(1,rank))/logMax*plotHeight;
  plot={x,y,left,width:plotWidth};
  const path=model.points.map((point,i)=>`${i?'L':'M'}${x(point.marks).toFixed(2)},${y(point.rankRange?.avgRank??point.rank).toFixed(2)}`).join(' ');
  const bandPoints=model.points.filter(point=>point.rankRange);
  const bandPath=bandPoints.length>1?bandPoints.map((point,i)=>`${i?'L':'M'}${x(point.marks).toFixed(2)},${y(point.rankRange.minRank).toFixed(2)}`).join(' ')+bandPoints.slice().reverse().map(point=>`L${x(point.marks).toFixed(2)},${y(point.rankRange.maxRank).toFixed(2)}`).join(' ')+' Z':'';
  const yTicks=[1,100,1000,10000,100000,1000000].filter(rank=>rank<=maxRank);
  const compact=rank=>rank>=1000000?`${rank/1000000}M`:rank>=1000?`${rank/1000}K`:String(rank);
  const grid=yTicks.map(rank=>`<line class="trajectory-grid" x1="${left}" x2="${width-right}" y1="${y(rank)}" y2="${y(rank)}"/><text class="trajectory-axis-label" text-anchor="end" x="${left-9}" y="${y(rank)+5}">${compact(rank)}</text>`).join('');
  const xTicks=Array.from({length:5},(_,i)=>Math.round(model.min+(model.max-model.min)*i/4));
  const xLabels=xTicks.map(marks=>`<text class="trajectory-axis-label" text-anchor="middle" x="${x(marks)}" y="${height-23}">${marks}</text>`).join('');
  const markerMarks=model.marks??(model.rankOnly?null:inverseScore(model.evaluate,model.rank,model.min,model.max));
  const rankKnown=n(model.rank)!==null,pointKnown=rankKnown&&markerMarks!==null;
  let marker='';
  if(rankKnown){
   const markerText=`You: ${model.rankLabel} · Avg ~${rankfmt(model.rankRange?.avgRank??model.rank)}`,labelWidth=Math.min(plotWidth,markerText.length*(width<500?11.2:8)+18);
   const markerX=pointKnown?x(markerMarks):left+plotWidth/2,markerY=y(model.rankRange?.avgRank??model.rank),labelX=Math.max(left,Math.min(width-right-labelWidth,markerX-labelWidth/2)),labelY=Math.max(3,markerY-39);
   marker=(pointKnown?`<line class="trajectory-drop" x1="${markerX}" x2="${markerX}" y1="${markerY}" y2="${height-bottom}"/><circle class="trajectory-marker-halo" cx="${markerX}" cy="${markerY}" r="12"/><circle class="trajectory-marker" cx="${markerX}" cy="${markerY}" r="5"/>`:`<line class="trajectory-drop" x1="${left}" x2="${width-right}" y1="${markerY}" y2="${markerY}"/>`)+`<g class="trajectory-marker-label" transform="translate(${labelX},${labelY})"><rect width="${labelWidth}" height="31" rx="6"/><text x="9" y="21">${esc(markerText)}</text></g>`;
  }
  const unsupportedStart=model.points[model.points.length-1].marks;
  const gap=unsupportedStart<model.max?`<rect x="${x(unsupportedStart)}" y="${top}" width="${x(model.max)-x(unsupportedStart)}" height="${plotHeight}" fill="currentColor" opacity=".045"/>`:'';
  const chartMarkup=heading+`<svg class="trajectory-svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${prefix}-curve-title ${prefix}-curve-desc"><title id="${prefix}-curve-title">${esc(model.label)} marks versus ${esc(model.rankLabel)}</title><desc id="${prefix}-curve-desc">Logarithmic rank axis. ${rankKnown?`Your ${esc(model.rankLabel)} average is ${rankfmt(model.rankRange?.avgRank??model.rank)}.`:'Enter marks or a known rank to place your marker.'} The shaded band shows the modeled rank range. ${esc(model.inputNote||'')} Use the range control below to explore scores.</desc><defs><linearGradient id="${prefix}-rank-gradient" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#3b66ff"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient></defs>${grid}${gap}${bandPath?`<path d="${bandPath}" fill="url(#${prefix}-rank-gradient)" opacity=".16" stroke="none"/>`:''}<text class="trajectory-axis-title" x="${left}" y="18">${esc(model.rankLabel)} · log scale</text>${xLabels}<text class="trajectory-axis-title" text-anchor="middle" x="${left+plotWidth/2}" y="${height-2}">Marks (out of ${model.max})</text><path class="trajectory-line" d="${path}" stroke="url(#${prefix}-rank-gradient)"/>${marker}<circle data-trajectory-cursor class="trajectory-marker" r="4" style="display:none"/><rect class="trajectory-hit-area" x="${left}" y="${top}" width="${plotWidth}" height="${plotHeight}" fill="transparent"/></svg><label for="${prefix}-curve-explore" class="trajectory-subtitle">Explore the curve · drag, tap or use arrow keys</label><input class="trajectory-control" id="${prefix}-curve-explore" type="range" min="${model.points[0].marks}" max="${unsupportedStart}" step="${model.exploreStep??1}" value="${markerMarks??model.points[0].marks}" aria-label="Explore ${esc(model.label)} marks and rank"><p class="trajectory-readout" aria-live="polite"></p>${model.inputNote?`<p class="trajectory-note">${esc(model.inputNote)}</p>`:''}${description}`;
  // Keep the active range input in place while a Main marks drag redraws the pin.
  const slider=model.mainMarks && panel.querySelector('.trajectory-control');
  if(slider){
   const template=document.createElement('template');
   template.innerHTML=chartMarkup;
   const next=template.content.querySelector('.trajectory-control');
   while(slider.previousSibling)slider.previousSibling.remove();
   while(slider.nextSibling)slider.nextSibling.remove();
   while(next.previousSibling)slider.before(template.content.firstChild);
   next.remove();slider.after(template.content);
  }else panel.innerHTML=chartMarkup;
  readout(markerMarks??model.points[0].marks);
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(update);}
 form.addEventListener('input',schedule);form.addEventListener('change',schedule);
 window.addEventListener('resize',schedule,{passive:true});
 form.addEventListener('submit',()=>queueMicrotask(update));form.addEventListener('reset',()=>setTimeout(update,0));
 panel.addEventListener('input',event=>{
  if(!event.target.matches('.trajectory-control'))return;
  if(model.mainMarks){
   const marks=$('#jee-marks');marks.value=event.target.value;
   marks.dispatchEvent(new Event('input',{bubbles:true}));
  }else readout(Number(event.target.value));
 });
 panel.addEventListener('pointermove',event=>{
  const svg=event.target.closest('.trajectory-svg');if(!svg||!plot||!model?.points.length)return;
  const matrix=svg.getScreenCTM();if(!matrix)return;const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
  const local=point.matrixTransform(matrix.inverse());const marks=model.min+(local.x-plot.left)/plot.width*(model.max-model.min);
  const step=model.exploreStep??1;
  readout(Math.max(model.min,Math.min(model.max,Math.round(marks/step)*step)));
 });
 update();
}

function advancedSeatLists(seatType){
 const category=jeeCategoryBase(seatType);
 return [...new Set(['OPEN',category,...(seatType.endsWith('-PwD')?['OPEN-PwD',seatType]:[])])];
}
function advancedPreparatoryList(list){
 return list==='SC'||list==='ST'||list.endsWith('-PwD');
}
function advancedThresholdText(result){
 return result?'Aggregate '+result.aggregate.join('–')+'/360 · each combined subject '+result.subject.join('–')+'/120.':'';
}
function advancedJeeProfile(){
 const exam='advanced',inputKind=$('#jee-input-mode').value,difficulty=$('#jee-shift').value;
 const seatType=jeeSeatType($('#jee-category').value)??'OPEN',category=jeeCategoryBase(seatType);
 const selectedBasis=$('#jee-rank-basis').value;
 const basis=selectedBasis==='prep'&&advancedPreparatoryList(seatType)?'prep':jeeKnownRankBasis(seatType,selectedBasis);
 const model=advancedRankModels?.[difficulty],rankLists={},qualification={},prepLists=[];
 const profile={exam,inputKind,difficulty,seatType,category,basis,rankLists,qualification,prepLists,marks:null,
  air:null,entered:false,prepRank:null,error:'',status:'',detail:''};
 if(inputKind==='air'){
  const rank=validRank($('#jee-rank').value);
  if(rank===null){profile.error='Enter a positive whole-number official rank.';return profile;}
  if(basis==='prep')profile.prepRank=rank;
  else rankLists[basis==='air'?'OPEN':seatType]=exactRankRange(rank);
  profile.air=rankLists.OPEN?.avgRank??null;
  profile.entered=basis==='air';
  profile.status=basis==='prep'?'Official preparatory rank entered':'Official rank entered';
  profile.detail=basis==='prep'?'Only matching P-suffixed IIT cutoffs are compared. Allotment depends on vacancies and JoSAA rules.':
   'Only the entered rank list is matched. Other official ranks are not inferred.';
  return profile;
 }
 const marks=n($('#jee-marks').value);
 profile.marks=marks;
 if(!Number.isInteger(marks)||marks<0||marks>360){profile.error='Enter whole-number Advanced marks from 0 to 360.';return profile;}
 if(!model){profile.error='Advanced rank data is unavailable. You can still enter an official rank.';return profile;}
 const fields=['physics','chemistry','mathematics'].map(subject=>n($('#jee-advanced-'+subject)?.value));
 const filled=fields.filter(score=>score!==null).length;
 if(filled&&(!fields.every(score=>Number.isInteger(score)&&score<=120)||fields.reduce((sum,score)=>sum+score,0)!==marks)){
  profile.error='Enter all three whole-number subject totals (each at most 120) that add up to your aggregate, or leave all three blank.';
  return profile;
 }
 const subjects=filled?fields:null;
 if($('#jee-advanced-both-papers')?.checked===false){
  profile.status='Both papers are required';
  profile.detail='JAB does not issue a rank to a candidate who did not appear in both papers.';
  return profile;
 }
 const lists=advancedSeatLists(seatType);
 for(const list of lists){
  const result=advancedListAt(list,marks,difficulty,subjects);
  qualification[list]=result;
  if(result.rankRange)rankLists[list]=result.rankRange;
 }
 if(advancedPreparatoryList(seatType)){
  const possible=model.cases.filter((item,i)=>{
   const [aggregate,subject]=item.preparatoryCutoff;
   return !lists.some(list=>qualification[list].passes[i])&&marks>=aggregate&&(!subjects||subjects.every(score=>score>=subject));
  });
  if(possible.length){
   prepLists.push(...lists.filter(list=>advancedPreparatoryList(list)&&possible.some(item=>item.preparatoryCounts[list]>0)));
   const minima=model.cases.map(item=>item.preparatoryCutoff);
   const bounds=i=>[Math.min(...minima.map(c=>c[i])),Math.max(...minima.map(c=>c[i]))];
   profile.prepThreshold=advancedThresholdText({aggregate:bounds(0),subject:bounds(1)});
  }
 }
 profile.air=rankLists.OPEN?.avgRank??null;
 const crl=qualification.OPEN,active=qualification[seatType];
 let qualificationNote;
 if(crl.status==='below'&&Object.keys(rankLists).length){
  profile.status='Below expected CRL cutoff (Category-list eligible)';
  qualificationNote=Object.values(qualification).some(item=>item.status==='borderline')?
   'Category qualification is borderline. Final aggregate and subject minimums are set by JAB. No OPEN match uses CRL.':
   'Only the projected category lists shown below are used.';
 }else if(Object.values(qualification).some(item=>item.status==='borderline')){
  profile.status='Borderline qualification';
  qualificationNote='Some modeled thresholds are met. JAB publishes the final aggregate and subject minimums on result day.';
 }else if(active.status==='above'){
  profile.status='Above expected qualifying band';
  qualificationNote='The modeled aggregate and any entered subject totals meet the selected list’s thresholds.';
 }else if(prepLists.length){
  profile.status='Below regular cutoff · preparatory route possible';
  qualificationNote='Preparatory cutoffs are shown as references only. An official preparatory rank is needed for a direct comparison. '+profile.prepThreshold;
 }else{
  profile.status=seatType==='OPEN'?'Likely Below CRL Qualifying Cutoff':'Below expected qualifying cutoff';
  qualificationNote='No regular rank list meets the modeled thresholds for the entered scores.';
 }
 profile.detail=qualificationNote+' '+advancedThresholdText(active)+(subjects?'':' Subject totals are unverified; results assume each subject minimum is met.');
 return profile;
}

function advancedTrajectoryModel(p){
 const known=p.inputKind==='air',prep=p.basis==='prep'&&known;
 const list=known&&p.basis==='air'?'OPEN':p.seatType;
 const rankLabel=prep?jeeRankBasisLabel(list)+' (preparatory)':jeeRankBasisLabel(list);
 const range=p.rankLists[list],crl=p.rankLists.OPEN;
 const score=stat('Advanced marks',known?'Known rank':p.marks===null?'—':p.marks+'/360','Both papers combined · no percentile');
 const crlValue=crl?rangeText(crl):
  p.qualification.OPEN?.status==='below'?(Object.keys(p.rankLists).length?'Below expected CRL cutoff (Category-list eligible)':'Likely Below CRL Qualifying Cutoff'):'Unavailable';
 const summary=[score,stat(known&&crl?'Entered CRL':'Estimated CRL range',crlValue,
  p.qualification.OPEN?advancedThresholdText(p.qualification.OPEN):'CRL is only used for OPEN rows.')];
 if(p.seatType!=='OPEN'){
  const active=p.rankLists[p.seatType];
  summary.push(stat(prep?rankLabel:(known?'Entered ':'Estimated ')+jeeRankBasisLabel(p.seatType)+' range',prep&&p.prepRank?rankfmt(p.prepRank):rangeText(active),
   prep?'Official P list · historical comparisons only.':p.qualification[p.seatType]?advancedThresholdText(p.qualification[p.seatType]):'Only the entered list has an official rank.'));
 }
 const extra=Object.entries(p.rankLists).filter(([key])=>key!==p.seatType&&key!=='OPEN');
 let note=p.error||[p.status,p.detail].filter(Boolean).join('. ')||'Enter a score or official rank.';
 if(extra.length)note+=' Other estimated lists: '+extra.map(([key,band])=>jeeRankBasisLabel(key)+' '+rangeText(band)).join('; ')+'.';
 if(p.prepLists.length&&Object.keys(p.rankLists).length)note+=' Preparatory reference rows apply only if no regular rank is awarded.';
 summary.push(stat('Qualification',p.error?'Check input':p.status||'—',note));
 const evaluate=marks=>prep?null:advancedScorePoint(marks,p.difficulty,list);
 const points=prep?[]:Array.from({length:361},(_,m)=>evaluate(m)).filter(Boolean);
 return {
  label:'JEE Advanced · '+p.difficulty,min:0,max:360,points,evaluate,marks:known?null:p.marks,
  rank:range?.avgRank??p.prepRank,rankRange:range??null,rankLabel,inputKind:p.inputKind,rankOnly:prep||known,
  inputNote:note,noRankTitle:p.status||'No comparable rank',summary,entered:known,percentile:null,
  caption:'JAB historical rank lists with a 1,80,500–1,83,000 appeared-candidate scenario. The graph shows marks where the selected list is possible, assuming subject minimums are met. Admission and rank need official confirmation.',
  sources:[['JAB statistical reports','https://jeeadv.ac.in/reports.html'],['2026 qualifying marks','https://jeeadv.ac.in/documents/cutoffs_2026.pdf'],['JoSAA rank lists and cutoffs','https://josaa.nic.in/or-cr/']]
 };
}

function jeeProfile(){
 if($('#jee-exam').value==='advanced')return advancedJeeProfile();
 const exam=$('#jee-exam').value,inputKind=$('#jee-input-mode').value,difficulty=$('#jee-shift').value;
 const seatType=jeeSeatType($('#jee-category').value)??'OPEN';
 const category=jeeCategoryBase(seatType),pwd=seatType.endsWith('-PwD');
 const basis=jeeKnownRankBasis(seatType,$('#jee-rank-basis').value);
 let air=null,airRange=null,catRange=null,pwdRange=null,openPwdRange=null,marks=null,percentile=null,error='',point=null;
 if(inputKind==='marks'){
  marks=n($('#jee-marks').value);
  point=scoreEstimate(exam,marks,{difficulty});
  if(!point)error='Enter marks from 0 to '+(exam==='advanced'?360:300)+'.';
  else{marks=point.marks;airRange=point.rankRange;air=airRange.avgRank;percentile=point.percentile;}
 }else if(inputKind==='percentile'){
  percentile=n($('#jee-percentile').value);
  air=percentile===null?null:mainAir(percentile);
  airRange=air===null?null:mainAirRange(percentile,percentile);
  if(airRange)air=airRange.avgRank;
  if(exam!=='main'||air===null)error='Enter a JEE Main percentile from 0 to 100.';
 }else{
  const rank=validRank($('#jee-rank').value);
  if(rank===null)error='Enter a positive whole-number rank.';
  else if(basis==='pwd'){
   pwdRange=exactRankRange(rank);
   if(seatType==='OPEN-PwD')openPwdRange=pwdRange;
  }else if(basis==='category')catRange=exactRankRange(rank);
  else{air=rank;airRange=exactRankRange(rank);}
 }
 if(airRange&&(inputKind!=='air'||exam==='advanced'))catRange=categoryRankRange(airRange,category,exam);
 if(airRange&&exam==='main'&&inputKind!=='air'&&pwd){
  pwdRange=pwdRankRange(airRange,category);
  openPwdRange=seatType==='OPEN-PwD'?pwdRange:pwdRankRange(airRange,'OPEN');
 }
 return{exam,inputKind,seatType,category,difficulty,pwd,basis,air,airRange,catRank:catRange?.avgRank??null,catRange,pwdRange,openPwdRange,marks,percentile,point,error,rank:air,entered:inputKind==='air'&&basis==='air'};
}
function jeeTrajectoryModel(){
 const p=jeeProfile();
 if(p.exam==='advanced')return advancedTrajectoryModel(p);
 const main=true,max=300;
 const evaluate=marks=>scoreEstimate(p.exam,marks,{difficulty:p.difficulty,allowFractional:true});
 const categoryOnly=p.inputKind==='air'&&p.basis!=='air',rankBasis=jeeRankBasisLabel(p.seatType);
 const note=p.error||(categoryOnly?'An entered '+rankBasis+' is not converted into AIR.':p.inputKind==='marks'?'Shift difficulty changes the score model; state, category and gender do not change AIR.':'The plotted mark is a model-equivalent score, not a recovered raw mark.');
 const percentileText=p.point&&main?p.point.lowPercentile.toFixed(4)+' – '+p.point.highPercentile.toFixed(4):
  p.percentile===null?'Known rank':p.percentile.toFixed(4);
 const scoreText=main?percentileText:p.marks===null?'Known rank':p.marks+'/360';
 const scoreHelp=main?(p.point?'Mid: '+p.percentile.toFixed(4)+' · ':'')+'2027 pool scenario: 1.58–1.65M (mid 1.615M)':
  'Historical difficulty scenario; subject qualification also applies';
 const crlLabel=p.entered?'Entered CRL (AIR)':categoryOnly?'CRL (AIR) range':'Estimated CRL (AIR) range';
 const crlHelp=categoryOnly?'The entered rank applies only to its selected list.':
  p.seatType==='OPEN-PwD'?'Shown for reference · OPEN-PwD matches use CRL-PwD.':
  p.entered?'Exact known rank · used for OPEN seats':p.airRange?rangeAverageText(p.airRange)+' · used for OPEN seats':'Used for OPEN seats';
 const summary=[
  stat(main?'Percentile':'Advanced marks',p.error?'—':scoreText,scoreHelp),
  stat(crlLabel,p.error?'—':rangeText(p.airRange),crlHelp)
 ];
 if(p.seatType!=='OPEN'){
  const activeRange=p.pwd?p.pwdRange:p.catRange;
  let help;
  if(categoryOnly)help='Exact input · used only for the '+rankBasis+' list.';
  else if(p.pwd)help=main?'Wide planning band · use your official '+rankBasis+' when available.':'Enter your official '+rankBasis+'; Advanced marks do not estimate PwD ranks.';
  else if(!main)help='2025 category score tables; estimates are limited to supported anchors.';
  else if(p.entered)help='Known CRL uses OPEN rows only. Select Category rank to enter your reserved rank.';
  else help=mainCategoryRankModels?'2025–2026 category density · use your official category rank when available.':'Category model unavailable; official rank still works.';
  if(activeRange&&!categoryOnly)help='Mid: '+rankfmt(activeRange.avgRank)+' · '+help;
  summary.push(stat(p.seatType+' rank range',p.error?'—':rangeText(activeRange),help));
 }
 return{mainMarks:p.exam==='main'&&p.inputKind==='marks',label:(p.exam==='advanced'?'JEE Advanced':'JEE Main')+' · '+p.difficulty,min:0,max,points:scoreCurve(p.exam,{difficulty:p.difficulty}),evaluate,marks:p.error?null:p.marks,rank:p.error||categoryOnly?null:p.airRange?.avgRank??null,rankRange:categoryOnly?null:p.airRange,percentile:p.percentile,inputKind:p.inputKind,rankOnly:categoryOnly,rankLabel:'AIR',tierRank:p.error||!categoryOnly?null:p.pwdRange?.avgRank??p.catRange?.avgRank,tierRankLabel:categoryOnly?rankBasis:null,entered:p.entered,inputNote:note,summary,
 caption:p.exam==='main'?'2025–2026 75-question shift analysis. AIR bounds use candidate-pool scenarios of 1.58M, 1.615M and 1.65M. Category and PwD ranks are separate high-variance planning estimates; official ranks take precedence.':'Easy / Moderate / Tough reflect 2024 / 2025 / 2022 historical scenarios. Rank bands use at least ±8% (±10% for easy/tough), one-quarter of local one-mark rank density, or a 2√rank tie-spread floor, whichever is largest; these are not official confidence intervals. Full-range tails are modeled; this curve does not establish aggregate or subject qualification.',
 sources:p.exam==='main'?[['NTA normalization','https://jeemain.nta.ac.in/images/Jeemain-FAQ.pdf'],['2026 shift analysis','https://competishun.com/jee-main-2026-final-cutoff-marks-vs-percentile-shift-wise-analysis/']]:[['JEE Advanced 2025 report','https://jeeadv.ac.in/reports/2025.pdf'],['2024 report','https://jeeadv.ac.in/reports/2024.pdf'],['2022 report','https://jeeadv.ac.in/reports/2022.pdf']]};
}
const NEET_QUALIFICATION_LABELS={
 qualified:'Qualified',
 borderline:'Borderline Qualification Zone',
 below:'Likely Below NMC Qualifying Cutoff'
};
function neetQualification(marks,category,difficulty){
 const group=['OBC','SC','ST'].includes(category)?'reserved':'open';
 const [low,high]=neetScoreModel.curves[difficulty].qualifyingBands[group];
 const status=marks<low?'below':marks<high?'borderline':'qualified';
 return {status,label:NEET_QUALIFICATION_LABELS[status],low,high,percentile:neetScoreModel.qualificationPercentiles[group]};
}
function neetProfile(){
 const inputKind=$('#neet-input-mode').value,entered=inputKind==='rank';
 const difficulty=entered?'moderate':$('input[name="neet-difficulty"]:checked')?.value||'moderate';
 const marks=entered?null:n($('#neet-score').value);
 const category=$('#neet-category').value;
 const point=entered?null:scoreEstimate('neet',marks,{difficulty});
 const rankRange=entered?exactRankRange(validRank($('#neet-rank').value)):point?.rankRange??null;
 const rank=rankRange?.avgRank??null;
 const qualification=point?neetQualification(marks,category,difficulty):null;
 return{inputKind,entered,difficulty,category,marks,rank,rankRange,qualification,error:rank===null?'Enter whole-number marks from 0 to 720 or a positive whole AIR.':''};
}
function neetTrajectoryModel(){
 const p=neetProfile(),{difficulty,qualification}=p,curve=neetScoreModel.curves[difficulty];
 const evaluate=marks=>scoreEstimate('neet',marks,{difficulty,allowFractional:true});
 const [firstObserved,lastObserved]=curve.publishedScoreRange;
 const qualificationStat=qualification
  ?stat('Qualification estimate',qualification.label,`${qualification.percentile}th percentile · modeled cutoff ${qualification.low}–${qualification.high}/720. Check the official scorecard.`)
  :stat('Qualification',p.entered?'Check scorecard':'Enter a valid score',p.entered?'AIR alone does not confirm NEET qualification.':'');
 return{
  label:`NEET UG · ${NEET_DIFFICULTIES[difficulty]} (${curve.referenceYear} reference)`,
  min:0,max:720,exploreStep:.25,points:scoreCurve('neet',{difficulty}),evaluate,marks:p.error?null:p.marks,rank:p.rank,rankRange:p.rankRange,rankLabel:'AIR',entered:p.entered,inputKind:p.inputKind,
  summary:[stat('Score',p.entered?'Known AIR':p.error?'—':p.marks+'/720'),stat(p.entered?'Entered AIR':'Estimated AIR range',p.entered?rankfmt(p.rank):rangeText(p.rankRange),p.entered?'Official AIR input':rangeAverageText(p.rankRange)),qualificationStat],
  emptyCollegeStat:qualification?.status==='below'?stat('Matching colleges','0','Rank estimate only · qualification needed.'):stat('Matching colleges','Run prediction','Submit to compare college scenarios.'),
  inputNote:p.error||(p.entered?'The Moderate curve is shown for context; college matching uses your entered AIR unchanged.':
   p.marks<firstObserved||p.marks>lastObserved?'This score is outside the reference year’s published anchor range. The rank band is modeled here.':'Ties and the score distribution can move the actual AIR.'),
  caption:'Bands use historical evidence and a 2027 planning pool of 23.2–24.2 lakh (23.7 lakh midpoint), not a turnout forecast or statistical confidence interval. State and category filters do not rescale AIR.',
  sources:[...curve.sources,['NEET eligibility bulletin',neetScoreModel.bulletin]]
 };
}
function kcetProfile(){
 const exam=$('#kcet-exam').value,inputKind=$('#kcet-input-mode').value,board=n($('#kcet-board').value),marks=inputKind==='rank'?null:n($('#kcet-marks').value),point=inputKind==='rank'?null:scoreEstimate(exam,marks,{board});
 const rankRange=inputKind==='rank'?exactRankRange(validRank($('#kcet-rank').value)):point?.rankRange??null,rank=rankRange?.avgRank??null;
 return{exam,inputKind,board,marks,rank,rankRange,point,error:rank===null?(exam==='KCET'?'Enter board PCM (0–100%) and whole marks (0–180), or a positive whole rank.':'Enter whole COMEDK marks (0–180) or a positive whole rank.'):''};
}
function kcetTrajectoryModel(){
 const p=kcetProfile(),comedk=p.exam==='COMEDK',validBoard=p.board!==null&&p.board>=0&&p.board<=100,evaluate=marks=>scoreEstimate(p.exam,marks,{board:p.board,allowFractional:true});
 return{label:comedk?'COMEDK · modeled average shift':'KCET · '+(!validBoard?'enter board PCM':p.board+'% board PCM'),min:0,max:180,points:scoreCurve(p.exam,{board:p.board}),evaluate,board:comedk||!validBoard?undefined:p.board,marks:p.error?null:p.marks,rank:p.rank,rankRange:p.rankRange,rankOnly:!comedk&&!validBoard,rankLabel:comedk?'COMEDK rank':'KCET rank',entered:p.inputKind==='rank',inputKind:p.inputKind,
 summary:[stat(comedk?'COMEDK marks':'Composite score',p.inputKind==='rank'?'Known rank':p.point?(comedk?p.marks+'/180':p.point.composite.toFixed(2)+'%'):'—',comedk?'raw-score planning scenario':'50% board PCM + 50% test PCM'),stat(p.inputKind==='rank'?'Entered rank range':'Estimated rank range',rangeText(p.rankRange),rangeAverageText(p.rankRange)+(p.inputKind==='rank'?' · exact known rank':' · modeled spread')),stat('Category rank','Use exam rank',comedk?'GM / KKR compare with COMEDK rank':'KEA category cutoffs use common merit rank')],
 inputNote:p.error||(comedk?'COMEDK normalizes across sessions. This curve is a modeled average; a raw mark cannot determine an official normalized rank.':!validBoard?'Enter board PCM from 0 to 100 in Composite mode for a marks jump. Your known rank still works for college matching.':p.inputKind==='rank'?'Equivalent marks depend on the board PCM entered in Composite mode.':'Board PCM stays fixed as the test marks vary.'),
 caption:comedk?'Public score/rank bands disagree. This is an explicit planning scenario with bands of at least ±22%, one-quarter of local one-mark rank density, or a 2√rank tie-spread floor, whichever is largest; it is not an official COMEDK rank distribution.':'Equal PCM weighting follows KEA rules. The composite-to-rank density and 350,000-candidate scenario are modeled assumptions; bands use at least ±18%, one-quarter of local one-mark rank density, or a 2√rank tie-spread floor, whichever is largest, not an official KEA confidence interval.',
 sources:comedk?[['COMEDK 2026 brochure','https://mail.comedk.org/uploads/Information-brochure-2026-version-1.0.pdf'],['2026 score bands','https://www.collegedekho.com/exam/comedk-uget/rank-predictor'],['2025 score bands','https://collegedunia.com/articles/e-67-comedk-uget-marks-vs-rank-analysis'],['Public score bands','https://www.shiksha.com/engineering/articles/comedk-2026-marks-vs-rank-blogId-230113']]:[['KEA 2026 bulletin (mirror)','https://cdn-images.prepp.in/public/image/kcet-notification-2026-1772521039.pdf'],['KCET marks/rank bands','https://engineering.careers360.com/articles/kcet-marks-vs-rank'],['KCET composite score and rank bands','https://collegedunia.com/exams/kcet/marks-vs-rank']]};
}
function stateFor(name=''){
 const s=String(name).toLowerCase();const rules=[['tiruchirappalli|trichy','Tamil Nadu'],['calicut|kozhikode','Kerala'],['surathkal|karnataka','Karnataka'],['warangal','Telangana'],['bhubaneswar|rourkela','Odisha'],['hamirpur','Himachal Pradesh'],['jalandhar','Punjab'],['jaipur|malaviya','Rajasthan'],['kurukshetra','Haryana'],['agartala','Tripura'],['silchar','Assam'],['patna','Bihar'],['raipur','Chhattisgarh'],['durgapur','West Bengal'],['malda','West Bengal'],['jamshedpur','Jharkhand'],['bhopal','Madhya Pradesh'],['allahabad|prayagraj','Uttar Pradesh'],['srinagar','Jammu and Kashmir'],['surat','Gujarat'],['nagpur','Maharashtra'],['goa','Goa'],['delhi','Delhi'],['manipur','Manipur'],['meghalaya','Meghalaya'],['mizoram','Mizoram'],['nagaland','Nagaland'],['sikkim','Sikkim'],['uttarakhand','Uttarakhand'],['pondicherry|puducherry','Puducherry'],['arunachal','Arunachal Pradesh'],['andhra pradesh','Andhra Pradesh']];
 for(const [pattern,state] of rules)if(new RegExp(pattern,'i').test(s))return state;return ''
}
function makeId(prefix,r){if(prefix==='neet')return [prefix,r.college,r.course||r.program,r.quota==='State'?'SQ':r.quota,r.category].join('|');return [prefix,r.year,r.collegeCode||r.college,r.program||r.course,r.quota,r.category,r.gender||'',r.round||''].join('|')}
const choiceKey=prefix=>`campuskit-counseling-choices-${prefix}`;
function readChoices(prefix){try{return JSON.parse(localStorage.getItem(choiceKey(prefix))||'[]')}catch{return []}}
function writeChoices(prefix,items){localStorage.setItem(choiceKey(prefix),JSON.stringify(items))}
function csvValue(s){return `"${String(s??'').replace(/"/g,'""')}"`}
const collegePlacements = Object.create(null);
function placementFor(prefix, record) {
 const exam=prefix==='kcet'?(record.exam||(String(record.quota||'').includes('COMEDK')?'COMEDK':'KCET')):'JEE';
 return collegePlacements[`${exam}|${record.college}`]||record;
}
function placementSummary(report = {}) {
 return report.highestLpaDisplay?`<span class="placement-peak">${esc(report.highestLpaDisplay)}</span>`:'';
}
const NEET_FINANCIAL_FALLBACK='Verify on official college / counselling notice';
function verifiedNeetFinancials(row) {
 // A cutoff, eligibility or registry citation does not verify financial terms.
 // Only field-level citations checked against the official notice count here.
 const verified=field=>{
  const source=row.financialSources?.[field];
  return source && Number.isInteger(source.year) && /^https:\/\/\S+$/.test(source.url) ? row[field] : null;
 };
 const stipend=verified('internshipStipend'),bond=verified('serviceBond');
 return {
  annualFeeDisplay:verified('annualFeeDisplay'),
  annualFeeNumeric:n(verified('annualFeeNumeric')),
  internshipStipend:stipend,
  stipendNumeric:stipend?n(row.stipendNumeric):null,
  serviceBond:bond,
  hasBond:bond&&typeof row.hasBond==='boolean'?row.hasBond:null,
 };
}
function medicalValue(value) {
 return value===null||value===undefined||String(value).trim()===''?NEET_FINANCIAL_FALLBACK:String(value);
}
function medicalCollegeSummary(details, includeStipend = true) {
 const bondClass=details.hasBond===null?'':details.hasBond?' neet-bond-applies':' neet-no-bond';
 const bond=`<span class="neet-college-metric neet-bond-badge${bondClass}"><strong>Service Bond</strong> ${esc(medicalValue(details.serviceBond))}</span>`;
 const stipend=includeStipend?`<span class="neet-college-metric"><strong>Internship Stipend</strong> ${esc(medicalValue(details.internshipStipend))}</span>`:'';
 return `<span class="neet-college-summary">${stipend}<span class="neet-college-metric"><strong>Fee schedule</strong> ${esc(medicalValue(details.annualFeeDisplay))}</span>${bond}</span>`;
}
function downloadCsv(prefix,items){if(!items.length)return;if(prefix==='neet'){downloadNeetCsv(items);return}const cols=['priority','college','program','quota','category','closingRank','collegeHighestPackage','collegeHighestLpaNumeric','branchAveragePackage','branchAvgLpaNumeric','placementSource','source'];const lines=[cols.join(','),...items.map((x,i)=>{const placement=placementFor(prefix,x);return[i+1,x.college,x.program||x.course,x.quota,x.category,x.closingRank,placement.highestLpaDisplay,placement.highestLpaNumeric,x.branchAvgLpa,x.branchAvgLpaNumeric,placement.placementSource,x.source].map(csvValue).join(',')})];const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`campuskit-${prefix}-choice-list.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function downloadNeetCsv(items){
 const columns=['priority','college','state','city','course','collegeType','quota','category','cutoffLabel','projectedClosingAIR','historicalSourceYear','exactHistoricalClosingRank','model','internshipStipend','annualFeeDisplay','applicableAnnualFee','serviceBond','eligibilityNote','historicalSource','historicalSourceRound'];
 const lines=[columns.join(','),...items.map((row,i)=>{
  const financial=verifiedNeetFinancials(row),reference=row.historicalReference;
  return [i+1,row.college,row.state,row.city,row.course,row.collegeType,row.quotaLabel||row.counsellingQuota,row.category,NEET_CUTOFF_LABEL,row.closingRank,row.sourceYear??reference?.year,row.historicalClosingRank??reference?.closingRank,row.model,medicalValue(financial.internshipStipend),medicalValue(financial.annualFeeDisplay),financial.annualFeeNumeric,medicalValue(financial.serviceBond),row.eligibilityNote,reference?.source||row.source,reference?.round].map(csvValue).join(',');
 })];
 const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='campuskit-neet-choice-list.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderChoices(prefix){const items=readChoices(prefix),box=$(`#${prefix}-choice-list`),count=$(`#${prefix}-choice-count`);if(count)count.textContent=`${items.length} saved`;if(!box)return;box.innerHTML=items.length?items.map((x,i)=>`<div class="choice-item"><span class="choice-index">${i+1}</span><span><strong>${esc(x.college)}</strong><br><span class="small">${esc(x.program||x.course||'')} · ${esc(prefix==='neet'?(x.quotaLabel||x.quota):x.quota||'')} · ${esc(x.category||'')}</span>${prefix==='neet'?`<br><span class="small">${esc(NEET_CUTOFF_LABEL)} · ${x.available===false?'Route / intake unconfirmed':`AIR ${rankfmt(x.closingRank)}`}</span>`:''}</span><span class="choice-actions"><button type="button" data-choice-move="${i}" data-dir="-1" aria-label="Move up" ${i===0?'disabled':''}>↑</button><button type="button" data-choice-move="${i}" data-dir="1" aria-label="Move down" ${i===items.length-1?'disabled':''}>↓</button><button type="button" data-choice-remove="${i}" aria-label="Remove">×</button></span></div>`).join(''):'<p class="empty-state">No courses saved yet. Use ☆ in a course card to add choices.</p>'}
function initChoices(prefix,state){renderChoices(prefix);const box=$(`#${prefix}-choice-list`);box?.addEventListener('click',e=>{const move=e.target.closest('[data-choice-move]'),remove=e.target.closest('[data-choice-remove]');let a=readChoices(prefix);if(move){const i=+move.dataset.choiceMove,j=i+(+move.dataset.dir);if(j>=0&&j<a.length)[a[i],a[j]]=[a[j],a[i]];writeChoices(prefix,a);renderChoices(prefix)}if(remove){a.splice(+remove.dataset.choiceRemove,1);writeChoices(prefix,a);renderChoices(prefix)}});$(`#${prefix}-export-csv`)?.addEventListener('click',()=>downloadCsv(prefix,readChoices(prefix)));$(`#${prefix}-clear-choices`)?.addEventListener('click',()=>{writeChoices(prefix,[]);renderChoices(prefix)});$("[data-print-choices='"+prefix+"']")?.addEventListener('click',()=>{document.body.classList.add('campuskit-print-choices');window.print();setTimeout(()=>document.body.classList.remove('campuskit-print-choices'),1000)});document.body.addEventListener('click',e=>{const b=e.target.closest(`[data-save-choice][data-prefix="${prefix}"]`);if(!b)return;const rec=state.byId.get(b.dataset.saveChoice);if(!rec)return;let list=readChoices(prefix);const id=makeId(prefix,rec),at=list.findIndex(x=>makeId(prefix,x)===id);if(at>=0)list.splice(at,1);else list.push(rec);writeChoices(prefix,list);renderChoices(prefix);b.classList.toggle('saved',at<0);b.textContent=at<0?'★ Shortlisted':'☆ + Shortlist';b.setAttribute('aria-pressed',at<0?'true':'false');b.setAttribute('aria-label',at<0?'Remove from counseling choice list':'Add to counseling choice list')})}
function chanceFilter(prefix){return $(`[data-chance-filter].active`)?.dataset.chanceFilter||'all'}
function setupSearchAndFilters(prefix,state,draw){const q=$(`#${prefix}-search`);q?.addEventListener('input',draw);$$(`[data-chance-filter]`).forEach(b=>b.addEventListener('click',()=>{const group=b.closest('.chance-filters');group?.querySelectorAll('[data-chance-filter]').forEach(x=>x.classList.toggle('active',x===b));draw()}));if(prefix==='neet'){const sort=$('#neet-sort'),fee=$('#neet-max-fee');sort?.addEventListener('change',draw);fee?.addEventListener('input',draw)}else $(`#${prefix}-sort`)?.addEventListener('change',draw)}
function formatTrend(rec,year){const currentYear=Number(rec.year)||2025,previousYear=Number(rec.previousYear)||year||currentYear-1;if(rec.previousYearClosingRank)return `${previousYear} ${rankfmt(rec.previousYearClosingRank)} → ${currentYear} ${rankfmt(rec.closingRank)}`;return `${currentYear} cutoff reference`}
function neetTrendMarkup(rec){
 const reference=rec.historicalReference;
 const badge='<span class="trend trend-na cutoff-projection-badge">'+NEET_CUTOFF_LABEL+'</span>';
 if(!reference)return badge+' <span class="small">Planning assumption · no matching historical AIR</span>';
 const exact=rec.projectionMethod==='unchanged-historical-baseline';
 const round=String(reference.round||'').trim();
 const source=[reference.year,round,reference.source].filter(Boolean).join(' · ');
 const basis=exact?'Exact historical AIR':'Proxy anchor (not this category’s observed AIR)';
 return badge+' <span class="small">'+esc(basis+' '+rankfmt(reference.closingRank)+' · '+source)+'</span>';
}
function neetSeatQuotaPriority(record){const seat=String(record.seatQuota||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(['all india','open seat quota','govt quota','government quota'].some(x=>seat.includes(x)))return 0;if(['deemed paid','self financed merit'].some(x=>seat.includes(x)))return 1;if(seat.includes('management quota'))return 3;if(['employees state insurance','esi','nri','foreign'].some(x=>seat.includes(x)))return 4;return 2}
function neetRoundOrder(record){const round=String(record.round||'').toLowerCase();if(round.includes('stray'))return 100;if(round.includes('mop'))return 90;return Number(round.match(/round\s*(\d+)/)?.[1])||0}
function chooseNeetCutoff(records){return [...records].sort((a,b)=>neetSeatQuotaPriority(a.cutoff)-neetSeatQuotaPriority(b.cutoff)||neetRoundOrder(b.cutoff)-neetRoundOrder(a.cutoff)||Number(b.cutoff.closingRank||0)-Number(a.cutoff.closingRank||0)||String(a.cutoff.seatQuota||'').localeCompare(String(b.cutoff.seatQuota||'')))[0]}
function flattenNeetCutoffs(records){
 const grouped=new Map();
 const priority=cutoff=>Number(cutoff.status==='projected')*10000+Number(cutoff.year||0);
 for(const record of records)for(const cutoff of record.cutoffs||[]){
  const pool=cutoff.quota==='State'?'SQ':cutoff.quota;
  const key=JSON.stringify([record.college,record.course,pool,cutoff.category]),previous=grouped.get(key);
  if(!previous||priority(cutoff)>priority(previous.cutoff))grouped.set(key,{record,cutoff,pool});
 }
 return [...grouped.values()].map(({record,cutoff,pool})=>{
  const {cutoffs,historicalCutoffs,...details}=record;
  // The applicable fee must be sourced for this seat route, not inferred from the college's full schedule.
  const financialSources={...details.financialSources,annualFeeNumeric:cutoff.financialSources?.annualFeeNumeric};
  const row={...details,...cutoff,financialSources,year:2027,projectionYear:2027,yearLabel:NEET_CUTOFF_LABEL,course:record.course,program:record.course,type:record.collegeType,counsellingQuota:pool,quota:pool};
  return {...row,...verifiedNeetFinancials(row)};
 });
}
function syncNeetChoices(records){const saved=readChoices('neet');if(!Array.isArray(saved)||!saved.length)return;const rows=flattenNeetCutoffs(records),current=new Map(rows.map(r=>[makeId('neet',r),r])),aliases=new Map();for(const record of records)for(const alias of [record.college,record.sourceName,...(record.aliases||[]),...(record.historicalCutoffs||[]).map(c=>c.sourceCollege)].filter(Boolean))aliases.set(JSON.stringify([alias,record.course]),record.college);const seen=new Set(),updated=[];for(const old of saved){const college=aliases.get(JSON.stringify([old.college,old.course||old.program]))||old.college,key=makeId('neet',{...old,college}),row=current.get(key)||old;if(seen.has(key))continue;seen.add(key);updated.push(row)}writeChoices('neet',updated)}
function renderTable(prefix,state,renderer){const q=($(`#${prefix}-search`)?.value||'').trim().toLowerCase(),chance=chanceFilter(prefix),maxFee=prefix==='neet'&&!$('#neet-max-fee')?.disabled?n($('#neet-max-fee')?.value):null;let rows=state.rows.filter(r=>(!q||r._search.includes(q))&&(chance==='all'||r.chance===chance)&&(maxFee===null||(n(r.annualFeeNumeric)!==null&&n(r.annualFeeNumeric)<=maxFee)));const distanceSort=(a,b)=>(a._distance??Infinity)-(b._distance??Infinity);const descendingSort=key=>(a,b)=>{const x=n(a[key]),y=n(b[key]);return x===null?(y===null?distanceSort(a,b):1):y===null?-1:y-x||distanceSort(a,b)};if(prefix==='neet'){const sort=$('#neet-sort')?.value||'rank';if(sort==='fee')rows.sort((a,b)=>{const x=n(a.annualFeeNumeric),y=n(b.annualFeeNumeric);return x===null?(y===null?distanceSort(a,b):1):y===null?-1:x-y||distanceSort(a,b)});else if(sort==='stipend')rows.sort(descendingSort('stipendNumeric'));else if(sort==='bond')rows.sort((a,b)=>(a.hasBond===null?2:Number(a.hasBond))-(b.hasBond===null?2:Number(b.hasBond))||distanceSort(a,b));else rows.sort(compareNeetBestMatch)}else{const sort=$(`#${prefix}-sort`)?.value||'rank';if(sort==='branch-lpa')rows.sort(descendingSort('branchAvgLpaNumeric'));else if(sort==='peak-lpa')rows.sort(descendingSort('highestLpaNumeric'));else rows.sort(state.bestRankSort??distanceSort)}const total=rows.length,collegeTotal=new Set(rows.map(r=>r.college)).size,eligibleCollegeTotal=new Set(rows.filter(r=>r.chance!=='Reference only').map(r=>r.college)).size,limit=prefix==='neet'?700:400;renderer(rows.slice(0,limit));const count=$(`#${prefix}-stats [data-college-count]`);if(count)count.textContent=eligibleCollegeTotal.toLocaleString();return {total,collegeTotal,eligibleCollegeTotal,shown:Math.min(total,limit)}}
function saveButton(prefix,r){const id=makeId(prefix,r),saved=readChoices(prefix).some(x=>makeId(prefix,x)===id);return `<button class="save-choice ${saved?'saved':''}" type="button" data-prefix="${prefix}" data-save-choice="${esc(id)}" aria-label="${saved?'Remove from':'Add to'} counseling choice list" aria-pressed="${saved}">${saved?'★ Shortlisted':'☆ + Shortlist'}</button>`}
function rankChange(rank,closing){rank=n(rank);closing=n(closing);return rank&&closing?Math.abs(rank-closing)/closing:null}
function dedupeJeeSeatRows(rows,selectedCategory){
 const normal=value=>String(value??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const chanceOrder={'Safe':4,'Moderate':3,'Ambitious':2,'Outside range':1,'Reference only':0};
 const score=row=>[chanceOrder[row.chance]??-1,probabilityPercent(row._comparisonRank,row.closingRank)??-1,jeeCategoryBase(row.category)===selectedCategory?1:0];
 const preferred=(candidate,current)=>{
  const a=score(candidate),b=score(current);
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i];
  return false;
 };
 const groups=new Map();
 for(const row of rows){
  const key=[row.college,row.program||row.branch,row.branch,row.quota,row.gender,Boolean(row.isPreparatory),String(row.category||'').toUpperCase().includes('PWD')].map(normal).join('|');
  const current=groups.get(key);
  if(!current){groups.set(key,row);continue}
  if(preferred(row,current))groups.set(key,row);
 }
 return[...groups.values()];
}
function dedupeEstimatedMainSeatRows(rows){
 const order=['Reference only','Outside range','Ambitious','Moderate','Safe'];
 const normal=value=>String(value??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const matches=new Map();
 for(const row of rows){
  const key=JSON.stringify([row.collegeCode||row.college,row.program||row.branch,row.quota,row.gender].map(normal));
  const current=matches.get(key);
  if(!current||order.indexOf(row.chance)>order.indexOf(current.chance)||
     (row.chance===current.chance&&row._matchRatio<current._matchRatio)){
   matches.set(key,row);
  }
 }
 return [...matches.values()];
}
const mainMatchPriority={Safe:0,Moderate:0,Ambitious:1,'Outside range':2,'Reference only':3};
function compareEstimatedMainBestMatch(a,b){
 return mainMatchPriority[a.chance]-mainMatchPriority[b.chance]||
  Math.abs(a._matchRatio-1)-Math.abs(b._matchRatio-1);
}
function matchEstimatedMainRow(record,comparisonRange,closing){
 const list=jeeSeatType(record.category),pwd=list.endsWith('-PwD');
 const midpoint=comparisonRange.avgRank,estimatedCategory=list!=='OPEN';
 // Add a modest margin for modeled category ranks. OPEN and exact rank
 // inputs retain the existing comparison rules.
 const margin=Math.min(midpoint*.10,Math.max(midpoint*.05,(comparisonRange.maxRank-midpoint)*.25));
 const comparison=estimatedCategory?midpoint+margin:midpoint;
 // A small PwD pool can yield an unusually wide lower tail. Only let that
 // tail admit extra rows when the conservative midpoint is also nearby.
 const optimistic=comparisonRange.minRank<=closing&&(!pwd||comparison<=closing*1.35);
 const chance=record.isPreparatory?'Reference only':chanceFor(comparison,closing);
 if(chance==='Outside range'&&!optimistic)return null;
 return {
  ...record,chance,
  _comparisonRank:comparison,_comparisonRange:comparisonRange,_matchRatio:comparison/closing,
  _conservativeCategory:estimatedCategory,
  _optimisticReachable:optimistic&&comparison>closing,
  _distance:record.isPreparatory?Infinity:Math.abs(comparison-closing),
  rankBasis:jeeRankBasisLabel(list)+(estimatedCategory?' (estimate)':'')
 };
}
function matchAdvancedRow(record,profile){
 const list=jeeSeatType(record.category),closing=n(record.closingRank);
 if(!list||closing===null||closing<1)return null;
 const label=jeeRankBasisLabel(list);
 const prep=record.isPreparatory||/p$/i.test(String(record.closingRankLabel??'').trim());
 if(prep){
  const exact=profile.prepRank;
  if(exact!==null){
   if(list!==profile.seatType||exact>closing)return null;
  }else if(!profile.prepLists.includes(list))return null;
  return {...record,isPreparatory:true,chance:'Reference only',_comparisonRank:exact,
   _distance:exact===null?Infinity:closing-exact,rankBasis:label+' · preparatory (P)'};
 }
 const range=jeeRowRank(record,profile);
 if(!range)return null;
 const estimated=profile.inputKind==='marks';
 const midpoint=range.avgRank;
 const margin=estimated&&list.endsWith('-PwD')?Math.min(midpoint*.10,(range.maxRank-midpoint)*.25):0;
 const compared=midpoint+margin;
 const chance=chanceFor(compared,closing);
 const optimistic=estimated&&range.minRank<=closing&&compared<=closing*1.35;
 if(chance==='Outside range'&&!optimistic)return null;
 const borderline=profile.qualification[list]?.status==='borderline';
 return {...record,chance,_comparisonRank:compared,_comparisonRange:range,
  _optimisticReachable:optimistic&&compared>closing,_conservativeCategory:margin>0,
  _distance:Math.abs(compared-closing),
  rankBasis:label+(borderline?' (borderline)':estimated?' (estimate)':'')};
}
function attachSearch(r,prefix){r._search=[r.college,r.program,r.course,r.branch,r.city,r.state,r.quota,r.category,r.gender].filter(Boolean).join(' ').toLowerCase();return r}
const neetMatchOrder={Safe:0,Moderate:0,Ambitious:1,'Outside range':2,'Reference only':3};
function compareNeetBestMatch(a,b){
 return neetMatchOrder[a.chance]-neetMatchOrder[b.chance]||a._distance-b._distance;
}
function matchNeetRow(record,profile){
 if(profile.qualification?.status==='below')return null;
 // Some legacy category proxies point at an unreserved seat even when the
 // display route says AIQ. Do not turn those archived values into caste advantages.
 if(record.model==='historical-category-proxy'&&record.categoryBasis?.startsWith('Category planning proxy')&&
   /self.financed|deemed|management/i.test(record.historicalReference?.seatQuota||''))return null;
 const closing=n(record.closingRank);
 if(closing===null||closing<1)return null;
 const {rank,rankRange}=profile;
 const optimisticReachable=rankRange.minRank<=closing&&rank<=closing*1.35;
 const chance=chanceFor(rank,closing);
 if(chance==='Outside range'&&!optimisticReachable)return null;
 const borderline=profile.qualification?.status==='borderline';
 return attachSearch({...record,chance:borderline?'Reference only':chance,
  _optimisticReachable:!borderline&&optimisticReachable&&rank>closing,
  _distance:Math.abs(rank-closing)},'neet');
}
function matchCategory(dataValue,wanted){const x=String(dataValue||'').toUpperCase().trim(),w=String(wanted||'').toUpperCase().trim();return x===w||x.startsWith(`${w} `)||x.startsWith(`${w}(`)}
function toggleInputs(select,sets){const apply=()=>{for(const [selector,values] of Object.entries(sets))$$(selector).forEach(el=>{el.hidden=!values.includes(select.value);el.querySelectorAll('input,select').forEach(input=>input.disabled=el.hidden);})};select.addEventListener('change',apply);apply()}
function setupTwoStep(prefix,form,mode,directModes){const panel=$(`#${prefix}-result-panel`),view=$(`#${prefix}-view-colleges`),stats=$(`#${prefix}-stats`),submit=form.querySelector('button[type="submit"]'),direct=()=>directModes.includes(mode.value);function reset(){panel.hidden=true;view.disabled=true;stats.innerHTML='';submit.textContent=direct()?'Find colleges by known rank':'Estimate rank'}mode.addEventListener('change',reset);form.addEventListener('reset',()=>setTimeout(reset,0));view.addEventListener('click',()=>{if(view.disabled)return;panel.hidden=false;view.disabled=true;panel.scrollIntoView({behavior:'smooth',block:'start'})});reset();return{reset,complete(){if(direct()){panel.hidden=false;view.disabled=true}else{panel.hidden=true;view.disabled=false}}}}
function probabilityPercent(rank,closing){rank=n(rank);closing=n(closing);if(!rank||!closing)return null;return Math.max(5,Math.min(99,Math.round(50+280*(1-rank/closing))))}
function probabilityMarkup(rank,closing,chance,optimistic=false,conservative=false){
 const percent=probabilityPercent(rank,closing);
 const reach=optimistic?'<strong class="small">Optimistic rank bound reaches this cutoff</strong>':'';
 const basis=conservative?'Heuristic seat chance with category uncertainty margin':'Heuristic seat chance based on average rank';
 const outside=conservative?'Conservative category estimate is beyond the modeled match band':'Average rank is beyond the modeled match band';
 if(chance==='Outside range')return `${badge(chance)}${reach}<span class="small">${outside}</span>`;
 if(percent==null||chance==='Reference only')return `${badge(chance)}${reach}<span class="small">Chance not comparable across rank lists</span>`;
 return `<div class="course-chance"><div><strong>${percent}%</strong> chance ${badge(chance)}</div><span class="probability-track" role="meter" aria-label="${basis}" aria-valuemin="5" aria-valuemax="99" aria-valuenow="${percent}"><span class="probability-fill chance-${chance.toLowerCase()}" style="width:${percent}%"></span></span>${reach}</div>`;
}
function inferCity(name=''){const s=String(name).toLowerCase(),rules=[['tiruchirappalli|trichy','Tiruchirappalli'],['calicut|kozhikode','Kozhikode'],['surathkal','Surathkal'],['warangal','Warangal'],['bhubaneswar','Bhubaneswar'],['rourkela','Rourkela'],['hamirpur','Hamirpur'],['jalandhar','Jalandhar'],['jaipur','Jaipur'],['kurukshetra','Kurukshetra'],['agartala','Agartala'],['silchar','Silchar'],['patna','Patna'],['raipur','Raipur'],['durgapur','Durgapur'],['malda','Malda'],['jamshedpur','Jamshedpur'],['bhopal','Bhopal'],['allahabad|prayagraj','Prayagraj'],['srinagar','Srinagar'],['surat','Surat'],['nagpur','Nagpur'],['bengaluru|bangalore','Bengaluru'],['mysuru|mysore','Mysuru'],['mangaluru|mangalore','Mangaluru'],['belagavi|belgaum','Belagavi'],['hubballi|hubli','Hubballi'],['dharwad','Dharwad'],['new delhi|delhi','New Delhi'],['guwahati','Guwahati'],['chennai','Chennai'],['mumbai','Mumbai'],['pune','Pune'],['hyderabad','Hyderabad'],['kolkata','Kolkata'],['ahmedabad','Ahmedabad'],['kochi','Kochi'],['thiruvananthapuram|trivandrum','Thiruvananthapuram']];for(const [pattern,city] of rules)if(new RegExp(pattern,'i').test(s))return city;return ''}
function collegeLocation(r,prefix){const usable=value=>{const text=String(value??'').trim();return text&&!/^(?:location\s+(?:not\s+updated|not\s+published|unavailable|not\s+available|not\s+found)|(?:city|state|location)\s+(?:not\s+updated|unknown|unavailable)|not\s+updated|unknown|unavailable|n\/?a|none|null)$/i.test(text)?text:''},city=usable(r.city)||inferCity(r.college),stateName=usable(r.state)||usable(r.collegeState)||stateFor(r.college)||(prefix==='kcet'?'Karnataka':'');return [city,stateName].filter(Boolean).join(', ')||usable(r.instituteType)||usable(r.collegeType)||'All-India Institute'}
function collegeQuota(r,prefix){if(prefix==='jee')return r.quota==='HS'?'Home State':r.quota==='OS'?'Other State':r.quota==='AI'?'All India':r.quota;if(prefix==='neet')return r.quotaLabel||(['State','SQ'].includes(r.counsellingQuota)?'SQ — state counselling':'AIQ / open counselling');return r.quota==='HK'?'KCET · 371J / HK':'KCET / COMEDK'}
function renderCollegeCards(prefix,state,rows){
 const box=$(`#${prefix}-results`);
 if(!rows.length){box.innerHTML='<p class="empty-state">No matching courses. Check your rank basis and filters.</p>';return}
 const groups=new Map();
 for(const row of rows){const key=row.college||'College not named';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
 box.innerHTML=[...groups.entries()].map(([college,courses])=>{
  const first=courses[0],type=prefix==='jee'?(first.instituteType||'Engineering institute'):prefix==='neet'?(first.collegeType||'Medical college'):(first.exam==='COMEDK'?'Private Engineering':'Engineering college');
  const quotas=[...new Set(courses.map(r=>collegeQuota(r,prefix)))].join(' / '),courseKinds=new Set(courses.map(r=>String(r.program||r.course||r.branch||'').toUpperCase())),seenMedicalCourses=new Set();
  const stipends=prefix==='neet'?[...new Set(courses.map(r=>medicalValue(r.internshipStipend)))]:[];
  const stipendHighlight=prefix==='neet'?`<span class="placement-peak stipend-peak"><strong>Internship Stipend</strong> · ${esc(stipends.length===1?stipends[0]:'Varies by course')}</span>`:'';
  const medicalCardSummary=prefix==='neet'&&courseKinds.size===1?medicalCollegeSummary(first,false):'',collegePlacement=prefix==='neet'?null:placementFor(prefix,first);
  return `<details class="college-card" open><summary class="college-card-summary"><span class="college-card-title"><strong>${esc(college)}</strong><small>${esc(collegeLocation(first,prefix))} · ${esc(type)}</small>${medicalCardSummary}</span><span class="college-card-meta"><span>${esc(quotas)}</span>${prefix==='neet'?stipendHighlight:placementSummary(collegePlacement)}<span>${courses.length} course${courses.length===1?'':'s'}</span></span></summary><div class="course-list">${courses.map(r=>{
   const courseKey=String(r.program||r.course||r.branch||'').toUpperCase();let courseMedicalSummary='';
   if(prefix==='neet'&&courseKinds.size>1&&!seenMedicalCourses.has(courseKey)){courseMedicalSummary=medicalCollegeSummary(r,stipends.length>1);seenMedicalCourses.add(courseKey)}
   const branchPlacement=prefix==='neet'?'':`<div class="course-package"><span class="small">Branch Avg LPA</span><strong>${esc(r.branchAvgLpa?r.branchAvgLpa.replace(/^Avg:\s*/i,''):'Not listed')}</strong></div>`;
   const medicalNotes=prefix==='neet'?`<span class="small">${esc(r.categoryBasis||'')}</span><span class="small">${esc(r.eligibilityNote||'')}</span><span class="small">${esc(r.annualFeeNumeric===null?'Applicable annual fee':r.annualFeeBasis||'Applicable annual fee')}: ${esc(r.annualFeeNumeric===null?NEET_FINANCIAL_FALLBACK:'₹'+r.annualFeeNumeric.toLocaleString('en-IN')+'/year')}</span>`:'';
   return `<article class="${prefix==='neet'?'course-row':'course-row engineering-course-row'}"><div class="course-main"><strong>${esc(r.program||r.course||r.branch||'Course not named')}</strong><span class="small">${esc(r.branch||r.course||'')} · ${esc(collegeQuota(r,prefix))} · ${esc((prefix==='jee'?jeeSeatType(r.category)?.replace(/-PwD$/,' (PwD)'):r.category)||r.category||'Category not published')}${r.gender?` · ${esc(r.gender)}`:''}${r.rankBasis?` · ${esc(r.rankBasis)}`:''}</span>${medicalNotes}</div><div class="course-rank"><span class="small">${prefix==='neet'?'Projected closing AIR':'Closing rank'}</span><strong>${rankfmt(r.closingRank)}${prefix==='jee'&&r.instituteType==='IIT'&&r.isPreparatory?'P':''}</strong></div>${branchPlacement}<div class="course-probability">${prefix==='neet'?`${badge(r.chance)}${r._optimisticReachable?'<strong class="small">Optimistic rank bound reaches this cutoff</strong>':''}`:probabilityMarkup(r._comparisonRank??state.rank,r.closingRank,r.chance,r._optimisticReachable,r._conservativeCategory)}</div><div class="course-insights">${courseMedicalSummary}<span>${prefix==='neet'?neetTrendMarkup(r):trendMarkup(r)}</span></div><div class="course-save">${saveButton(prefix,r)}</div></article>`
  }).join('')}</div></details>`
 }).join('');
}


function bindProfileInvalidation(form,state,twoStep){
 const invalidate=()=>{state.rows=[];state.byId.clear();twoStep.reset();const error=form.querySelector('[data-profile-error]');if(error)error.hidden=true;};
 form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
 form.addEventListener('reset',()=>setTimeout(invalidate,0));
}
function profileError(prefix,message){
 const form=$('#'+prefix+'-form');let box=form.querySelector('[data-profile-error]');
 if(!box){box=document.createElement('p');box.className='notice';box.dataset.profileError='';box.setAttribute('role','alert');form.querySelector('.button-row').after(box);}
 box.textContent=message;box.hidden=false;
}
async function initJee(){
 const prefix='jee',form=$('#jee-form');if(!form)return;
 const state={rows:[],byId:new Map(),rank:null};let data,marksData;
 const categoryModel=load(MAIN_CATEGORY_DATASET).then(configureMainCategoryRanks).catch(error=>{
  console.warn('JEE Main category estimates unavailable:',error.message);
 });
 const advancedModel=load(ADVANCED_RANK_DATASET).then(configureAdvancedRankModels).catch(error=>{
  console.warn('JEE Advanced estimates unavailable:',error.message);
 });
 try{[data,marksData]=await Promise.all([load('josaa-cutoffs.json'),load('jee-marks-percentile.json'),categoryModel,advancedModel]);configureMainModels(marksData);}catch(error){status($('#jee-result-note'),error.message);return;}
 const exam=$('#jee-exam'),mode=$('#jee-input-mode'),home=$('#jee-home-state'),marks=$('#jee-marks'),shift=$('#jee-shift'),basis=$('#jee-rank-basis'),twoStep=setupTwoStep(prefix,form,mode,['air']);
 const lowScoreNote=$('#jee-low-score-note'),pwdEstimateNote=$('#jee-pwd-estimate-note');
 const category=$('#jee-category'),knownRank=$('#jee-rank');
 const advancedQualification=$('#jee-advanced-qualification');
 let standardRankBasis='category',previousRankList=null,advancedPrepSelected=false;
 function updateLowScoreNote(){
  const score=n(marks.value);
  const show=exam.value==='main'&&mode.value==='marks'&&Number.isInteger(score)&&score>=0&&score<=35;
  lowScoreNote.hidden=!show;
 }
 function updateForm(event){
  const advanced=exam.value==='advanced';
  const seatType=category.value,pwd=seatType.endsWith('-PwD');
  const canUsePrep=advanced&&advancedPreparatoryList(seatType);
  if(event?.target===basis){
   advancedPrepSelected=basis.value==='prep'&&canUsePrep;
   if(!pwd&&seatType!=='OPEN'&&basis.value!=='prep')standardRankBasis=basis.value;
  }
  if(!canUsePrep)advancedPrepSelected=false;
  const activeBasis=advancedPrepSelected?'prep':jeeKnownRankBasis(seatType,standardRankBasis);
  for(const option of basis.options){
   const allowed=option.value==='prep'?canUsePrep:pwd?option.value==='pwd':option.value==='air'||(seatType!=='OPEN'&&option.value==='category');
   option.hidden=!allowed;
   option.disabled=!allowed;
   if(option.value==='pwd'&&pwd)option.textContent=jeeRankBasisLabel(seatType);
   if(option.value==='category'&&!pwd&&seatType!=='OPEN')option.textContent=jeeRankBasisLabel(seatType);
  }
  basis.value=activeBasis;
  const rankList=activeBasis==='air'?'OPEN':seatType;
  const rankKey=exam.value+'|'+rankList+(activeBasis==='prep'?'|prep':'');
  if(previousRankList!==null&&previousRankList!==rankKey)knownRank.value='';
  previousRankList=rankKey;
  mode.querySelector('[value="percentile"]').hidden=advanced;
  if(advanced&&mode.value==='percentile')mode.value='marks';
  advancedQualification.hidden=!(advanced&&mode.value==='marks');
  advancedQualification.disabled=advancedQualification.hidden;
  mode.querySelector('[value="marks"]').textContent=advanced?'Expected Advanced marks + paper difficulty':'Expected Main marks + shift';
  $('.jee-marks-field').hidden=mode.value!=='marks';
  $('.jee-shift-field').hidden=false;
  $('.jee-percentile-field').hidden=advanced||mode.value!=='percentile';
  $('.jee-air-field').hidden=mode.value!=='air';
  marks.disabled=mode.value!=='marks';$('#jee-percentile').disabled=advanced||mode.value!=='percentile';$('#jee-rank').disabled=mode.value!=='air';basis.disabled=mode.value!=='air';
  marks.max=advanced?'360':'300';marks.step='1';
  if(!advanced)$('#jee-percentile').step='any';
  if(!advanced&&n(marks.value)>300)marks.value='300';
  $('#jee-marks-label').textContent='Expected JEE '+(advanced?'Advanced marks (out of 360)':'Main marks (out of 300)');
  $('#jee-shift-label').textContent=(advanced?'Historical paper difficulty':'Shift difficulty')+' / equivalent-score curve';
  $('#jee-home-state-field').hidden=advanced;home.disabled=advanced;home.required=!advanced;
  const note=$('#jee-advanced-quota-note');note.hidden=!advanced;
  if(advanced)form.querySelector('.button-row').before(note);
  else $('#jee-home-state-field').append(note);
  $('#jee-rank-label').textContent=activeBasis==='prep'?'Known '+rankList+' preparatory rank':
   activeBasis==='air'?'Known All India Rank (CRL)':'Known '+jeeRankBasisLabel(rankList);
  knownRank.placeholder=activeBasis==='prep'?'Rank number without the P suffix':'Enter the rank from the selected list';
  pwdEstimateNote.hidden=advanced||!pwd||mode.value==='air';
  updateLowScoreNote();
 }
 marks.addEventListener('input',updateLowScoreNote);
 marks.addEventListener('change',()=>{
  const value=n(marks.value);
  if(exam.value==='main'&&value!==null)marks.value=String(Math.max(0,Math.min(300,value)));
  updateLowScoreNote();
 });
 exam.addEventListener('change',updateForm);mode.addEventListener('change',updateForm);
 category.addEventListener('change',updateForm);basis.addEventListener('change',updateForm);
 form.addEventListener('reset',()=>setTimeout(()=>{
  standardRankBasis='category';previousRankList=null;advancedPrepSelected=false;updateForm();
 },0));updateForm();
 function draw(){
  const result=renderTable(prefix,state,rows=>renderCollegeCards(prefix,state,rows));
  status($('#jee-result-note'),result.total.toLocaleString()+' course rows across '+result.eligibleCollegeTotal.toLocaleString()+' comparable colleges. Each row shows its seat type and rank basis.');
  return result;
 }
 setupSearchAndFilters(prefix,state,draw);initChoices(prefix,state);bindProfileInvalidation(form,state,twoStep);
 form.addEventListener('submit',event=>{
  event.preventDefault();twoStep.reset();
  const profile=jeeProfile();if(profile.error){profileError(prefix,profile.error);return;}
  if(profile.exam==='main'&&!home.value){profileError(prefix,'Choose your Class XII state code of eligibility.');return;}
  state.rank=profile.air;state.air=profile.air;state.categoryRank=profile.catRank;
  const branches=$$('input[name="jee-branch"]:checked').map(el=>el.value),female=$('#jee-gender').value.startsWith('Female');
  const mainEstimate=profile.exam==='main'&&profile.inputKind!=='air';
  state.bestRankSort=mainEstimate?compareEstimatedMainBestMatch:null;
  const matchedRows=data.records.flatMap(record=>{
   if(!jeeQuotaMatches(record,profile.exam,home.value)||!jeePoolMatches(record.gender,female))return[];
   if(branches.length&&!branches.includes(record.branch))return[];
   if(profile.exam==='advanced'){
    const row=matchAdvancedRow(record,profile);
    return row?[attachSearch(row,prefix)]:[];
   }
   const comparisonRange=jeeRowRank(record,profile),comparison=comparisonRange?.avgRank,closing=n(record.closingRank);if(!comparisonRange||closing===null||closing<1)return[];
   if(mainEstimate){
    const row=matchEstimatedMainRow(record,comparisonRange,closing);
    return row?[attachSearch(row,prefix)]:[];
   }
   const optimisticReachable=comparisonRange.minRank<=closing,chance=record.isPreparatory?'Reference only':chanceFor(comparison,closing);if(chance==='Outside range'&&!optimisticReachable)return[];
   const row={...record,chance,_comparisonRank:comparison,_comparisonRange:comparisonRange,_optimisticReachable:optimisticReachable&&comparison>closing,_distance:comparison===null||record.isPreparatory?Infinity:Math.abs(comparison-closing),rankBasis:jeeRankBasisLabel(jeeSeatType(record.category))};
   return[attachSearch(row,prefix)];
  });
  state.rows=mainEstimate?dedupeEstimatedMainSeatRows(matchedRows):dedupeJeeSeatRows(matchedRows,profile.category);
  state.byId=new Map(state.rows.map(row=>[makeId(prefix,row),row]));const result=draw();
  const matchHelp=profile.exam==='advanced'?'Only comparable Advanced rank lists are matched; preparatory rows are reference only':
   mainEstimate&&profile.pwd?'PwD stretches require both an optimistic bound that reaches the cutoff and a nearby modeled midpoint':
   'average rank within 20% or optimistic range reaches cutoff; reference-only rows excluded';
  $('#jee-stats').innerHTML=stat('Eligible colleges',result.eligibleCollegeTotal.toLocaleString(),matchHelp);
  twoStep.complete();
 });
 setupRankTrajectory(prefix,form,jeeTrajectoryModel);
}
async function initNeet(){
 const prefix='neet',form=$('#neet-form');if(!form)return;
 const state={rows:[],byId:new Map(),rank:null,borderline:false};let data;
 try{
  const [cutoffs,scores]=await Promise.all([load('neet-cutoffs.json'),load(NEET_SCORE_DATASET)]);
  configureNeetScoreRanks(scores);data=cutoffs;
 }catch(error){profileError(prefix,error.message);return;}
 syncNeetChoices(data.records);
 const allRows=flattenNeetCutoffs(data.records),mode=$('#neet-input-mode'),twoStep=setupTwoStep(prefix,form,mode,['rank']);
 const offeredRows=allRows.filter(row=>row.available!==false);
 const sortFields={fee:'annualFeeNumeric',stipend:'stipendNumeric',bond:'hasBond'};
 for(const [sort,field] of Object.entries(sortFields)){
  const enabled=offeredRows.some(row=>row[field]!==null);
  $('#neet-sort option[value="'+sort+'"]').disabled=!enabled;
  if(sort==='fee')$('#neet-max-fee').disabled=!enabled;
 }
 toggleInputs(mode,{'.neet-marks-field':['marks'],'.neet-rank-field':['rank']});
 const scoreInput=$('#neet-score'),lowNote=$('#neet-low-score-note'),warning=$('#neet-qualification');
 function updateMarksHints(){
  const profile=neetProfile(),q=profile.qualification;
  lowNote.hidden=!q||profile.marks>60;
  if(lowNote.hidden)scoreInput.removeAttribute('aria-describedby');
  else scoreInput.setAttribute('aria-describedby',lowNote.id);
  warning.hidden=!q||q.status==='qualified';
  if(warning.hidden)return;
  status(warning.querySelector('strong'),q.label);
  status(warning.querySelector('p'),q.status==='below'
   ?'Your AIR estimate is shown, but college matches are withheld. NEET qualification is required for MBBS and BDS, including private management and deemed university seats.'
   :'Your score is inside the modeled qualifying band. College rows are shown for reference only; private management and deemed university seats also require NEET qualification. Check your official scorecard.');
 }
 form.addEventListener('input',updateMarksHints);form.addEventListener('change',updateMarksHints);
 updateMarksHints();
 function draw(){
  const result=renderTable(prefix,state,rows=>renderCollegeCards(prefix,state,rows));
  const note=state.borderline?' colleges shown for reference only; qualification is uncertain.':' colleges in the rank comparison. Optimistic rank-bound matches are marked. Category and state filters do not rescale AIR.';
  status($('#neet-result-note'),result.collegeTotal.toLocaleString()+note);
  return result;
 }
 setupSearchAndFilters(prefix,state,draw);initChoices(prefix,state);bindProfileInvalidation(form,state,twoStep);
 form.addEventListener('reset',()=>setTimeout(()=>{mode.dispatchEvent(new Event('change'));$('#neet-search').value='';$('#neet-max-fee').value='';$('#neet-sort').value='rank';$$('#neet-result-panel [data-chance-filter]').forEach(button=>button.classList.toggle('active',button.dataset.chanceFilter==='all'));},0));
 form.addEventListener('submit',event=>{
  event.preventDefault();twoStep.reset();
  const profile=neetProfile(),{category,qualification}=profile;
  const stateName=$('#neet-state').value,quota=$('#neet-quota').value,course=$('#neet-course').value;
  if(profile.error){profileError(prefix,profile.error);return;}
  if(qualification?.status==='below'){
   state.rows=[];state.byId.clear();
   return;
  }
  if(quota==='SQ'&&!stateName){profileError(prefix,'Choose your domicile state to see state-quota scenarios.');return;}
  state.rank=profile.rank;
  state.borderline=qualification?.status==='borderline';
  state.rows=allRows.flatMap(record=>{
   if(record.available===false||!['UR',category].includes(record.category)||record.rankBasis!=='NEET All India Rank'||n(record.closingRank)===null)return[];
   if(course==='BDS'&&record.course!=='BDS')return[];
   if(['Govt MBBS','Deemed/Private'].includes(course)&&record.course!=='MBBS')return[];
   if(course==='Govt MBBS'&&!['Govt MBBS','AIIMS / Central Govt'].includes(record.collegeType))return[];
   if(course==='Deemed/Private'&&record.collegeType!=='Deemed / Private')return[];
   if(quota!=='all'&&record.counsellingQuota!==quota)return[];
   if(record.counsellingQuota==='SQ'&&(!stateName||normalizeState(record.state)!==normalizeState(stateName)))return[];
   const match=matchNeetRow(record,profile);
   return match?[match]:[];
  });
  state.byId=new Map(state.rows.map(row=>[makeId(prefix,row),row]));const result=draw();
  $('#neet-stats').innerHTML=stat('Matching colleges',result.eligibleCollegeTotal.toLocaleString(),state.borderline?'Reference only · qualification uncertain.':'UR/open + selected category; AIR comparison');
  twoStep.complete();
 });
 setupRankTrajectory(prefix,form,neetTrajectoryModel);
}
function kcetCategoryMatch(actual,wanted,rural,kannada,exam){
 const a=String(actual||'').toUpperCase();
 if(exam==='COMEDK')return a==='GM'||(wanted==='KKR'&&a.includes('KKR'));
 if(a==='GM'||a===wanted)return true;
 const allowed=new Set(['GM',wanted]);
 for(const base of ['GM',wanted]){
  const stem=base==='GM'?'GM':base.slice(0,-1);
  if(rural)allowed.add(stem+'R');if(kannada)allowed.add(stem+'K');
 }
 return allowed.has(a);
}
async function initKcet(){
 const prefix='kcet',form=$('#kcet-form');if(!form)return;const state={rows:[],byId:new Map(),rank:null};let data;
 try{data=await load('kcet-cutoffs.json');}catch(error){status($('#kcet-result-note'),error.message);return;}
 const exam=$('#kcet-exam'),mode=$('#kcet-input-mode'),category=$('#kcet-category'),twoStep=setupTwoStep(prefix,form,mode,['rank']);
 const hasKkr=data.comedk.some(row=>String(row.category||'').toUpperCase().includes('KKR'));
 function updateForm(){
  const comedk=exam.value==='COMEDK',estimate=mode.value!=='rank';
  $('.kcet-board-field').hidden=comedk||!estimate;$('.kcet-marks-field').hidden=!estimate;$('.kcet-rank-field').hidden=estimate;
  $('#kcet-board').disabled=comedk||!estimate;$('#kcet-marks').disabled=!estimate;$('#kcet-rank').disabled=estimate;$('#kcet-marks').step='1';
  $('#kcet-marks-label').textContent=(comedk?'COMEDK':'KCET')+' score (out of 180)';
  mode.querySelector('[value="composite"]').textContent=comedk?'Expected COMEDK marks':'KCET + board PCM composite';
  for(const option of category.options){option.disabled=comedk?!['GM','KKR'].includes(option.value)||(option.value==='KKR'&&!hasKkr):option.value==='KKR';}
  if(category.selectedOptions[0]?.disabled)category.value='GM';
  for(const id of ['kcet-hk','kcet-rural','kcet-kannada'])$('#'+id).disabled=comedk;
  $('#kcet-hk').closest('fieldset').hidden=comedk;
  const note=$('#kcet-comedk-data-note');note.hidden=!comedk||hasKkr;note.textContent='Published KKR cutoffs are unavailable in this dataset; only GM seat rows can be compared.';
 }
 exam.addEventListener('change',updateForm);mode.addEventListener('change',updateForm);form.addEventListener('reset',()=>setTimeout(updateForm,0));updateForm();
 function draw(){const result=renderTable(prefix,state,rows=>renderCollegeCards(prefix,state,rows));status($('#kcet-result-note'),result.total.toLocaleString()+' course rows across '+result.eligibleCollegeTotal.toLocaleString()+' colleges. Matches use the average exam rank; optimistic rank-bound matches are marked. Category and regional eligibility select seat rows without changing rank.');return result;}
 setupSearchAndFilters(prefix,state,draw);initChoices(prefix,state);bindProfileInvalidation(form,state,twoStep);
 form.addEventListener('submit',event=>{
  event.preventDefault();twoStep.reset();const profile=kcetProfile();if(profile.error){profileError(prefix,profile.error);return;}
  state.rank=profile.rank;
  const wants=$$('input[name="kcet-branch"]:checked').map(el=>el.value),rural=$('#kcet-rural').checked,kannada=$('#kcet-kannada').checked,hk=$('#kcet-hk').checked;
  state.rows=(profile.exam==='KCET'?data.kea:data.comedk).flatMap(record=>{
   if(profile.exam==='KCET'&&record.quota==='HK'&&!hk)return[];
   if(!kcetCategoryMatch(record.category,category.value,rural,kannada,profile.exam))return[];
   if(wants.length&&!wants.includes(record.branch))return[];
   const closing=n(record.closingRank);if(!closing||closing<1)return[];
   const optimisticReachable=profile.rankRange.minRank<=closing,chance=chanceFor(profile.rank,closing);if(chance==='Outside range'&&!optimisticReachable)return[];
   return[attachSearch({...record,exam:profile.exam,chance,_optimisticReachable:optimisticReachable&&profile.rank>closing,_comparisonRank:profile.rank,_comparisonRange:profile.rankRange,_distance:Math.abs(profile.rank-closing)},prefix)];
  });
  state.byId=new Map(state.rows.map(row=>[makeId(prefix,row),row]));const result=draw();
  $('#kcet-stats').innerHTML=stat('Eligible colleges',result.eligibleCollegeTotal.toLocaleString(),'general + eligible category/regional seats');
  twoStep.complete();
 });
 setupRankTrajectory(prefix,form,kcetTrajectoryModel);
}

document.addEventListener('DOMContentLoaded',()=>{const kind=$('.predictor')?.dataset.predictor;if(!kind)return;const run={jee:initJee,neet:initNeet,kcet:initKcet}[kind];run?.().catch(e=>{const note=$(`#${kind}-result-note`);status(note,e.message)})});
})();
