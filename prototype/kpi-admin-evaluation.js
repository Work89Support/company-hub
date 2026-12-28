/* Admin KPI individual evaluation: position scorecards, evidence, review, void and audit-safe replacement. */
const ADMIN_KPI_STATE={loaded:false,loading:false,error:'',scorecards:[],items:[],assignments:[],evaluations:[],scores:[],comments:[],audit:[],notices:[],acknowledgements:[],profiles:[]};
const ADMIN_KPI_STATUS={draft:'ร่าง',returned:'ส่งกลับแก้ไข',submitted:'รอตรวจรับ',approved:'รับรองแล้ว',locked:'ล็อกรอบ',voided:'เป็นโมฆะ'};
let ADMIN_KPI_VIEW='admin';
let ADMIN_KPI_TEAM='all';
let ADMIN_KPI_PERIOD='';
let ADMIN_KPI_CARD='all';
let ADMIN_KPI_SCORE='all';
const ADMIN_KPI_HISTORY={person:'',card:'',from:'',to:''};
const ADMIN_KPI_ROUND={month:'',query:'',state:'all',busy:new Set()};
const ADMIN_KPI_SCORE_FILTERS={all:'ทุกคะแนน',good:'คะแนนดี (80 ขึ้นไป)',A:'เกรด A',B:'เกรด B',C:'เกรด C',D:'เกรด D'};
const ADMIN_KPI_TEAMS=['X1','X5','X8'];

function adminKpiRelevant(){return !!ACCESS_PROFILE&&(canAdminAccess()||canViewDept('ADMIN')||ACCESS_PROFILE.department_code==='KPI');}
function adminKpiCanConfigure(){return !!ACCESS_PROFILE&&(canAdminAccess()||(ACCESS_PROFILE.department_code==='KPI'&&['lead','admin','exec'].includes(AUTH_DB_ROLE)));}
function adminKpiCanStart(){return adminKpiCanConfigure()||MANAGE_DEPTS.includes('ADMIN');}
function adminKpiPositionGroup(position=''){const s=String(position).toLowerCase();if(/บริหาร.*แอดมิน|admin management|management admin/.test(s))return'management';if(/ผู้ช่วยหัวหน้า|รอง.*หัวหน้า|assistant.*(head|lead)|deput.*(head|lead)|หัวหน้า|head|lead/.test(s))return'lead';return'staff';}
function adminKpiCardFor(profile=ACCESS_PROFILE){const group=adminKpiPositionGroup(profile?.position_title);return ADMIN_KPI_STATE.scorecards.find(s=>s.position_group===group);}
function adminKpiProfile(id){return ADMIN_KPI_STATE.profiles.find(p=>p.id===id)||TASK_PROFILES.find(p=>p.id===id)||ACCESS_USERS.find?.(p=>p.id===id)||{id,display_name:id};}
function adminKpiName(id){const p=adminKpiProfile(id);return p.display_name||p.email||id||'—';}
function adminKpiTeam(id){const team=String(adminKpiProfile(id)?.team_code||'').trim().toUpperCase();return ADMIN_KPI_TEAMS.includes(team)?team:'';}
function adminKpiItems(code){return ADMIN_KPI_STATE.items.filter(i=>i.scorecard_code===code).sort((a,b)=>a.sort_order-b.sort_order);}
function adminKpiEvaluation(id){return ADMIN_KPI_STATE.evaluations.find(e=>e.id===id);}
function adminKpiCanReview(e){return !!e&&e.status==='submitted'&&e.evaluator_id!==ACCESS_PROFILE?.id&&(e.reviewer_id===ACCESS_PROFILE?.id||adminKpiCanConfigure());}
function adminKpiTotal(code){return adminKpiItems(code).reduce((n,i)=>n+Number(i.max_score||0),0);}

async function loadAdminKpi(force=false){
 if(!SB||!adminKpiRelevant()||ADMIN_KPI_STATE.loading||(!force&&ADMIN_KPI_STATE.loaded))return;
 ADMIN_KPI_STATE.loading=true;ADMIN_KPI_STATE.error='';
 try{
  const reads=await Promise.all([
   integrityReadAll(()=>SB.from('kpi_scorecards').select('*').eq('active',true),['code']),
   integrityReadAll(()=>SB.from('kpi_scorecard_items').select('*'),['scorecard_code','sort_order']),
   integrityReadAll(()=>SB.from('kpi_evaluator_assignments').select('*'),['evaluatee_id','effective_from']),
   integrityReadAll(()=>SB.from('kpi_evaluations').select('*'),['period_start','id']),
   integrityReadAll(()=>SB.from('kpi_evaluation_scores').select('*'),['evaluation_id','item_id']),
   integrityReadAll(()=>SB.from('kpi_evaluation_comments').select('*'),['evaluation_id','id']),
   integrityReadAll(()=>SB.from('kpi_evaluation_audit').select('*'),['created_at','id']),
   integrityReadAll(()=>SB.from('kpi_policy_notices').select('*').eq('active',true),['effective_from','code']),
   integrityReadAll(()=>SB.from('kpi_policy_acknowledgements').select('*'),['notice_code','profile_id'])
  ]);
  const bad=reads.find(r=>r.error);if(bad)throw bad.error;
  ['scorecards','items','assignments','evaluations','scores','comments','audit','notices','acknowledgements'].forEach((key,i)=>ADMIN_KPI_STATE[key]=reads[i].data||[]);
  const profileIds=[...new Set(ADMIN_KPI_STATE.evaluations.flatMap(e=>[e.evaluatee_id,e.evaluator_id,e.reviewer_id]).filter(Boolean))];
  if(profileIds.length){const directory=await integrityReadAll(()=>SB.from('profiles').select('id,email,display_name,position_title,role,department_code,team_code,active').in('id',profileIds),['id']);if(!directory.error)ADMIN_KPI_STATE.profiles=directory.data||[];}
  ADMIN_KPI_STATE.loaded=true;
 }catch(error){ADMIN_KPI_STATE.error=error.message||'เปิดระบบประเมิน KPI Admin ไม่สำเร็จ';}
 finally{ADMIN_KPI_STATE.loading=false;if(VIEW==='kpi')RENDER.kpi();}
}

function adminKpiPolicyHTML(){
 const notice=ADMIN_KPI_STATE.notices.at(-1);if(!notice)return'';
 const ack=ADMIN_KPI_STATE.acknowledgements.some(a=>a.notice_code===notice.code&&a.profile_id===ACCESS_PROFILE.id);
 return `<section class="card admin-kpi-notice"><div class="admin-kpi-notice-icon">!</div><div><span class="admin-kpi-eyebrow">ประกาศจาก ${esc(notice.source_team)}</span><h2>${esc(notice.title)}</h2><div class="admin-kpi-policy-points"><span>ประเมินตามตำแหน่ง</span><span>ใช้ผลงานจริงและหลักฐาน</span><span>ตรวจสอบย้อนหลังได้</span></div><details><summary>อ่านประกาศและมาตรการฉบับเต็ม</summary><p>${esc(notice.body)}</p></details></div><div class="admin-kpi-ack ${ack?'is-ack':''}"><span>${ack?'✓ รับทราบแล้ว':'กรุณาอ่านก่อนยืนยัน'}</span>${ack?'':`<button class="tbtn primary" onclick="ackAdminKpiPolicy('${esc(notice.code)}')">รับทราบประกาศ</button>`}</div></section>`;
}
function adminKpiFlowHTML(){return `<section class="card pad admin-kpi-flow"><h3>ผู้รับผิดชอบการประเมิน</h3><div class="admin-kpi-flow-grid"><div><b>พนักงาน Admin</b><span>ผู้ช่วยหัวหน้า / หัวหน้า</span></div><div><b>รอง</b><span>ผู้ช่วยหัวหน้า</span></div><div><b>ผู้ช่วยหัวหน้า</b><span>หัวหน้า</span></div><div><b>หัวหน้า</b><span>ทีมบริหาร Admin</span></div><div><b>บริหารแอดมิน</b><span>ทีมบริหาร / ทีม KPI</span></div></div><p>ผู้ประเมินห้ามประเมินตนเอง · ทุกคะแนนต้องมีข้อมูลจริงและหลักฐาน · การลงโทษต้องผ่านการตรวจข้อเท็จจริง ไม่เกิดขึ้นอัตโนมัติจากคะแนน</p></section>`;}

function adminKpiTabsHTML(){return `<nav class="admin-kpi-tabs" aria-label="เลือกส่วน KPI"><button class="${ADMIN_KPI_VIEW==='admin'?'active':''}" onclick="adminKpiSetView('admin')"><span>01</span><b>ประเมิน KPI Admin</b><small>ดูภาพรวมและคะแนนรายข้อ</small></button><button class="${ADMIN_KPI_VIEW==='evidence'?'active':''}" onclick="adminKpiSetView('evidence')"><span>02</span><b>หลักฐาน KPI ทุกแผนก</b><small>ค้นหางานที่แท็กและผลรายเดือน</small></button><button class="${ADMIN_KPI_VIEW==='monitor'?'active':''}" onclick="adminKpiSetView('monitor')"><span>03</span><b>ติดตามและประวัติ</b><small>ดูสถานะรอบประเมินและ Audit Log</small></button><button class="${ADMIN_KPI_VIEW==='history'?'active':''}" onclick="adminKpiSetView('history')"><span>04</span><b>รายคนย้อนหลัง</b><small>เทียบคะแนนตามรอบเดือน</small></button>${adminKpiCanStart()?`<button class="admin-kpi-round-tab ${ADMIN_KPI_VIEW==='round'?'active':''}" onclick="adminKpiSetView('round')"><span>05</span><b>เปิดรอบประเมิน</b><small>ดูสถานะก่อนเปิดใบ</small></button>`:''}</nav>`;}
function adminKpiArrangeLegacy(){
 const root=document.getElementById('admin-kpi-control');if(!root)return;
 [...main.children].forEach(el=>{if(el===root||el.classList.contains('crumb')||el.classList.contains('page-h')||el.id==='data-health')return;el.classList.add('admin-kpi-legacy');});
 const anchor=document.getElementById('kpi-work-report');if(anchor&&root.nextElementSibling!==anchor)main.insertBefore(root,anchor);
 main.classList.toggle('admin-kpi-evidence-view',ADMIN_KPI_VIEW==='evidence');
 main.classList.toggle('admin-kpi-monitor-view',ADMIN_KPI_VIEW==='monitor');
 main.classList.toggle('admin-kpi-history-view',ADMIN_KPI_VIEW==='history');
 main.classList.toggle('admin-kpi-round-view',ADMIN_KPI_VIEW==='round'&&adminKpiCanStart());
}
function adminKpiSetView(view){
 const tabs=['admin','evidence','monitor','history'];
 if(adminKpiCanStart())tabs.push('round');
 ADMIN_KPI_VIEW=tabs.includes(view)?view:'admin';
 adminKpiArrangeLegacy();
 document.querySelectorAll('.admin-kpi-tabs button').forEach((button,index)=>{
  const active=tabs[index]===ADMIN_KPI_VIEW;
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
 });
 main.scrollIntoView({behavior:'smooth',block:'start'});
}

function adminKpiMonitorHTML(){
 const evaluations=ADMIN_KPI_STATE.evaluations,counts=status=>evaluations.filter(e=>e.status===status).length,approved=evaluations.filter(e=>e.status==='approved'&&e.total_score!=null),average=approved.length?(approved.reduce((n,e)=>n+Number(e.total_score),0)/approved.length).toFixed(1):'—';
 const events={created:'เปิดรอบประเมิน',draft_saved:'บันทึกร่าง',submitted:'ส่งตรวจ',returned:'ส่งกลับแก้ไข',approved:'รับรองผล',voided:'ทำผลเป็นโมฆะ',historical_source_detail_import:'นำเข้าเกณฑ์และคะแนนย่อยจาก Excel'};
 const recent=[...ADMIN_KPI_STATE.audit].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,8);
 return `<section class="admin-kpi-monitor"><section class="admin-kpi-monitor-hero"><div><span class="admin-kpi-eyebrow">MONITORING & AUDIT</span><h2>เห็นงานที่ต้องทำต่อ และตรวจสอบย้อนหลังได้</h2><p>สรุปตามข้อมูลที่ผู้ใช้มีสิทธิ์เห็นในระบบ</p></div><div><b>${average}</b><span>คะแนนเฉลี่ยที่รับรองแล้ว</span></div></section><section class="admin-kpi-monitor-stats"><article><span>ร่าง</span><b>${counts('draft')}</b><small>ผู้ประเมินกำลังกรอก</small></article><article class="warn"><span>ส่งกลับแก้ไข</span><b>${counts('returned')}</b><small>ต้องเติมข้อมูลหรือหลักฐาน</small></article><article class="info"><span>รอตรวจรับ</span><b>${counts('submitted')}</b><small>ผู้ตรวจรับต้องดำเนินการ</small></article><article class="ok"><span>รับรองแล้ว</span><b>${counts('approved')}</b><small>พร้อมใช้ในรายงาน</small></article></section><section class="card pad admin-kpi-audit"><div class="admin-kpi-section-head"><div><span class="admin-kpi-eyebrow">AUDIT LOG</span><h3>เหตุการณ์ล่าสุด</h3></div><span>${recent.length} รายการล่าสุด</span></div>${recent.length?`<div class="admin-kpi-audit-list">${recent.map(row=>`<article><i></i><div><b>${esc(events[row.event_type]||row.event_type)}</b><span>${esc(adminKpiName(row.actor_id))}</span></div><time>${esc(new Date(row.created_at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}))}</time></article>`).join('')}</div>`:'<div class="admin-kpi-empty"><b>ยังไม่มีประวัติในขอบเขตที่คุณมีสิทธิ์เห็น</b><span>เมื่อเปิดรอบ บันทึก ส่งตรวจ หรือรับรอง ระบบจะแสดงเหตุการณ์ที่นี่</span></div>'}</section></section>`;
}

function adminKpiRender(){
 document.getElementById('admin-kpi-control')?.remove();if(!adminKpiRelevant())return;
 const root=document.createElement('div');root.id='admin-kpi-control';root.className='admin-kpi-control';
 if(ADMIN_KPI_VIEW==='round'&&!adminKpiCanStart())ADMIN_KPI_VIEW='admin';
 if(ADMIN_KPI_STATE.loading){root.innerHTML='<section class="card pad"><h2>KPI Admin ตามตำแหน่ง</h2><p>กำลังโหลดชุดประเมินและสายผู้ประเมิน…</p></section>';main.prepend(root);return;}
 if(ADMIN_KPI_STATE.error){root.innerHTML=`<section class="card pad"><h2>KPI Admin ตามตำแหน่ง</h2><div class="ai-note"><b>ยังเปิดส่วนประเมินรายบุคคลไม่ได้</b><br>${esc(ADMIN_KPI_STATE.error)}${canAdminAccess()?'<br>ผู้ดูแลตรวจว่า Migration 037 ถูกใช้งานแล้ว':''}</div><button class="tbtn" onclick="loadAdminKpi(true)">ลองใหม่</button></section>`;main.prepend(root);return;}
 if(!ADMIN_KPI_STATE.loaded){root.innerHTML='<section class="card pad"><h2>KPI Admin ตามตำแหน่ง</h2><p>กำลังเตรียมข้อมูล…</p></section>';main.prepend(root);loadAdminKpi();return;}
 const current=ACCESS_PROFILE.department_code==='ADMIN'?adminKpiCardFor():null,own=ADMIN_KPI_STATE.evaluations.filter(e=>e.evaluatee_id===ACCESS_PROFILE.id),accessible=ADMIN_KPI_STATE.evaluations.filter(e=>e.evaluatee_id!==ACCESS_PROFILE.id),cards=[...ADMIN_KPI_STATE.scorecards].sort((a,b)=>['staff','lead','management'].indexOf(a.position_group)-['staff','lead','management'].indexOf(b.position_group));
 const profileLine=current?`ชุดของคุณ: <b>${esc(current.name)}</b>`:'มุมมองผู้ดูแล · เลือกพนักงาน Admin เพื่อเริ่มรอบประเมิน';
 root.innerHTML=`${adminKpiTabsHTML()}<div class="admin-kpi-body">${adminKpiEvaluationList('ผลประเมินของฉัน',own)}${adminKpiEvaluationList('รายการที่รับผิดชอบ / ตรวจรับ',accessible)}${adminKpiPolicyHTML()}<section class="admin-kpi-hero"><div><span class="admin-kpi-eyebrow">KPI CONTROL CENTER · ADMIN</span><h2>ประเมินง่าย เห็นหลักฐานชัด และตรวจสอบย้อนหลังได้</h2><p>${profileLine} · รอบรายเดือน · คะแนนเต็ม 100</p></div><div class="admin-kpi-grade"><b>A</b><span>90–100</span><b>B</b><span>80–89</span><b>C</b><span>70–79</span><b>D</b><span>&lt; 70</span></div></section><section class="admin-kpi-summary"><div><b>3</b><span>ชุดตามตำแหน่ง</span></div><div><b>82</b><span>ตัวชี้วัดทั้งหมด</span></div><div><b>100</b><span>คะแนนเต็มทุกชุด</span></div><div><b>รายเดือน</b><span>รอบการประเมิน</span></div></section>${adminKpiFlowHTML()}<section class="admin-kpi-cards">${cards.map(s=>`<article class="card"><span>${esc(s.position_group==='staff'?'พนักงาน':s.position_group==='lead'?'รอง / ผู้ช่วยหัวหน้า / หัวหน้า':'บริหารแอดมิน')}</span><h3>${esc(s.name)}</h3><strong>${adminKpiItems(s.code).length} ตัวชี้วัด</strong><small>${adminKpiTotal(s.code)} คะแนน · เริ่ม ${esc(s.effective_from)}</small></article>`).join('')}</section></div>${adminKpiHistoryHTML(ADMIN_KPI_STATE.evaluations,ACCESS_PROFILE.id)}${adminKpiCanStart()?adminKpiStartHTML():''}${adminKpiMonitorHTML()}`;
 const anchor=document.getElementById('kpi-work-report');anchor?main.insertBefore(root,anchor):main.append(root);adminKpiArrangeLegacy();
}

const ADMIN_KPI_ROUND_STATES={
 all:'ทุกสถานะ',not_started:'ยังไม่เริ่ม',draft:'ร่าง',returned:'ส่งกลับแก้ไข',
 submitted:'รอตรวจรับ',done:'ประเมินแล้ว',other:'มีใบคนละชุด'
};
function adminKpiRoundMonth(){
 const thisMonth=bangkokTodayISO().slice(0,7);
 return /^\d{4}-(0[1-9]|1[0-2])$/.test(ADMIN_KPI_ROUND.month)&&ADMIN_KPI_ROUND.month<=thisMonth
  ?ADMIN_KPI_ROUND.month:thisMonth;
}
function adminKpiGroupByEvaluatee(rows){
 const grouped=new Map();
 for(const row of rows){
  if(!grouped.has(row.evaluatee_id))grouped.set(row.evaluatee_id,[]);
  grouped.get(row.evaluatee_id).push(row);
 }
 return grouped;
}
function adminKpiRoundPlans(month,people,evaluations,assignments){
 const date=month+'-01';
 const rounds=adminKpiGroupByEvaluatee(evaluations.filter(e=>e.period_start===date));
 const effective=adminKpiGroupByEvaluatee(assignments.filter(a=>a.effective_from<=date&&(!a.effective_to||a.effective_to>=date)));
 return people.map(person=>{
  const assignment=(effective.get(person.id)||[]).sort((a,b)=>b.effective_from.localeCompare(a.effective_from))[0];
  const card=assignment?.scorecard_code||adminKpiCardFor(person)?.code;
  const results=rounds.get(person.id)||[];
  const active=results.filter(e=>e.status!=='voided');
  const target=active.find(e=>e.scorecard_code===card);
  const state=target?(['approved','locked'].includes(target.status)?'done':target.status):active.length?'other':'not_started';
  return {person,card,target,state,active,voided:results.filter(e=>e.status==='voided')};
 });
}
function adminKpiRoundPeople(){
 return [...new Map(TASK_PROFILES.filter(p=>p.active&&p.department_code==='ADMIN'&&p.id!==ACCESS_PROFILE.id).map(p=>[p.id,p])).values()]
  .sort((a,b)=>String(a.display_name||'').localeCompare(String(b.display_name||''),'th'));
}
function adminKpiRoundRows(){
 const month=adminKpiRoundMonth();
 const plans=adminKpiRoundPlans(month,adminKpiRoundPeople(),ADMIN_KPI_STATE.evaluations,ADMIN_KPI_STATE.assignments);
 const q=ADMIN_KPI_ROUND.query.trim().toLocaleLowerCase('th');
 const matched=plans.filter(p=>(ADMIN_KPI_ROUND.state==='all'||p.state===ADMIN_KPI_ROUND.state)&&
  (!q||[p.person.display_name,p.person.team_code,p.person.position_title].some(s=>String(s||'').toLocaleLowerCase('th').includes(q))));
 const open=(e,label='เปิดใบเดิม')=>`<button class="tbtn sm" type="button" data-evaluation="${esc(e.id)}" onclick="openAdminKpiEvaluation(this.dataset.evaluation)">${label}</button>`;
 const personRows=matched.map(p=>{
  const busy=ADMIN_KPI_ROUND.busy.has(month+'|'+p.person.id);
  const currentStatus=p.target&&ADMIN_KPI_STATUS[p.target.status];
  const statusLabel=p.state==='done'?'ประเมินแล้ว · '+currentStatus:(currentStatus||ADMIN_KPI_ROUND_STATES[p.state]);
  const start=p.target?'':`<button class="tbtn sm primary" type="button" data-person="${esc(p.person.id)}" onclick="startAdminKpiEvaluation(this.dataset.person)" ${busy?'disabled':''}>${busy?'กำลังเปิดแบบประเมิน…':p.active.length?'เริ่มชุดที่ระบุ':'เริ่มประเมิน'}</button>`;
  const forms=p.active.map(e=>`<div class="admin-kpi-round-form"><span>${esc(adminKpiCardName(e.scorecard_code))} · ${esc(ADMIN_KPI_STATUS[e.status]||e.status)}</span>${open(e)}</div>`).join('');
  const archived=p.voided.length?`<details class="admin-kpi-round-archived"><summary>ใบที่เป็นโมฆะ ${p.voided.length} ใบ</summary>${p.voided.map(e=>`<div class="admin-kpi-round-form"><span>${esc(adminKpiCardName(e.scorecard_code))}</span>${open(e,'ดูใบโมฆะ')}</div>`).join('')}</details>`:'';
  const person=p.person;
  return `<tr><th scope="row"><span>${esc(person.display_name||adminKpiName(person.id))}</span><small>${esc([person.team_code,person.position_title].filter(Boolean).join(' · '))}</small></th><td><span class="admin-kpi-round-status" data-state="${esc(p.state)}">${esc(statusLabel)}</span><small>${esc(p.card?adminKpiCardName(p.card):'เลือกชุดตามสิทธิ์ในระบบ')}${p.active.length>1?' · มี '+p.active.length+' ชุด':''}</small></td><td>${forms}${archived}${start?'<div class="admin-kpi-round-action">'+start+'</div>':''}</td></tr>`;
 }).join('');
 return `<p class="admin-kpi-round-count" role="status">${esc(adminKpiMonthLabel(month))} · แสดง ${matched.length} จาก ${plans.length} คน</p>${matched.length?`<div class="admin-kpi-round-scroll"><table class="admin-kpi-round-table"><thead><tr><th scope="col">พนักงาน Admin</th><th scope="col">สถานะในชุดประเมินของเดือนนี้</th><th scope="col">ใบประเมิน</th></tr></thead><tbody>${personRows}</tbody></table></div>`:'<div class="admin-kpi-empty">ไม่พบรายชื่อตามตัวกรอง</div>'}`;
}
function adminKpiUpdateRound(key,value){
 if(key==='query')ADMIN_KPI_ROUND.query=value;
 if(key==='state'&&Object.hasOwn(ADMIN_KPI_ROUND_STATES,value))ADMIN_KPI_ROUND.state=value;
 if(key==='month'){
  ADMIN_KPI_ROUND.month=value;
  const monthInput=document.getElementById('admin-kpi-round-month');
  if(monthInput)monthInput.value=adminKpiRoundMonth();
 }
 const rows=document.getElementById('admin-kpi-round-rows');
 if(rows)rows.innerHTML=adminKpiRoundRows();
}
function adminKpiStartHTML(){
 const statusOptions=Object.entries(ADMIN_KPI_ROUND_STATES).map(([key,label])=>`<option value="${key}"${key===ADMIN_KPI_ROUND.state?' selected':''}>${label}</option>`).join('');
 return `<section class="card pad admin-kpi-round"><div class="admin-kpi-round-head"><h3>เปิดรอบประเมินรายเดือน</h3>${adminKpiCanConfigure()?'<button type="button" class="tbtn" onclick="openAdminKpiAssignment()">กำหนดสายผู้ประเมิน</button>':''}</div><p class="admin-kpi-matrix-guide">เลือกเดือนเพื่อดูสถานะของพนักงาน Admin ที่เปิดใช้งาน หากมีใบอยู่แล้วให้กดเปิดใบเดิม</p>
 <div class="admin-kpi-round-controls"><label>รอบเดือน<input class="fin" type="month" id="admin-kpi-round-month" value="${esc(adminKpiRoundMonth())}" max="${esc(bangkokTodayISO().slice(0,7))}" onchange="adminKpiUpdateRound('month',this.value)"></label><label>ค้นหาพนักงาน<input class="fin" type="search" placeholder="ชื่อ กะ หรือตำแหน่ง" value="${esc(ADMIN_KPI_ROUND.query)}" oninput="adminKpiUpdateRound('query',this.value)"></label><label>กรองสถานะ<select class="fin" aria-label="กรองสถานะ" onchange="adminKpiUpdateRound('state',this.value)">${statusOptions}</select></label></div>
 <div id="admin-kpi-round-rows">${adminKpiRoundRows()}</div></section>`;
}
async function startAdminKpiEvaluation(personId){
 if(!adminKpiCanStart())return;
 const person=adminKpiRoundPeople().find(p=>p.id===personId);
 if(!person)return;
 const month=adminKpiRoundMonth();
 const key=month+'|'+person.id;
 if(ADMIN_KPI_ROUND.busy.has(key))return;
 const find=()=>adminKpiRoundPlans(month,[person],ADMIN_KPI_STATE.evaluations,ADMIN_KPI_STATE.assignments)[0].target;
 const existing=find();
 if(existing){openAdminKpiEvaluation(existing.id);return;}
 ADMIN_KPI_ROUND.busy.add(key);
 adminKpiUpdateRound();
 try{
  const r=await SB.rpc('start_admin_kpi_evaluation',{p_evaluatee:person.id,p_period_start:month+'-01'});
  if(r.error&&r.error.code!=='23505')throw r.error;
  await loadAdminKpi(true);
  const opened=r.data?.id||find()?.id;
  if(!opened)throw r.error||new Error('ไม่พบใบประเมิน กรุณาโหลดใหม่');
  openAdminKpiEvaluation(opened);
  toast('เปิดแบบประเมินแล้ว');
 }catch(e){toast('เปิดแบบประเมินไม่สำเร็จ · '+e.message,'info');}
 finally{
  ADMIN_KPI_ROUND.busy.delete(key);
  adminKpiUpdateRound();
 }
}

function adminKpiScoreMatches(e,filter){
 if(filter==='all')return true;
 if(!adminKpiFinalScore(e))return false;
 if(filter==='good')return Number(e.total_score)>=80;
 return e.grade===filter;
}
function adminKpiHistoryOptions(values,selected,label){
 return values.map(v=>`<option value="${esc(v)}"${v===selected?' selected':''}>${esc(label(v))}</option>`).join('');
}
function adminKpiHistoryData(rows,person,card,from,to){
 const personRows=rows.filter(e=>e.evaluatee_id===person);
 const newest=[...personRows].sort((a,b)=>b.period_start.localeCompare(a.period_start));
 const codes=[...new Set(newest.map(e=>e.scorecard_code))];
 const selectedCard=codes.includes(card)?card:(newest.find(adminKpiFinalScore)||newest[0])?.scorecard_code;
 const cardRows=newest.filter(e=>e.scorecard_code===selectedCard);
 const months=[...new Set(cardRows.map(e=>e.period_start.slice(0,7)))];
 const monthFrom=months.includes(from)?from:months.at(-1);
 const monthTo=months.includes(to)?to:months[0];
 const visible=cardRows.filter(e=>e.period_start.slice(0,7)>=monthFrom&&e.period_start.slice(0,7)<=monthTo);
 const scores=visible.filter(adminKpiFinalScore).reverse();
 let prior=null;
 const changes=new Map(scores.map(e=>{
  const diff=prior==null?null:Number(e.total_score)-prior;
  prior=Number(e.total_score);
  return [e.id,diff];
 }));
 return {codes,selectedCard,months,monthFrom,monthTo,visible,scores,changes};
}
function adminKpiCardName(code){
 return ADMIN_KPI_STATE.scorecards.find(c=>c.code===code)?.name||code;
}
function adminKpiHistoryChange(diff){
 if(diff==null)return '—';
 return (diff>0?'+':'')+diff.toFixed(1);
}
function adminKpiHistoryResults(data){
 const {visible,scores,changes,monthFrom,monthTo}=data;
 if(monthFrom>monthTo)return '<div class="admin-kpi-empty" role="status">เดือนเริ่มต้นอยู่หลังเดือนสิ้นสุด กรุณาปรับช่วงเดือน</div>';
 const latest=scores.at(-1);
 const average=scores.length?scores.reduce((total,e)=>total+Number(e.total_score),0)/scores.length:null;
 const change=latest?changes.get(latest.id):null;
 const format=v=>v==null?'—':Number(v).toFixed(1);
 const bars=scores.map(e=>{
  const score=Number(e.total_score);
  return `<div class="admin-kpi-chart-row"><span>${esc(adminKpiMonthLabel(e.period_start.slice(0,7)))}</span><div class="admin-kpi-chart-track" aria-hidden="true"><div style="width:${Math.max(0,Math.min(score,100))}%"></div></div><b>${format(score)}</b></div>`;
 }).join('');
 const body=visible.map(e=>{
  const diff=changes.get(e.id);
  const isFinal=adminKpiFinalScore(e);
  return `<tr><th scope="row">${esc(adminKpiMonthLabel(e.period_start.slice(0,7)))}</th><td>${isFinal?format(e.total_score):'—'}</td><td>${isFinal?esc(e.grade||'—'):'—'}</td><td class="${diff>0?'positive':diff<0?'negative':''}">${adminKpiHistoryChange(diff)}</td><td>${esc(ADMIN_KPI_STATUS[e.status]||e.status)}</td><td><button type="button" class="tbtn sm" data-evaluation="${esc(e.id)}" onclick="openAdminKpiEvaluation(this.dataset.evaluation)">เปิดใบประเมิน</button></td></tr>`;
 }).join('');
 return `<div class="admin-kpi-overview-totals"><div><span>คะแนนล่าสุดในช่วง</span><strong>${format(latest?.total_score)}</strong></div><div><span>คะแนนเฉลี่ย · ${scores.length} รอบ</span><strong>${format(average)}</strong></div><div><span>ต่างจากผลล่าสุดก่อนหน้า</span><strong>${adminKpiHistoryChange(change)}</strong></div></div>
 <section class="admin-kpi-history-chart"><h4>คะแนนย้อนหลังรายเดือน</h4><p>เต็ม 100 · ใช้ใบที่รับรองแล้วหรือปิดรอบในชุดประเมินเดียวกัน</p>${bars||'<div class="admin-kpi-empty" role="status">ยังไม่มีคะแนนที่รับรองแล้วในช่วงที่เลือก</div>'}${scores.length===1?'<p class="admin-kpi-history-hint">มีผลในชุดนี้เพียง 1 รอบ จึงยังคำนวณการเปลี่ยนแปลงไม่ได้</p>':''}</section>
 <h4>ผลประเมินตามรอบ</h4><p class="admin-kpi-matrix-guide">ส่วนต่างเทียบกับผลรับรองก่อนหน้าในช่วงที่เลือก</p>
 <div class="admin-kpi-history-scroll" role="region" aria-label="ตารางเปรียบเทียบคะแนนย้อนหลัง" tabindex="0"><table class="admin-kpi-history-table"><thead><tr><th scope="col">รอบเดือน</th><th scope="col">คะแนน</th><th scope="col">เกรด</th><th scope="col">ส่วนต่าง</th><th scope="col">สถานะ</th><th scope="col">ใบประเมิน</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function adminKpiHistoryHTML(rows,ownId){
 const people=[...new Set(rows.map(e=>e.evaluatee_id))].sort((a,b)=>adminKpiName(a).localeCompare(adminKpiName(b),'th'));
 if(!people.length)return '<section class="card pad admin-kpi-history"><h3>KPI รายคนย้อนหลัง</h3><div class="admin-kpi-empty">ยังไม่มีผลประเมินในขอบเขตที่คุณดูได้</div></section>';
 const person=people.includes(ADMIN_KPI_HISTORY.person)?ADMIN_KPI_HISTORY.person:people.includes(ownId)?ownId:'';
 const data=adminKpiHistoryData(rows,person,ADMIN_KPI_HISTORY.card,ADMIN_KPI_HISTORY.from,ADMIN_KPI_HISTORY.to);
 const {codes,selectedCard,months,monthFrom,monthTo}=data;
 const select=(key,label,options)=>`<label>${label}<select class="fin" id="admin-kpi-history-${key}" onchange="adminKpiUpdateHistory('${key}',this.value)">${options}</select></label>`;
 const personLabel=id=>adminKpiName(id)+(adminKpiTeam(id)?' · '+adminKpiTeam(id):'');
 const options=(values,selected,label)=>adminKpiHistoryOptions(values,selected,label);
 return `<section class="card pad admin-kpi-history"><h3>KPI รายคนย้อนหลัง</h3><div class="admin-kpi-history-controls">
 ${select('person','พนักงาน','<option value="">เลือกพนักงาน</option>'+options(people,person,personLabel))}
 ${person?select('card','ชุดประเมิน',options(codes,selectedCard,adminKpiCardName))+select('from','ตั้งแต่เดือน',options(months,monthFrom,adminKpiMonthLabel))+select('to','ถึงเดือน',options(months,monthTo,adminKpiMonthLabel)):''}
 </div>${person?adminKpiHistoryResults(data):'<div class="admin-kpi-empty">เลือกชื่อพนักงานเพื่อดูคะแนนและใบประเมินแต่ละเดือน</div>'}</section>`;
}
function adminKpiUpdateHistory(key,value){
 if(key==='person')Object.assign(ADMIN_KPI_HISTORY,{person:value,card:'',from:'',to:''});
 else if(key==='card')Object.assign(ADMIN_KPI_HISTORY,{card:value,from:'',to:''});
 else if(key==='from'||key==='to')ADMIN_KPI_HISTORY[key]=value;
 adminKpiRender();
 document.getElementById('admin-kpi-history-'+key)?.focus({preventScroll:true});
}
function adminKpiOpenHistory(id,code){
 if(!ADMIN_KPI_STATE.evaluations.some(e=>e.evaluatee_id===id))return;
 Object.assign(ADMIN_KPI_HISTORY,{person:id,card:code,from:'',to:''});
 ADMIN_KPI_VIEW='history';
 adminKpiRender();
 document.querySelector('.admin-kpi-history')?.scrollIntoView({block:'start'});
 document.getElementById('admin-kpi-history-person')?.focus({preventScroll:true});
}

function adminKpiMonthLabel(month){
 return new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
}
function adminKpiRoundTeam(e){
 if(e.period_start==='2026-11-01'&&e.status==='locked'){
  const source=String(e.evaluator_note||'').match(/^รายละเอียดจากไฟล์ [^\n]+\.xlsx\nชีต [^\n]* · กะ (X1|X5|X8)$/m);
  if(source)return source[1];
 }
 const source=e.period_start==='2026-10-01'&&e.status==='locked'
  ? String(e.evaluator_note||'').match(/รายละเอียดจากไฟล์ KPI ADMIN ประจำเดือน ตุลาคม\.xlsx\n[^\n]* · กะ (X1|X5|X8)(?=\n|$)/)
  : null;
 return source?.[1]||adminKpiTeam(e.evaluatee_id);
}
function adminKpiFinalScore(e){
 return ['approved','locked'].includes(e.status)&&e.total_score!=null&&Number.isFinite(Number(e.total_score));
}
function adminKpiOverviewScope(rows,period,card,team,scoreFilter='all'){
 const months=[...new Set(rows.map(e=>String(e.period_start).slice(0,7)))].sort().reverse();
 const latestFinal=rows.filter(adminKpiFinalScore).map(e=>e.period_start.slice(0,7)).sort().at(-1);
 const month=months.includes(period)?period:(latestFinal||months[0]);
 const periodRows=rows.filter(e=>e.period_start.slice(0,7)===month);
 const codes=[...new Set(periodRows.map(e=>e.scorecard_code))];
 const selectedCard=codes.includes(card)?card:'all';
 const scope=periodRows.filter(e=>(selectedCard==='all'||e.scorecard_code===selectedCard)&&adminKpiScoreMatches(e,scoreFilter));
 const visible=scope.filter(e=>team==='all'||adminKpiRoundTeam(e)===(team==='unassigned'?'':team));
 return {months,month,codes,selectedCard,scope,visible};
}
function adminKpiSetOverview(key,value,control){
 if(key==='month')ADMIN_KPI_PERIOD=value;
 if(key==='card')ADMIN_KPI_CARD=value;
 if(key==='score'&&Object.hasOwn(ADMIN_KPI_SCORE_FILTERS,value))ADMIN_KPI_SCORE=value;
 if(key==='team')ADMIN_KPI_TEAM=[...ADMIN_KPI_TEAMS,'unassigned'].includes(value)?value:'all';
 adminKpiRender();
 const region=document.querySelector('[data-admin-kpi-overview]');
 if(!region)return;
 const target=key==='team'
  ? [...region.querySelectorAll('button[data-team]')].find(button=>button.dataset.team===ADMIN_KPI_TEAM)
  : region.querySelector('#admin-kpi-overview-'+key);
 target?.focus({preventScroll:true});
 if(control&&region.getBoundingClientRect().top<0)region.scrollIntoView({block:'start'});
}
function adminKpiSetTeam(team){adminKpiSetOverview('team',team);}
function adminKpiOverviewCharts(scope,visible){
 const scores=visible.filter(adminKpiFinalScore);
 const mean=entries=>entries.length?entries.reduce((n,e)=>n+Number(e.total_score),0)/entries.length:null;
 const bar=(label,value,text,max=100)=>`<div class="admin-kpi-chart-row"><span>${esc(label)}</span><div aria-hidden="true" class="admin-kpi-chart-track"><div style="width:${Math.max(0,Math.min(100,100*value/max))}%"></div></div><b>${esc(text)}</b></div>`;
 const teamBars=ADMIN_KPI_TEAMS.map(team=>{
  const teamScores=scope.filter(e=>adminKpiRoundTeam(e)===team&&adminKpiFinalScore(e));
  const average=mean(teamScores);
  return bar(team,average||0,average===null?'—':average.toFixed(1)+' · '+teamScores.length+' ใบ');
 }).join('');
 const gradeBars=['A','B','C','D'].map(grade=>[grade,scores.filter(e=>e.grade===grade).length]);
 const maxGrade=Math.max(...gradeBars.map(([,count])=>count),1);
 return `<div class="admin-kpi-overview-totals"><div><span>พนักงาน</span><strong>${new Set(visible.map(e=>e.evaluatee_id)).size} คน</strong></div><div><span>รับรองแล้ว / ล็อกรอบ</span><strong>${scores.length} / ${visible.length} ใบ</strong></div><div><span>คะแนนเฉลี่ย</span><strong>${mean(scores)?.toFixed(1)??'—'}</strong></div></div><div class="admin-kpi-overview-charts"><section><h4>คะแนนเฉลี่ยตามกะ</h4><p>คะแนนเต็ม 100 · เทียบทุกกะตามรอบ ชุด และคะแนนที่เลือก</p>${teamBars}</section><section><h4>จำนวนใบตามเกรด</h4><p>เฉพาะผลรับรองแล้วหรือผลที่ล็อกรอบในกะที่เลือก</p>${gradeBars.map(([grade,count])=>bar(grade,count,count+' ใบ',maxGrade)).join('')}${scores.some(e=>!['A','B','C','D'].includes(e.grade))?`<p>ยังไม่ระบุเกรด ${scores.filter(e=>!['A','B','C','D'].includes(e.grade)).length} ใบ</p>`:''}</section></div>`;
}
function adminKpiWorkbookParts(entry){
 const note=String(entry?.evidence_note||'');
 const marker='รายละเอียดจากไฟล์ KPI ADMIN ประจำเดือน ตุลาคม.xlsx\n';
 const start=note.indexOf(marker);
 if(start<0)return null;
 const text=note.slice(start+marker.length);
 const lines=[...text.matchAll(/^แถว \d+ · (\d+(?:\.\d+)?) คะแนน \/ (\d+(?:\.\d+)?) คะแนน[ \t]*$/gm)];
 if(!lines.length)return null;
 const [category,title]=text.slice(0,lines[0].index).trimEnd().split('\n');
 return {category,title,parts:lines.map((m,i)=>({
  score:Number(m[1]),max:Number(m[2]),criteria:text.slice(m.index+m[0].length,lines[i+1]?.index??text.length).trim()
 }))};
}
function adminKpiMatrix(rows,code,month){
 const card=ADMIN_KPI_STATE.scorecards.find(c=>c.code===code);
 const items=adminKpiItems(code);
 const people=[...rows].sort((a,b)=>adminKpiName(a.evaluatee_id).localeCompare(adminKpiName(b.evaluatee_id),'th'));
 const ids=new Set(people.map(e=>e.id));
 const values=new Map(ADMIN_KPI_STATE.scores.filter(s=>ids.has(s.evaluation_id)).map(s=>[s.evaluation_id+'|'+s.item_id,s]));
 const entry=(e,i)=>values.get(e.id+'|'+i.id);
 const getScore=(e,i)=>e.status==='voided'?null:entry(e,i)?.score;
 const metric=n=>n==null?'—':esc(n);
 const cells=read=>people.map(e=>`<td>${metric(read(e))}</td>`).join('');
 const gridRows=[];
 let category;
 for(const item of items){
  const sourceByEvaluation=new Map(people.map(e=>[e.id,adminKpiWorkbookParts(entry(e,item))]));
  const sample=[...sourceByEvaluation.values()].find(Boolean);
  if(item.category_code!==category){
   category=item.category_code;
   const max=items.filter(i=>i.category_code===category).reduce((n,i)=>n+Number(i.max_score),0);
   gridRows.push(`<tr class="admin-kpi-matrix-category"><th scope="row">${esc(sample?.category||item.category_name)}</th><td>${max}</td><td colspan="${people.length}"></td></tr>`);
  }
  const criteria=sample?.parts.length===1?sample.parts[0].criteria:item.criteria;
  const detail=criteria?`<details><summary>เกณฑ์</summary><p>${esc(criteria)}</p></details>`:'';
  gridRows.push(`<tr><th scope="row"><span>${esc(item.item_code)} · ${esc(sample?.title||item.name)}</span>${detail}</th><td>${metric(item.max_score)}</td>${cells(e=>getScore(e,item))}</tr>`);
  if(sample?.parts.length>1)sample.parts.forEach((part,index)=>{
   const readPart=e=>{
    if(e.status==='voided')return null;
    const data=sourceByEvaluation.get(e.id)?.parts;
    const match=data?.[index];
    return data?.length===sample.parts.length&&match?.max===part.max&&match.criteria===part.criteria?match.score:null;
   };
   gridRows.push(`<tr class="admin-kpi-matrix-part"><th scope="row">${esc(part.criteria||'เกณฑ์ย่อย '+(index+1))}</th><td>${metric(part.max)}</td>${cells(readPart)}</tr>`);
  });
 }
 const titles=people.map(e=>`<th scope="col"><button data-evaluation="${esc(e.id)}" onclick="openAdminKpiEvaluation(this.dataset.evaluation)">${esc(adminKpiName(e.evaluatee_id))}</button><small>${esc(adminKpiRoundTeam(e)||'ไม่ระบุกะ')}</small><button type="button" class="admin-kpi-history-link" data-person="${esc(e.evaluatee_id)}" data-card="${esc(code)}" aria-label="ดูคะแนนย้อนหลังของ ${esc(adminKpiName(e.evaluatee_id))}" onclick="adminKpiOpenHistory(this.dataset.person,this.dataset.card)">ย้อนหลัง</button></th>`).join('');
 const summary=`<tr class="admin-kpi-total-row"><th scope="row">คะแนนรวม</th><td>100</td>${cells(e=>e.status==='voided'?null:e.total_score)}</tr><tr><th scope="row">เกรด</th><td></td>${cells(e=>e.status==='voided'?null:e.grade)}</tr><tr><th scope="row">สถานะ</th><td></td>${cells(e=>ADMIN_KPI_STATUS[e.status]||e.status)}</tr>`;
 const heading=card?.name||'ชุดประเมิน';
 return `<section class="admin-kpi-matrix-block"><h4>${esc(heading)}</h4><div class="admin-kpi-matrix-scroll" role="region" aria-label="${esc(heading)}" tabindex="0"><table class="admin-kpi-matrix"><caption class="admin-kpi-sr">${esc(heading)} · ${esc(adminKpiMonthLabel(month))}</caption><thead><tr><th scope="col">หัวข้อประเมิน</th><th scope="col">เต็ม</th>${titles}</tr></thead><tbody>${summary}${gridRows.join('')}</tbody></table></div></section>`;
}
function adminKpiTeamOverview(title,rows){
 const {months,month,codes,selectedCard,scope,visible}=adminKpiOverviewScope(rows,ADMIN_KPI_PERIOD,ADMIN_KPI_CARD,ADMIN_KPI_TEAM,ADMIN_KPI_SCORE);
 const option=(value,label,selected)=>`<option value="${esc(value)}"${selected?' selected':''}>${esc(label)}</option>`;
 const count=team=>new Set(scope.filter(e=>team==='all'||(team==='unassigned'?!adminKpiRoundTeam(e):adminKpiRoundTeam(e)===team)).map(e=>e.evaluatee_id)).size;
 const teamOptions=['all',...ADMIN_KPI_TEAMS];
 if(count('unassigned')||ADMIN_KPI_TEAM==='unassigned')teamOptions.push('unassigned');
 const buttons=teamOptions.map(team=>`<button type="button" data-team="${team}" aria-pressed="${ADMIN_KPI_TEAM===team}" class="${ADMIN_KPI_TEAM===team?'active':''}" onclick="adminKpiSetOverview('team',this.dataset.team,this)">${team==='all'?'ทั้งหมด':team==='unassigned'?'ไม่ระบุกะ':team}<small>${count(team)} คน</small></button>`).join('');
 const filters=`<div class="admin-kpi-overview-pickers"><label>รอบเดือน<select class="fin" id="admin-kpi-overview-month" onchange="adminKpiSetOverview('month',this.value,this)">${months.map(m=>option(m,adminKpiMonthLabel(m),m===month)).join('')}</select></label><label>ชุดประเมิน<select class="fin" id="admin-kpi-overview-card" onchange="adminKpiSetOverview('card',this.value,this)">${option('all','ทุกชุด',selectedCard==='all')}${codes.map(code=>option(code,ADMIN_KPI_STATE.scorecards.find(c=>c.code===code)?.name||code,selectedCard===code)).join('')}</select></label><label>กรองคะแนน<select class="fin" id="admin-kpi-overview-score" onchange="adminKpiSetOverview('score',this.value,this)">${Object.entries(ADMIN_KPI_SCORE_FILTERS).map(([key,label])=>option(key,label,key===ADMIN_KPI_SCORE)).join('')}</select></label></div><div class="admin-kpi-team-filter"><nav aria-label="กรองผลประเมินตามกะ">${buttons}</nav></div>`;
 const tables=codes.map(code=>({code,people:visible.filter(e=>e.scorecard_code===code)})).filter(g=>g.people.length).map(g=>adminKpiMatrix(g.people,g.code,month)).join('');
 return `<section class="card pad admin-kpi-team-overview" data-admin-kpi-overview><h3>${esc(title)}</h3>${filters}${adminKpiOverviewCharts(scope,visible)}<h3>ตารางคะแนนรายข้อ</h3><p class="admin-kpi-matrix-guide">เลื่อนตารางไปด้านข้างเพื่อดูรายชื่อเพิ่มเติม กดชื่อเพื่อเปิดใบประเมิน</p>${tables||'<div class="admin-kpi-empty">ไม่พบใบประเมินตามตัวกรองที่เลือก</div>'}</section>`;
}
function adminKpiEvaluationList(title,rows,teamFilter=false){
 if(!rows.length)return'';
 if(teamFilter||title.includes('รายการที่รับผิดชอบ'))return adminKpiTeamOverview(title,rows);
 const list=[...rows].sort((a,b)=>b.period_start.localeCompare(a.period_start)).map(e=>`<button data-evaluation="${esc(e.id)}" onclick="openAdminKpiEvaluation(this.dataset.evaluation)"><span><b>${esc(adminKpiMonthLabel(e.period_start.slice(0,7)))}</b><small>${esc(ADMIN_KPI_STATE.scorecards.find(c=>c.code===e.scorecard_code)?.name||'KPI')} · ${esc(ADMIN_KPI_STATUS[e.status]||e.status)}</small></span><strong>${e.status==='voided'||e.total_score==null?'—':Number(e.total_score).toFixed(1)}</strong></button>`).join('');
 return `<section class="card pad"><h3>${esc(title)}</h3><div class="admin-kpi-eval-list">${list}</div></section>`;
}

async function ackAdminKpiPolicy(code){try{const r=await SB.rpc('acknowledge_kpi_policy',{p_notice:code});if(r.error)throw r.error;await loadAdminKpi(true);toast('บันทึกรับทราบประกาศแล้ว');}catch(e){toast('บันทึกรับทราบไม่สำเร็จ · '+e.message,'info');}}
function adminKpiScoreInput(e,item,saved,editable){const urls=Array.isArray(saved?.evidence_urls)?saved.evidence_urls.join('\n'):'';return `<article class="admin-kpi-item" data-item="${item.id}"><header><span>${esc(item.item_code)}</span><div><h4>${esc(item.name)}</h4><p>${esc(item.criteria)}</p></div><label>คะแนนเต็ม ${Number(item.max_score)}<input class="fin admin-kpi-score" type="number" min="0" max="${Number(item.max_score)}" step="0.5" value="${saved?.score??''}" ${editable?'':'disabled'}></label></header><details><summary>หลักฐานที่ต้องใช้</summary><p>${esc(item.evidence_requirements)}</p><label>คำอธิบาย/วิธีตรวจ<textarea class="fin admin-kpi-evidence" rows="2" ${editable?'':'disabled'}>${esc(saved?.evidence_note||'')}</textarea></label><label>ลิงก์หลักฐาน (หนึ่งลิงก์ต่อบรรทัด)<textarea class="fin admin-kpi-urls" rows="2" ${editable?'':'disabled'}>${esc(urls)}</textarea></label></details></article>`;}
function adminKpiFormRows(e){const items=adminKpiItems(e.scorecard_code),scores=new Map(ADMIN_KPI_STATE.scores.filter(s=>s.evaluation_id===e.id).map(s=>[s.item_id,s])),editable=e.evaluator_id===ACCESS_PROFILE.id&&['draft','returned'].includes(e.status);let last='';return items.map(item=>{const heading=item.category_code!==last?`<h3 class="admin-kpi-category">${esc(item.category_code)}. ${esc(item.category_name)} <span>${items.filter(x=>x.category_code===item.category_code).reduce((n,x)=>n+Number(x.max_score),0)} คะแนน</span></h3>`:'';last=item.category_code;return heading+adminKpiScoreInput(e,item,scores.get(item.id),editable);}).join('');}
function openAdminKpiEvaluation(id){
 const e=adminKpiEvaluation(id);if(!e)return;const editable=e.evaluator_id===ACCESS_PROFILE.id&&['draft','returned'].includes(e.status),review=adminKpiCanReview(e),voidable=adminKpiCanConfigure()&&e.status!=='voided';const comments=ADMIN_KPI_STATE.comments.filter(c=>c.evaluation_id===e.id);
 showModal(`<div class="modal-h"><div><span class="tag">${esc(ADMIN_KPI_STATUS[e.status]||e.status)} · ${esc(e.period_start.slice(0,7))}</span><h3>KPI · ${esc(adminKpiName(e.evaluatee_id))}</h3><p>${esc(ADMIN_KPI_STATE.scorecards.find(s=>s.code===e.scorecard_code)?.name||e.scorecard_code)} · ผู้ประเมิน ${esc(adminKpiName(e.evaluator_id))}</p></div><button class="x" onclick="closeModal()">×</button></div><form class="pad admin-kpi-form" id="admin-kpi-form">${e.return_reason?`<div class="ai-note"><b>เหตุผลที่ส่งกลับ</b><br>${esc(e.return_reason)}</div>`:''}${e.void_reason?`<div class="ai-note"><b>ผลประเมินเป็นโมฆะ</b><br>${esc(e.void_reason)}</div>`:''}<div class="admin-kpi-running">คะแนนที่กรอก <b id="admin-kpi-running-total">${Number(e.total_score||0).toFixed(1)}</b> / 100</div>${adminKpiFormRows(e)}<label>หมายเหตุผู้ประเมิน<textarea class="fin" id="admin-kpi-note" rows="3" ${editable?'':'disabled'}>${esc(e.evaluator_note||'')}</textarea></label><p id="admin-kpi-error" role="alert"></p>${editable?'<div class="ux-modal-actions"><button type="button" class="tbtn" onclick="saveAdminKpiDraft(\''+e.id+'\',false)">บันทึกร่าง</button><button type="button" class="tbtn primary" onclick="saveAdminKpiDraft(\''+e.id+'\',true)">บันทึกและส่งตรวจ</button></div>':''}${review?`<section class="admin-kpi-review"><h3>ตรวจรับผลประเมิน</h3><textarea class="fin" id="admin-kpi-review-reason" rows="3" placeholder="เหตุผลส่งกลับ (จำเป็นเมื่อส่งกลับ)"></textarea><button type="button" class="tbtn" onclick="reviewAdminKpi('${e.id}','return')">ส่งกลับแก้ไข</button><button type="button" class="tbtn primary" onclick="reviewAdminKpi('${e.id}','approve')">รับรองผล</button></section>`:''}${voidable?`<section class="admin-kpi-review danger"><h3>ควบคุมความโปร่งใส</h3><p>ใช้เมื่อมีข้อเท็จจริงว่าผลประเมินไม่โปร่งใส ระบบเก็บประวัติเดิมและเปิดรอบประเมินใหม่ได้</p><textarea class="fin" id="admin-kpi-void-reason" rows="3" placeholder="ข้อเท็จจริงและเหตุผลอย่างน้อย 20 ตัวอักษร"></textarea><button type="button" class="tbtn" onclick="voidAdminKpi('${e.id}')">ทำผลประเมินเป็นโมฆะ</button></section>`:''}<section class="admin-kpi-comments"><h3>คำถาม / ความเห็น</h3>${comments.map(c=>`<p><b>${esc(adminKpiName(c.author_id))}</b> · ${esc(new Date(c.created_at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}))}<br>${esc(c.body)}</p>`).join('')||'<p class="muted">ยังไม่มีความคิดเห็น</p>'}<textarea class="fin" id="admin-kpi-comment" rows="2" placeholder="สอบถามหรือชี้แจงเกี่ยวกับผลประเมิน"></textarea><button type="button" class="tbtn" onclick="commentAdminKpi('${e.id}')">ส่งความคิดเห็น</button></section></form>`);
 document.querySelectorAll('.admin-kpi-score').forEach(x=>x.oninput=()=>{const total=[...document.querySelectorAll('.admin-kpi-score')].reduce((n,i)=>n+(Number(i.value)||0),0);document.getElementById('admin-kpi-running-total').textContent=total.toFixed(1);});
}
function adminKpiCollectScores(){return [...document.querySelectorAll('.admin-kpi-item')].filter(row=>row.querySelector('.admin-kpi-score').value!=='').map(row=>{const evidence_urls=row.querySelector('.admin-kpi-urls').value.split(/\n|,/).map(x=>x.trim()).filter(Boolean);const bad=evidence_urls.find(url=>!/^https?:\/\/\S+$/i.test(url));if(bad)throw new Error(`ลิงก์หลักฐานต้องเริ่มด้วย http:// หรือ https:// (${bad})`);return{item_id:row.dataset.item,score:Number(row.querySelector('.admin-kpi-score').value),evidence_note:row.querySelector('.admin-kpi-evidence').value.trim(),evidence_urls};});}
async function saveAdminKpiDraft(id,submit){const e=adminKpiEvaluation(id),error=document.getElementById('admin-kpi-error'),buttons=document.querySelectorAll('#admin-kpi-form button');buttons.forEach(b=>b.disabled=true);try{const saved=await SB.rpc('save_admin_kpi_draft',{p_evaluation:id,p_scores:adminKpiCollectScores(),p_note:val('admin-kpi-note'),p_expected_version:e.version});if(saved.error)throw saved.error;let row=saved.data;if(submit){const sent=await SB.rpc('submit_admin_kpi_evaluation',{p_evaluation:id,p_expected_version:row.version});if(sent.error)throw sent.error;row=sent.data;}await loadAdminKpi(true);openAdminKpiEvaluation(id);toast(submit?'ส่งผลประเมินให้ตรวจรับแล้ว':'บันทึกร่างแล้ว');}catch(ex){error.textContent=ex.message;buttons.forEach(b=>b.disabled=false);}}
async function reviewAdminKpi(id,action){const e=adminKpiEvaluation(id),reason=val('admin-kpi-review-reason');try{const r=await SB.rpc('review_admin_kpi_evaluation',{p_evaluation:id,p_action:action,p_reason:reason,p_expected_version:e.version});if(r.error)throw r.error;closeModal();await loadAdminKpi(true);toast(action==='approve'?'รับรองผลประเมินแล้ว':'ส่งกลับให้แก้ไขแล้ว');}catch(ex){document.getElementById('admin-kpi-error').textContent=ex.message;}}
async function voidAdminKpi(id){const e=adminKpiEvaluation(id),reason=val('admin-kpi-void-reason');if(!confirm('ยืนยันทำผลประเมินนี้เป็นโมฆะ ระบบจะเก็บประวัติไว้และไม่นำคะแนนไปใช้ใช่หรือไม่?'))return;try{const r=await SB.rpc('void_admin_kpi_evaluation',{p_evaluation:id,p_reason:reason,p_expected_version:e.version});if(r.error)throw r.error;closeModal();await loadAdminKpi(true);toast('ทำผลประเมินเป็นโมฆะแล้ว กรุณาเริ่มประเมินใหม่โดยผู้เป็นกลาง');}catch(ex){document.getElementById('admin-kpi-error').textContent=ex.message;}}
async function commentAdminKpi(id){const body=val('admin-kpi-comment').trim();if(!body)return;try{const r=await SB.rpc('comment_admin_kpi_evaluation',{p_evaluation:id,p_body:body});if(r.error)throw r.error;await loadAdminKpi(true);openAdminKpiEvaluation(id);}catch(ex){document.getElementById('admin-kpi-error').textContent=ex.message;}}

function openAdminKpiAssignment(){const admins=TASK_PROFILES.filter(p=>p.active&&p.department_code==='ADMIN'),people=TASK_PROFILES.filter(p=>p.active),options=rows=>rows.map(p=>`<option value="${p.id}">${esc(p.display_name||p.email)} · ${esc(p.position_title||deptName(p.department_code))}</option>`).join('');showModal(`<div class="modal-h"><div><h3>กำหนดสายผู้ประเมิน KPI Admin</h3><p>กำหนดชื่อจริงแทนการอ้างอิงอีเมลร่วม</p></div><button class="x" onclick="closeModal()">×</button></div><form class="pad" id="admin-kpi-assignment"><label>ผู้รับการประเมิน<select class="fin" id="akpa-evaluatee" required><option value="">เลือก</option>${options(admins)}</select></label><label>ผู้ประเมิน<select class="fin" id="akpa-evaluator" required><option value="">เลือก</option>${options(people)}</select></label><label>ผู้ตรวจรับ<select class="fin" id="akpa-reviewer"><option value="">ทีมบริหาร/ทีม KPI ตรวจรับภายหลัง</option>${options(people)}</select></label><label>ชุด KPI<select class="fin" id="akpa-card"><option value="">เลือกอัตโนมัติตามตำแหน่ง</option>${ADMIN_KPI_STATE.scorecards.map(s=>`<option value="${s.code}">${esc(s.name)}</option>`).join('')}</select></label><label>เริ่มใช้เดือน<input class="fin" id="akpa-month" type="month" value="${bangkokTodayISO().slice(0,7)}" required></label><p id="akpa-error" role="alert"></p><button class="tbtn primary">บันทึกสายผู้ประเมิน</button></form>`);document.getElementById('admin-kpi-assignment').onsubmit=async ev=>{ev.preventDefault();const button=ev.target.querySelector('button');button.disabled=true;try{const r=await SB.rpc('set_admin_kpi_assignment',{p_evaluatee:val('akpa-evaluatee'),p_evaluator:val('akpa-evaluator'),p_reviewer:val('akpa-reviewer')||null,p_scorecard:val('akpa-card')||null,p_effective_from:val('akpa-month')+'-01'});if(r.error)throw r.error;closeModal();await loadAdminKpi(true);toast('บันทึกสายผู้ประเมินแล้ว');}catch(ex){document.getElementById('akpa-error').textContent=ex.message;button.disabled=false;}};}

const adminKpiBaseRender=RENDER.kpi;RENDER.kpi=function(){adminKpiBaseRender();adminKpiRender();};
const adminKpiBaseLogin=onLoggedIn;onLoggedIn=async function(session){const result=await adminKpiBaseLogin(session);if(ACCESS_PROFILE&&adminKpiRelevant())loadAdminKpi(true);return result;};

const adminKpiStyle=document.createElement('style');adminKpiStyle.textContent=`
.admin-kpi-control{display:grid;gap:18px;margin:18px 0 24px}.admin-kpi-body{display:grid;gap:18px}.admin-kpi-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:7px;border:1px solid var(--line);border-radius:16px;background:var(--surface)}.admin-kpi-tabs button{display:grid;grid-template-columns:36px 1fr;column-gap:10px;text-align:left;align-items:center;padding:14px;border:0;border-radius:11px;background:transparent;color:var(--muted);font-family:inherit;cursor:pointer}.admin-kpi-tabs button>span{grid-row:1/3;display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--blue-50);color:var(--primary);font-size:11px;font-weight:700}.admin-kpi-tabs b{color:var(--ink);font-size:14px}.admin-kpi-tabs small{font-size:11px}.admin-kpi-tabs button.active{background:linear-gradient(135deg,#17479e,#2f6ee4);box-shadow:0 8px 24px rgba(37,99,235,.18)}.admin-kpi-tabs button.active b,.admin-kpi-tabs button.active small{color:#fff}.admin-kpi-tabs button.active>span{background:rgba(255,255,255,.18);color:#fff}.admin-kpi-notice{padding:20px 22px;display:grid;grid-template-columns:42px 1fr auto;gap:16px;border:1px solid #f4d58d;background:linear-gradient(120deg,#fffdf4,var(--surface))}.admin-kpi-notice-icon{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:#fff3cf;color:#9a6700;font-weight:800}.admin-kpi-eyebrow{font-size:11px;font-weight:700;letter-spacing:1px;color:var(--primary)}.admin-kpi-notice h2,.admin-kpi-hero h2,.admin-kpi-monitor-hero h2{font-size:21px;margin:5px 0}.admin-kpi-policy-points{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}.admin-kpi-policy-points span{padding:5px 9px;border-radius:999px;background:#fff7d7;color:#765200;font-size:11px}.admin-kpi-notice details summary{color:var(--primary);font-size:12px;font-weight:600;cursor:pointer}.admin-kpi-notice p,.admin-kpi-hero p,.admin-kpi-flow p,.admin-kpi-monitor-hero p{color:var(--muted);line-height:1.75}.admin-kpi-ack{display:grid;place-items:end;align-content:center;gap:10px;min-width:150px;font-size:12px}.admin-kpi-ack.is-ack span{padding:8px 12px;border-radius:999px;background:#e8f7ee;color:#18794e;font-weight:600}.admin-kpi-hero{display:grid;grid-template-columns:1fr auto;gap:22px;padding:28px;border-radius:20px;color:#fff;background:radial-gradient(circle at 85% 15%,rgba(109,162,255,.7),transparent 28%),linear-gradient(125deg,#102f70,#225bc4)}.admin-kpi-hero p{color:#e5edff}.admin-kpi-grade{display:grid;grid-template-columns:auto auto;gap:4px 12px;align-content:center;padding:12px 16px;border:1px solid rgba(255,255,255,.18);border-radius:14px;background:rgba(255,255,255,.09)}.admin-kpi-grade b{font-size:18px}.admin-kpi-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.admin-kpi-summary div{padding:16px 18px;border:1px solid var(--line);border-radius:14px;background:var(--surface)}.admin-kpi-summary b{display:block;font-size:22px;color:var(--primary)}.admin-kpi-summary span{font-size:11px;color:var(--muted)}.admin-kpi-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.admin-kpi-cards article{padding:20px;display:grid;gap:6px;border-top:3px solid var(--primary)}.admin-kpi-cards span,.admin-kpi-cards small{color:var(--muted);font-size:11px}.admin-kpi-cards strong{font-size:24px}.admin-kpi-flow-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:14px 0}.admin-kpi-flow-grid div{position:relative;padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}.admin-kpi-flow-grid div:not(:last-child):after{content:'›';position:absolute;right:-9px;top:24px;color:var(--primary);font-weight:800;z-index:2}.admin-kpi-flow-grid span{display:block;color:var(--muted);font-size:11px;margin-top:4px}.admin-kpi-start{display:flex;align-items:end;gap:12px;flex-wrap:wrap;border:1px solid #bfd3ff;background:linear-gradient(135deg,var(--surface),var(--blue-50))}.admin-kpi-start h3{width:100%;margin-bottom:0}.admin-kpi-start label{display:grid;gap:5px;min-width:220px;flex:1}.admin-kpi-config{justify-self:start}.admin-kpi-eval-list{display:grid;gap:8px}.admin-kpi-eval-list button{display:flex;justify-content:space-between;align-items:center;text-align:left;width:100%;padding:13px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink)}.admin-kpi-eval-list small{display:block;color:var(--muted);margin-top:4px}.admin-kpi-eval-list strong{font-size:22px}.admin-kpi-form{padding-top:12px!important}.admin-kpi-running{position:sticky;top:0;z-index:4;padding:12px 16px;margin:-12px 0 12px;background:var(--blue-50);border:1px solid var(--line);border-radius:10px;text-align:right}.admin-kpi-category{display:flex;justify-content:space-between;gap:12px;margin:22px 0 8px;padding:12px;background:var(--blue-50);border-radius:10px}.admin-kpi-category span{font-size:12px;color:var(--muted)}.admin-kpi-item{border:1px solid var(--line);border-radius:12px;margin:9px 0;overflow:hidden}.admin-kpi-item header{display:grid;grid-template-columns:42px 1fr 130px;gap:12px;padding:14px;align-items:start}.admin-kpi-item header>span{display:grid;place-items:center;width:36px;height:36px;border-radius:9px;background:var(--blue-50);color:var(--primary);font-weight:600}.admin-kpi-item h4{margin:0}.admin-kpi-item p{color:var(--muted);font-size:12px}.admin-kpi-item header label{font-size:11px;text-align:right}.admin-kpi-item header input{margin-top:5px;text-align:right}.admin-kpi-item details{border-top:1px solid var(--line);padding:12px 16px}.admin-kpi-item details summary{cursor:pointer;font-weight:500}.admin-kpi-item details label{display:grid;gap:5px;margin-top:10px}.admin-kpi-review,.admin-kpi-comments{padding:16px;margin:18px 0;border:1px solid var(--line);border-radius:12px}.admin-kpi-review.danger{border-color:#e5a79e}.admin-kpi-review textarea,.admin-kpi-comments textarea{margin:10px 0}.admin-kpi-comments p{padding:8px 0;border-bottom:1px solid var(--line-2)}.admin-kpi-monitor{display:none;gap:16px}.admin-kpi-monitor-hero{display:grid;grid-template-columns:1fr auto;gap:20px;padding:26px;border-radius:20px;background:linear-gradient(135deg,#f4f8ff,#edf4ff);border:1px solid #cddcff}.admin-kpi-monitor-hero>div:last-child{display:grid;place-items:center;min-width:150px;padding:14px;border-radius:14px;background:var(--surface);box-shadow:0 8px 25px rgba(22,48,92,.08)}.admin-kpi-monitor-hero>div:last-child b{font-size:30px;color:var(--primary)}.admin-kpi-monitor-hero>div:last-child span{font-size:11px;color:var(--muted)}.admin-kpi-monitor-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.admin-kpi-monitor-stats article{padding:18px;border-radius:14px;border:1px solid var(--line);background:var(--surface)}.admin-kpi-monitor-stats span,.admin-kpi-monitor-stats small{display:block;color:var(--muted)}.admin-kpi-monitor-stats b{display:block;margin:5px 0;font-size:28px;color:var(--ink)}.admin-kpi-monitor-stats .warn{border-top:3px solid #d88900}.admin-kpi-monitor-stats .info{border-top:3px solid var(--primary)}.admin-kpi-monitor-stats .ok{border-top:3px solid #23865f}.admin-kpi-section-head{display:flex;justify-content:space-between;align-items:end;gap:16px}.admin-kpi-section-head h3{margin:3px 0}.admin-kpi-section-head>span{color:var(--muted);font-size:11px}.admin-kpi-audit-list{display:grid;margin-top:12px}.admin-kpi-audit-list article{display:grid;grid-template-columns:10px 1fr auto;gap:12px;align-items:center;padding:12px 4px;border-top:1px solid var(--line-2)}.admin-kpi-audit-list i{width:8px;height:8px;border-radius:50%;background:var(--primary)}.admin-kpi-audit-list span{display:block;color:var(--muted);font-size:11px}.admin-kpi-audit-list time{color:var(--muted);font-size:11px}.admin-kpi-empty{display:grid;gap:5px;margin-top:12px;padding:22px;border:1px dashed var(--line);border-radius:12px;text-align:center}.admin-kpi-empty span{color:var(--muted)}#main:not(.admin-kpi-evidence-view):not(.admin-kpi-monitor-view)>.admin-kpi-legacy,#main.admin-kpi-monitor-view>.admin-kpi-legacy{display:none!important}#main.admin-kpi-evidence-view #admin-kpi-control .admin-kpi-body,#main.admin-kpi-evidence-view #admin-kpi-control .admin-kpi-monitor,#main.admin-kpi-monitor-view #admin-kpi-control .admin-kpi-body{display:none}#main.admin-kpi-monitor-view #admin-kpi-control .admin-kpi-monitor{display:grid}#main.admin-kpi-evidence-view #admin-kpi-control{margin-bottom:12px}@media(max-width:900px){.admin-kpi-tabs{grid-template-columns:1fr}.admin-kpi-cards,.admin-kpi-summary,.admin-kpi-monitor-stats{grid-template-columns:1fr 1fr}.admin-kpi-flow-grid{grid-template-columns:1fr 1fr}.admin-kpi-notice,.admin-kpi-hero,.admin-kpi-monitor-hero{grid-template-columns:1fr}.admin-kpi-ack{place-items:start}.admin-kpi-item header{grid-template-columns:36px 1fr}.admin-kpi-item header label{grid-column:1/-1;text-align:left}.admin-kpi-flow-grid div:after{display:none}}@media(max-width:520px){.admin-kpi-tabs,.admin-kpi-cards,.admin-kpi-summary,.admin-kpi-flow-grid,.admin-kpi-monitor-stats{grid-template-columns:1fr}.admin-kpi-item header{padding:12px}.admin-kpi-notice,.admin-kpi-hero,.admin-kpi-monitor-hero{padding:18px}.admin-kpi-audit-list article{grid-template-columns:10px 1fr}.admin-kpi-audit-list time{grid-column:2}}
`;document.head.append(adminKpiStyle);

const adminKpiTeamStyle=document.createElement('style');adminKpiTeamStyle.textContent=`
.admin-kpi-team-filter{display:grid;gap:12px;margin:14px 0 16px;padding:16px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(135deg,var(--surface),var(--blue-50))}.admin-kpi-team-filter>div{display:grid;gap:3px}.admin-kpi-team-filter>div>span,.admin-kpi-team-filter>p{color:var(--muted);font-size:12px}.admin-kpi-team-filter nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.admin-kpi-team-filter button{display:grid;gap:2px;padding:11px 12px;border:1px solid var(--line);border-radius:11px;background:var(--surface);color:var(--ink);font-family:inherit;font-weight:700;cursor:pointer}.admin-kpi-team-filter button small{color:var(--muted);font-size:10px;font-weight:500}.admin-kpi-team-filter button.active{border-color:var(--primary);background:var(--primary);color:#fff;box-shadow:0 8px 20px rgba(37,99,235,.18)}.admin-kpi-team-filter button.active small{color:#e8efff}.admin-kpi-team-filter>p{margin:0}.admin-kpi-eval-list b i{display:inline-block;margin-left:6px;padding:3px 7px;border-radius:999px;background:var(--blue-50);color:var(--primary);font-size:10px;font-style:normal;vertical-align:middle}@media(max-width:520px){.admin-kpi-team-filter{padding:13px}.admin-kpi-team-filter nav{grid-template-columns:repeat(2,minmax(0,1fr))}.admin-kpi-eval-list button{gap:12px}.admin-kpi-eval-list strong{font-size:19px}}

.admin-kpi-team-overview{min-width:0;scroll-margin-top:20px}
.admin-kpi-overview-pickers{display:grid;grid-template-columns:minmax(160px,1fr) minmax(160px,1fr);gap:12px;margin-top:12px}
.admin-kpi-overview-pickers label{display:grid;gap:4px;font-size:13px;font-weight:600}
.admin-kpi-team-overview .admin-kpi-team-filter{padding:0;border:0;background:none}
.admin-kpi-team-overview .admin-kpi-team-filter nav{grid-template-columns:repeat(auto-fit,minmax(78px,1fr))}
.admin-kpi-overview-totals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}
.admin-kpi-overview-totals>div{display:grid;gap:4px;padding:10px 12px;background:var(--blue-50);border:1px solid var(--line);border-radius:10px}
.admin-kpi-overview-totals span{font-size:12px;color:var(--muted)}
.admin-kpi-overview-totals strong{color:var(--ink);font-size:20px}
.admin-kpi-overview-charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0 22px}
.admin-kpi-overview-charts section{padding:12px 14px;border:1px solid var(--line);border-radius:10px}
.admin-kpi-overview-charts h4,.admin-kpi-matrix-block h4{margin:0 0 5px;color:var(--ink)}
.admin-kpi-overview-charts p,.admin-kpi-matrix-guide{margin:0 0 8px;color:var(--muted);font-size:12px}
.admin-kpi-chart-row{display:grid;grid-template-columns:25px minmax(30px,1fr) minmax(42px,auto);align-items:center;gap:8px;margin:6px 0;font-size:12px}
.admin-kpi-chart-track{height:10px;border-radius:5px;background:var(--blue-50);overflow:hidden}
.admin-kpi-chart-track div{height:100%;border-radius:5px;background:var(--primary)}
.admin-kpi-matrix-block{margin:14px 0}
.admin-kpi-matrix-scroll{max-width:100%;max-height:68vh;overflow:auto;border:1px solid var(--line);border-radius:9px}
.admin-kpi-matrix{border-collapse:separate;border-spacing:0;width:max-content;min-width:100%;color:var(--ink);font-size:13px}
.admin-kpi-matrix th,.admin-kpi-matrix td{padding:7px 8px;border:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--surface);vertical-align:middle}
.admin-kpi-matrix th:first-child{position:sticky;left:0;z-index:1;width:clamp(144px,29vw,310px);min-width:clamp(144px,29vw,310px);max-width:310px;text-align:left;overflow-wrap:anywhere}
.admin-kpi-matrix thead th{position:sticky;top:0;z-index:2;background:var(--primary);color:#fff;text-align:center}
.admin-kpi-matrix thead th:first-child{z-index:3}
.admin-kpi-matrix thead th:nth-child(n+3){min-width:108px;max-width:155px}
.admin-kpi-matrix thead button{border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer;overflow-wrap:anywhere}
.admin-kpi-matrix thead small{display:block;color:inherit;font-weight:400;opacity:.92}
.admin-kpi-matrix td{text-align:center;white-space:nowrap}
.admin-kpi-matrix tbody th{font-weight:500}
.admin-kpi-matrix .admin-kpi-total-row>*{background:var(--blue-50);font-weight:700}
.admin-kpi-matrix .admin-kpi-matrix-category>*{background:var(--blue-50);font-weight:700}
.admin-kpi-matrix .admin-kpi-matrix-part th{padding-left:16px;font-size:12px;color:var(--muted);font-weight:400}
.admin-kpi-matrix details{margin-top:2px;color:var(--muted);font-size:11px}
.admin-kpi-matrix details p{margin:3px 0 0;white-space:pre-line}
.admin-kpi-matrix summary{cursor:pointer}
.admin-kpi-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:620px){.admin-kpi-overview-charts{grid-template-columns:1fr}.admin-kpi-overview-totals strong{font-size:17px}.admin-kpi-overview-pickers{grid-template-columns:1fr}.admin-kpi-team-overview{padding:12px}}

.admin-kpi-tabs{grid-template-columns:repeat(4,minmax(0,1fr))}
#admin-kpi-control .admin-kpi-history{display:none}
#main.admin-kpi-history-view #admin-kpi-control .admin-kpi-body{display:none}
#main.admin-kpi-history-view #admin-kpi-control .admin-kpi-history{display:block;min-width:0}
.admin-kpi-history h4{margin:0 0 6px;color:var(--ink)}
.admin-kpi-history-controls{display:grid;grid-template-columns:minmax(140px,1.15fr) minmax(140px,1.15fr) repeat(2,minmax(140px,1fr));gap:10px;margin:14px 0}
.admin-kpi-history-controls label{display:grid;gap:4px;min-width:0;font-size:13px;font-weight:600}
.admin-kpi-history-controls select{min-width:0}
.admin-kpi-history-chart{margin:10px 0 20px;padding:13px 16px;border:1px solid var(--line);border-radius:10px}
.admin-kpi-history-chart p{margin:0 0 8px;color:var(--muted);font-size:12px}
.admin-kpi-history-chart .admin-kpi-chart-row{grid-template-columns:minmax(94px,125px) minmax(40px,1fr) 40px}
.admin-kpi-history-chart .admin-kpi-history-hint{margin:9px 0 0}
.admin-kpi-history-scroll{max-width:100%;overflow:auto;border:1px solid var(--line);border-radius:10px}
.admin-kpi-history-table{width:100%;min-width:490px;border-collapse:collapse;font-size:13px;text-align:left}
.admin-kpi-history-table th,.admin-kpi-history-table td{padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
.admin-kpi-history-table thead{background:var(--blue-50)}
.admin-kpi-history-table .positive{color:var(--green);font-weight:700}
.admin-kpi-history-table .negative{color:var(--red);font-weight:700}
.admin-kpi-matrix thead button.admin-kpi-history-link{display:block;margin:4px auto 0;font-size:11px;font-weight:400}
.admin-kpi-overview-pickers:has(#admin-kpi-overview-score){grid-template-columns:repeat(3,minmax(0,1fr))}
@media(max-width:900px){.admin-kpi-tabs,.admin-kpi-history-controls{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.admin-kpi-overview-pickers:has(#admin-kpi-overview-score){grid-template-columns:1fr}.admin-kpi-history-chart .admin-kpi-chart-row{grid-template-columns:100px minmax(20px,1fr) 33px}}
@media(max-width:420px){.admin-kpi-tabs,.admin-kpi-history-controls{grid-template-columns:1fr}}

.admin-kpi-tabs:has(.admin-kpi-round-tab){grid-template-columns:repeat(5,minmax(0,1fr))}
#admin-kpi-control .admin-kpi-round{display:none}
#main.admin-kpi-round-view #admin-kpi-control .admin-kpi-body{display:none}
#main.admin-kpi-round-view #admin-kpi-control .admin-kpi-round{display:block;min-width:0}
.admin-kpi-round-head{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:0 0 8px}
.admin-kpi-round-head h3{margin:0}
.admin-kpi-round-controls{display:grid;grid-template-columns:minmax(140px,1fr) minmax(160px,1.8fr) minmax(130px,1fr);gap:10px;margin:14px 0}
.admin-kpi-round-controls label{display:grid;gap:4px;font-weight:600;font-size:13px;min-width:0}
.admin-kpi-round-controls input,.admin-kpi-round-controls select{min-width:0}
.admin-kpi-round-count{color:var(--muted);margin:10px 0;font-size:13px}
.admin-kpi-round-scroll{border:1px solid var(--line);border-radius:10px;overflow:hidden}
.admin-kpi-round-table{width:100%;border-collapse:collapse;font-size:13px;text-align:left}
.admin-kpi-round-table thead{background:var(--blue-50)}
.admin-kpi-round-table th,.admin-kpi-round-table td{padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top;text-align:left}
.admin-kpi-round-table th:first-child{width:28%}
.admin-kpi-round-table td:nth-child(2){width:27%}
.admin-kpi-round-table td small,.admin-kpi-round-table th small{display:block;color:var(--muted);margin-top:4px;font-weight:400}
.admin-kpi-round-status{display:inline-block;border-radius:6px;padding:2px 6px;background:var(--blue-50);color:var(--ink);font-weight:600}
.admin-kpi-round-status[data-state="done"]{color:var(--green)}
.admin-kpi-round-status[data-state="submitted"],.admin-kpi-round-status[data-state="returned"]{color:var(--blue-700)}
.admin-kpi-round-form{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;padding-bottom:4px}
.admin-kpi-round-archived{font-size:12px;color:var(--muted);margin:4px 0}
.admin-kpi-round-archived summary{cursor:pointer}
.admin-kpi-round-action{margin-top:3px}
@media(max-width:900px){.admin-kpi-tabs:has(.admin-kpi-round-tab){grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.admin-kpi-round-controls{grid-template-columns:1fr}.admin-kpi-round-table,.admin-kpi-round-table tbody{display:block}.admin-kpi-round-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.admin-kpi-round-table tr{display:grid;grid-template-columns:minmax(0,1fr);padding:7px 10px;border-bottom:1px solid var(--line)}.admin-kpi-round-table th:first-child,.admin-kpi-round-table td:nth-child(2){width:auto}.admin-kpi-round-table th,.admin-kpi-round-table td{border:0;padding:4px 0;min-width:0}}
@media(max-width:420px){.admin-kpi-tabs:has(.admin-kpi-round-tab){grid-template-columns:1fr}}
`;document.head.append(adminKpiTeamStyle);
