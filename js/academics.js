/* CampusKit academic tools. Data stays on this browser. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = input => input.value.trim() === '' ? NaN : Number(input.value);
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const write = (key, data, status) => {
    try { localStorage.setItem(key, JSON.stringify(data)); if(status) status.textContent = 'Saved in this browser'; }
    catch { if(status) status.textContent = 'Storage unavailable · changes only last this visit'; }
  };
  function attendance() {
    if (!$('attendance-form')) return;
    const key = 'campuskit-attendance-v2', saved = read(key);
    let subjects = Array.isArray(saved?.subjects) ? saved.subjects.filter(s => typeof s.id === 'string' && typeof s.name === 'string' && Number.isInteger(s.held) && s.held >= 0 && s.held <= 1000000 && Number.isInteger(s.attended) && s.attended >= 0 && s.attended <= s.held).map(s => ({id:s.id,name:s.name.slice(0,60),held:s.held,attended:s.attended})) : [];
    let target = Number.isFinite(saved?.target) && saved.target >= 1 && saved.target <= 100 ? Math.round(saved.target*10)/10 : 75, editing = null, targetValid = true;
    $('attendance-target').value = [75,80,85].includes(target) ? String(target) : 'custom';
    $('attendance-custom').value = target;
    $('attendance-custom-wrap').hidden = $('attendance-target').value !== 'custom';
    const persist = () => write(key,{subjects,target},$('attendance-save'));
    function stats(held,attended) {
      const pct = held ? 100 * attended / held : null;
      // Threshold is stored in tenths of one percent. Compare integers, not rounded percentages.
      const units = Math.round(target * 10), margin = 1000 * attended - units * held;
      const bunk = held ? Math.max(0,Math.floor(margin / units)) : 0;
      const recover = margin >= 0 ? 0 : units === 1000 ? Infinity : Math.ceil(-margin / (1000 - units));
      return {pct,bunk,recover,safe:held > 0 && margin >= 0, margin};
    }
    function validInputs() {
      const held=number($('held')), attended=number($('attended'));
      return Number.isInteger(held) && held>=0 && held<=1000000 && Number.isInteger(attended) && attended>=0 && attended<=held ? {held,attended} : null;
    }
    function scopeData() {
      const scope=$('attendance-scope').value;
      if(scope==='quick') return validInputs();
      if(scope==='overall') return subjects.reduce((a,s)=>({held:a.held+s.held,attended:a.attended+s.attended}),{held:0,attended:0});
      return subjects.find(s=>s.id===scope) || {held:0,attended:0};
    }
    function renderMeter() {
      $('attendance-next-value').value=$('attendance-next').value;
      if(!targetValid){
        ['attendance-percent','attendance-bunk','attendance-recover'].forEach(id=>$(id).textContent='—');
        $('attendance-fraction').textContent='Choose a valid target';$('attendance-status').textContent='Check target';$('attendance-status').dataset.tone='warn';
        $('attendance-gauge').style.setProperty('--gauge-value','0%');$('attendance-gauge').removeAttribute('aria-valuenow');$('attendance-gauge').setAttribute('aria-valuetext','Invalid attendance target');
        $('attendance-result').textContent='Target must be 1–100%, with at most one decimal place.';$('attendance-whatif').textContent='Set a valid target to simulate classes.';return;
      }
      const d=scopeData();
      if(!d) {
        $('attendance-error').textContent='Enter whole class counts. Attended cannot exceed classes held.';
        ['attendance-percent','attendance-bunk','attendance-recover'].forEach(id=>$(id).textContent='—');
        $('attendance-fraction').textContent='Check your class counts';
        $('attendance-status').textContent='Check inputs'; $('attendance-status').dataset.tone='warn';
        $('attendance-gauge').style.setProperty('--gauge-value','0%');
        $('attendance-gauge').removeAttribute('aria-valuenow');$('attendance-gauge').setAttribute('aria-valuetext','Invalid class counts');
        $('attendance-result').textContent='Enter valid counts to see your plan.';
        $('attendance-whatif').textContent='Enter valid counts first.'; return;
      }
      $('attendance-error').textContent='';
      const s=stats(d.held,d.attended), tone=!d.held?'neutral':!s.safe?'danger':s.pct<target+3?'warn':'safe';
      $('attendance-gauge').dataset.tone=tone; $('attendance-status').dataset.tone=tone;
      $('attendance-gauge').style.setProperty('--gauge-value',(s.pct||0)+'%');
      $('attendance-gauge').setAttribute('aria-valuenow',String(s.pct||0));
      $('attendance-gauge').setAttribute('aria-valuetext',d.held?s.pct.toFixed(2)+' percent':'No classes recorded');
      $('attendance-percent').textContent=d.held?s.pct.toFixed(2)+'%':'—';
      $('attendance-fraction').textContent=d.attended+' of '+d.held+' classes · target '+target+'%';
      $('attendance-status').textContent=!d.held?'No classes yet':!s.safe?'Below target':tone==='warn'?'Borderline':'Safe';
      $('attendance-bunk').textContent=String(s.bunk); $('attendance-recover').textContent=Number.isFinite(s.recover)?String(s.recover):'∞';
      $('attendance-result').textContent=!d.held?'Start attending to build your buffer. A percentage is defined after the first class.':!Number.isFinite(s.recover)?'A 100% target cannot be recovered after a missed class.':s.safe?'You meet your target. '+(s.bunk?'You can skip '+s.bunk+' more '+(s.bunk===1?'class':'classes')+' and still meet it.':'Attend the next class to protect your buffer.'):'Attend the next '+s.recover+' '+(s.recover===1?'class':'classes')+' without missing one to reach at least '+target+'%.';
      const n=Number($('attendance-next').value),attend=$('attendance-action').value==='attend',total=d.held+n,next=total?100*(d.attended+(attend?n:0))/total:null;
      $('attendance-next-value').value=String(n);
      $('attendance-whatif').textContent=next===null?'No classes to simulate yet.':(attend?'Attend':'Skip')+' the next '+n+' → '+next.toFixed(2)+'% ('+(1000*(d.attended+(attend?n:0))>=Math.round(target*10)*total?'meets':'below')+' your '+target+'% target).';
    }
    function renderList() {
      const scope=$('attendance-scope').value;
      $('attendance-scope').innerHTML='<option value="quick">Current form inputs</option><option value="overall">Overall aggregate</option>'+subjects.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
      if([...$('attendance-scope').options].some(o=>o.value===scope)) $('attendance-scope').value=scope;
      $('subject-list').innerHTML=subjects.length?subjects.map(s=>{
        const x=stats(s.held,s.attended);
        return '<article class="ut-list-item"><div><strong>'+esc(s.name)+'</strong><p class="small">'+s.attended+' / '+s.held+' classes · '+(x.pct===null?'No classes':x.pct.toFixed(2)+'%')+'</p><span class="ut-badge" data-tone="'+(x.safe?'safe':'danger')+'">'+(x.safe?x.bunk+' safe skips':Number.isFinite(x.recover)?x.recover+' to recover':'100% not recoverable')+'</span></div><div class="ut-row-actions"><button type="button" class="ut-icon-btn" data-subject-view="'+esc(s.id)+'" aria-label="View '+esc(s.name)+'">View</button><button type="button" class="ut-icon-btn" data-subject-edit="'+esc(s.id)+'">Edit</button><button type="button" class="ut-icon-btn" data-subject-delete="'+esc(s.id)+'" aria-label="Delete '+esc(s.name)+'">×</button></div></article>';
      }).join(''):'<p class="ut-empty">No subjects yet. Try the live calculator, then add your first subject to save it.</p>';
      renderMeter();
    }
    function resetEdit() { editing=null;$('subject-name').value='';$('subject-save').textContent='Add subject';$('subject-cancel').hidden=true; }
    $('attendance-form').addEventListener('submit',event=>{
      event.preventDefault(); if(!targetValid){$('attendance-error').textContent='Set a valid attendance target before saving.';return;} const d=validInputs(),name=$('subject-name').value.trim();
      if(!d||!name) { $('attendance-error').textContent='Enter a subject name and valid whole class counts.';return; }
      if(subjects.some(s=>s.id!==editing&&s.name.toLocaleLowerCase()===name.toLocaleLowerCase())) { $('attendance-error').textContent='That subject already exists. Edit its saved entry instead.';return; }
      if(editing) subjects=subjects.map(s=>s.id===editing?{...s,name,...d}:s);
      else subjects.push({id:uid(),name,...d});
      resetEdit();persist();$('attendance-scope').value='overall';renderList();$('attendance-scope').value='overall';renderMeter();
    });
    $('subject-cancel').addEventListener('click',resetEdit);
    $('subject-list').addEventListener('click',event=>{
      const button=event.target.closest('button');if(!button)return;
      const id=button.dataset.subjectView||button.dataset.subjectEdit||button.dataset.subjectDelete, s=subjects.find(x=>x.id===id);if(!s)return;
      if(button.dataset.subjectDelete) { subjects=subjects.filter(x=>x.id!==id);if(editing===id)resetEdit();persist();renderList();return; }
      if(button.dataset.subjectEdit) { editing=id;$('subject-name').value=s.name;$('held').value=s.held;$('attended').value=s.attended;$('subject-save').textContent='Save changes';$('subject-cancel').hidden=false;$('subject-name').focus(); }
      $('attendance-scope').value=button.dataset.subjectEdit?'quick':id;renderMeter();
    });
    function updateTarget() {
      $('attendance-custom-wrap').hidden=$('attendance-target').value!=='custom';
      const value=$('attendance-target').value==='custom'?number($('attendance-custom')):number($('attendance-target'));
      if(!Number.isFinite(value)||value<1||value>100||Math.abs(value*10-Math.round(value*10))>1e-7) { targetValid=false;$('attendance-error').textContent='Target must be 1–100%, with at most one decimal place.';renderMeter();return; }
      targetValid=true;target=value;persist();renderList();
    }
    $('attendance-target').addEventListener('change',updateTarget);
    $('attendance-custom').addEventListener('input',updateTarget);
    ['held','attended'].forEach(id=>$(id).addEventListener('input',()=>{$('attendance-scope').value='quick';renderMeter();}));
    ['attendance-scope','attendance-action','attendance-next'].forEach(id=>$(id).addEventListener('input',renderMeter));
    renderList(); if(subjects.length){$('attendance-scope').value='overall';renderMeter();}
  }

  function cgpa() {
    if(!$('cgpa-form'))return;
    const notes={
      cbse:'CGPA ×9.5. Legacy CBSE / institution-specified convention; not a universal AICTE rule.',
      vtu:'(CGPA −0.75) ×10. VTU 2015, 2017 and 2018 schemes only.',
      'vtu-new':'CGPA ×10. VTU final 2021 regulations; confirm your regulation year.',
      mumbai:'7.1 ×CGPA +11. Legacy general-programme reference only. For current use, obtain your college’s conversion certificate under the 2026 circular; engineering schemes can differ.',
      anna:'CGPA ×10, as stated in Anna University’s conversion notice. Confirm your programme and regulation.',
      makaut:'(DGPA −0.75) ×10 interpolates MAKAUT’s published table between 6.25 and 8.25. Other values are extrapolations, not a certified university conversion.',
      custom:'Percentage = CGPA ×your multiplier +your offset. Enter the formula certified for your programme.'
    };
    function convert(event) {
      event?.preventDefault();const mode=$('formula').value,cg=number($('cgpa'));
      $('cgpa-custom').hidden=mode!=='custom';
      $('formula-note').textContent=notes[mode];
      let multiplier=mode==='mumbai'?7.1:mode==='cbse'?9.5:10,offset=mode==='mumbai'?11:['vtu','makaut'].includes(mode)?-7.5:0;
      if(mode==='custom'){multiplier=number($('custom-multiplier'));offset=number($('custom-offset'));}
      if(!Number.isFinite(cg)||cg<0||cg>10||!Number.isFinite(multiplier)||!Number.isFinite(offset)) {
        $('cgpa-percent').textContent='—';$('cgpa-equation').textContent='Enter a CGPA from 0 to 10 and a valid conversion rule.';$('cgpa-class').textContent='—';$('cgpa-us').textContent='—';return;
      }
      const pct=cg*multiplier+offset,valid=pct>=0&&pct<=100;
      $('cgpa-percent').innerHTML=pct.toFixed(2)+'<span>%</span>';
      $('cgpa-equation').textContent=cg+' × '+multiplier+' '+(offset<0?'− '+Math.abs(offset):'+ '+offset)+' = '+pct.toFixed(2)+'%'+(!valid?' · Outside 0–100%: check the formula’s valid range.':mode==='makaut'&&(cg<6.25||cg>8.25)?' · Extrapolated outside the published table.':'');
      $('cgpa-class').textContent=!valid?'Not applicable':pct>=75?'First Class with Distinction':pct>=60?'First Class':pct>=50?'Second Class':pct>=40?'Pass band':'Below pass guide';
      $('cgpa-us').textContent=(cg*0.4).toFixed(2)+' / 4.00';
    }
    // Conversion is always live; Enter must not navigate or reload the page.
    $('cgpa-form').addEventListener('submit',event=>event.preventDefault());
    $('cgpa-form').addEventListener('input',convert);$('cgpa-form').addEventListener('change',convert);convert();
    const key='campuskit-cgpa-planner-v2', saved=read(key);
    const clean=(rows,future)=>Array.isArray(rows)?rows.slice(0,40).filter(r=>r&&Number.isFinite(Number(r.credits))&&Number(r.credits)>0&&Number(r.credits)<=100&&(future||Number.isFinite(Number(r.sgpa))&&Number(r.sgpa)>=0&&Number(r.sgpa)<=10)).map(r=>({id:uid(),credits:String(r.credits),...(future?{}:{sgpa:String(r.sgpa)})})):null;
    let completed=clean(saved?.completed,false)||[{id:uid(),credits:'22',sgpa:'8.2'}], upcoming=clean(saved?.upcoming,true)||[{id:uid(),credits:'22'}];
    $('goal-cgpa').value=Number.isFinite(Number(saved?.goal))&&saved?.goal!==null?String(saved.goal):'8.5';
    const rowHTML=(r,i,future)=>'<div class="ut-semester-row '+(future?'ut-future-row':'')+'" data-row-id="'+r.id+'"><span>Sem '+(future?completed.length+i+1:i+1)+'</span><input aria-label="'+(future?'Upcoming':'Completed')+' semester '+(i+1)+' credits" data-value="credits" type="number" min="0.5" max="100" step="0.5" value="'+esc(r.credits)+'">'+(future?'':'<input aria-label="Semester '+(i+1)+' SGPA" data-value="sgpa" type="number" min="0" max="10" step="0.001" value="'+esc(r.sgpa)+'">')+'<button type="button" class="ut-icon-btn" data-delete-row="'+r.id+'" aria-label="Remove semester '+(i+1)+'">×</button></div>';
    function rows(){ $('semester-list').innerHTML=completed.map((r,i)=>rowHTML(r,i,false)).join('')||'<p class="small">No completed semesters. Start planning your first year.</p>';$('upcoming-list').innerHTML=upcoming.map((r,i)=>rowHTML(r,i,true)).join(''); }
    function calculate(){
      const goal=number($('goal-cgpa')),valid=r=>r.credits!==''&&Number(r.credits)>0&&Number(r.credits)<=100;
      write(key,{completed,upcoming,goal:Number.isFinite(goal)?goal:null},$('cgpa-save'));
      if(!completed.every(r=>valid(r)&&r.sgpa!==''&&Number.isFinite(Number(r.sgpa))&&Number(r.sgpa)>=0&&Number(r.sgpa)<=10)||!upcoming.every(valid)||!Number.isFinite(goal)||goal<0||goal>10){
        $('target-result').innerHTML='<p class="ut-message">Enter positive credits (up to 100) and grade points from 0 to 10 in every row.</p>';return;
      }
      const credits=completed.reduce((a,r)=>a+Number(r.credits),0),earned=completed.reduce((a,r)=>a+Number(r.credits)*Number(r.sgpa),0),future=upcoming.reduce((a,r)=>a+Number(r.credits),0),current=credits?earned/credits:null;
      const base='<div class="ut-metrics"><div><span>Current weighted CGPA</span><strong>'+(current===null?'—':current.toFixed(3))+'</strong><small>'+credits+' completed credits</small></div><div><span>Remaining credits</span><strong>'+future+'</strong><small>'+upcoming.length+' upcoming semesters</small></div></div>';
      if(!future){$('target-result').innerHTML=base+'<p class="notice">Add upcoming semester credits to calculate a target.</p>';return;}
      const required=(goal*(credits+future)-earned)/future,impossible=required>10+1e-9,met=required<=0;
      const practical=Math.ceil((Math.max(0,required)-1e-9)*100)/100;
      $('target-result').innerHTML=base+'<div class="ut-target-card" data-tone="'+(impossible?'danger':'safe')+'"><span class="ut-badge" data-tone="'+(impossible?'danger':'safe')+'">'+(impossible?'Above 10.0 · unreachable':met?'Target already secured mathematically':'Your next-semester goal')+'</span><strong class="ut-big-number">'+(met?'0.0000':required.toFixed(4))+'</strong><p>Required weighted average SGPA across remaining credits</p></div><p class="small">'+(impossible?'Even a 10.0 future average reaches '+((earned+10*future)/(credits+future)).toFixed(4)+'. Lower your target or update the remaining credits.':met?'Any valid non-negative future SGPA preserves this target, provided all course-passing rules are met.':'If your SGPA is reported to two decimals, aim for at least '+practical.toFixed(2)+'. Different semester SGPAs can work if their credit-weighted average meets the exact requirement.')+'</p><p class="ut-equation">('+goal+' × '+(credits+future)+' − '+Number(earned.toFixed(6))+') ÷ '+future+' = '+required.toFixed(6)+'</p>';
    }
    function bindRows(id,future){
      $(id).addEventListener('input',event=>{const input=event.target.closest('[data-value]');if(!input)return;const list=future?upcoming:completed,r=list.find(x=>x.id===input.closest('[data-row-id]').dataset.rowId);if(r){r[input.dataset.value]=input.value;calculate();}});
      $(id).addEventListener('click',event=>{const button=event.target.closest('[data-delete-row]');if(!button)return;if(future)upcoming=upcoming.filter(r=>r.id!==button.dataset.deleteRow);else completed=completed.filter(r=>r.id!==button.dataset.deleteRow);rows();calculate();});
    }
    bindRows('semester-list',false);bindRows('upcoming-list',true);
    $('semester-add').addEventListener('click',()=>{if(completed.length>=40)return;completed.push({id:uid(),credits:'22',sgpa:'8'});rows();calculate();});
    $('upcoming-add').addEventListener('click',()=>{if(upcoming.length>=40)return;upcoming.push({id:uid(),credits:'22'});rows();calculate();});
    $('goal-cgpa').addEventListener('input',calculate);
    const tabs=[...document.querySelectorAll('[data-academic-tab]')];
    function activate(tab){tabs.forEach(b=>{const on=b===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;$(b.dataset.academicTab).hidden=!on;});}
    tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>activate(tab));tab.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length;activate(tabs[n]);tabs[n].focus();}});});
    rows();calculate();
  }
  document.addEventListener('DOMContentLoaded',()=>{attendance();cgpa();});
})();
