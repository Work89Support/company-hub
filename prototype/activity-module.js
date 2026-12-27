/* Daily Activity module — loaded after the core application. */
let ACTIVITY_ROWS=[];
let ACTIVITY_ASSIGNMENTS=[];
let ACTIVITY_FILES=[];
let ACTIVITY_WORK_SESSIONS=[];
let ACTIVITY_READY=false;
let ACTIVITY_LOADING=false;
let ACTIVITY_ERROR='';
const ACTIVITY_TODAY=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let ACTIVITY_RANGE_MODE='month';
let ACTIVITY_FILTER={department:'',status:'',query:'',flag:'',quality:'',from:ACTIVITY_TODAY.slice(0,7)+'-01',to:ACTIVITY_TODAY};
let ACTIVITY_PAGE=1;
const ACTIVITY_PAGE_SIZE=100;
const ACTIVITY_PRODUCTION_URL='https://work89support.github.io/company-hub/prototype/index.html';

NAV.activity={ic:'i-clipboard',t:'บันทึกกิจกรรม'};
if(!NAVGROUPS[0].items.includes('activity')) NAVGROUPS[0].items.push('activity');
for(const role of Object.keys(ROLE_ALLOW)){
  if(!ROLE_ALLOW[role].includes('activity')) ROLE_ALLOW[role].push('activity');
  if(!SIMPLE_ALLOW[role].includes('activity')) SIMPLE_ALLOW[role].push('activity');
}

function activityWorkSessionRows(row){return Array.isArray(row?.activity_work_sessions)?row.activity_work_sessions:[];}
function activityDuration(row){
  const sessions=activityWorkSessionRows(row),minutes=sessions.reduce((sum,item)=>sum+Number(item.duration_minutes||0),0);
  if(sessions.length)return sessions.some(item=>item.duration_minutes==null)?null:minutes/60;
  return row.duration_minutes==null?null:Number(row.duration_minutes)/60;
}
function activityWorkPeriod(row){
  const sessions=activityWorkSessionRows(row);if(!sessions.length)return activityDateLabel(row.activity_date);
  const dates=[...new Set(sessions.map(item=>item.work_date).filter(Boolean))].sort();
  return dates.length>1?`${activityDateLabel(dates[0])}–${activityDateLabel(dates.at(-1))}`:activityDateLabel(dates[0]||row.activity_date);
}
function activityTimeSummary(row){
  const sessions=activityWorkSessionRows(row);if(!sessions.length)return`${activityTime(row.start_time)}–${activityTime(row.end_time)}`;
  if(sessions.length===1)return`${activityTime(sessions[0].start_time)}–${activityTime(sessions[0].end_time)}`;
  return`${nf(sessions.length)} ช่วง · ${nf(new Set(sessions.map(item=>item.work_date)).size)} วัน`;
}
function activityMatchesDateRange(row,from,to){const dates=activityWorkSessionRows(row).map(item=>item.work_date).filter(Boolean);if(!dates.length)dates.push(row.activity_date);return dates.some(date=>(!from||date>=from)&&(!to||date<=to));}
function activityPersonHours(row){
  const sessions=activityWorkSessionRows(row),assignments=activityAssignmentRows(row);
  if(!sessions.length)return activityAssigneeLabels(row).map(label=>[label,activityCountedDuration(row)]);
  const names=new Map(assignments.filter(item=>item.profile_id).map(item=>[item.profile_id,item.display_name||item.source_name]));
  return [...sessions.reduce((map,item)=>{const label=inactiveWorkPerson(item.profile_id)?inactiveWorkLabel:(names.get(item.profile_id)||'ไม่ระบุผู้ทำ');return map.set(label,(map.get(label)||0)+Number(item.duration_minutes||0)/60);},new Map())];
}
function activityAssignmentRows(row){return Array.isArray(row?.activity_assignees)?row.activity_assignees:[];}
function activityAttachmentRows(row){return Array.isArray(row?.activity_files)?row.activity_files:[];}
function activityAssigneeLabels(row){
  const assignments=activityAssignmentRows(row);
  if(assignments.some(a=>a.assignment_type==='department'))return ['ทุกคนในแผนก '+deptName(row.department_code)];
  const label=(id,name)=>inactiveWorkPerson(id,name,row.department_code)?inactiveWorkLabel:String(name||'').trim();
  const labels=[...new Set(assignments.map(a=>label(a.profile_id,a.display_name||a.source_name)).filter(Boolean))];
  return labels.length?labels:[label(row.employee_id,row.employee_name)||'ไม่ระบุ'];
}
function activityOwnerLabel(row){return activityAssigneeLabels(row).join(', ');}
function activityHasResolvedAssignment(row){
  const assignments=activityAssignmentRows(row);
  if(row?.employee_id||assignments.some(a=>a.assignment_type==='department'))return true;
  const people=assignments.filter(a=>a.assignment_type==='person');
  return people.length>0&&people.every(a=>a.profile_id);
}
function activityHasSharedAssignment(row){
  const assignments=activityAssignmentRows(row);
  return assignments.some(a=>a.assignment_type==='department')||assignments.filter(a=>a.assignment_type==='person').length>1;
}
function activityAssigneeIds(row){
  const assignments=activityAssignmentRows(row),ids=new Set(assignments.map(a=>a.profile_id).filter(Boolean));
  if(row?.employee_id)ids.add(row.employee_id);
  if(assignments.some(a=>a.assignment_type==='department')&&typeof TASK_PROFILES!=='undefined'){
    for(const person of TASK_PROFILES){
      const departments=person.department_codes||[person.department_code];
      if(person.is_active!==false&&departments.includes(row.department_code))ids.add(person.id);
    }
  }
  return [...ids];
}
function activityCountedDuration(row){return row.time_flag==='ok'&&!(typeof entryMissing==='function'&&entryMissing(row).length)?(activityDuration(row)||0):0;}
function activityDateLabel(value){
  if(!value)return '-';
  const d=new Date(value+'T00:00:00');
  return d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit'});
}
function activityTime(value){return value?String(value).slice(0,5):'-';}
function activityQualityFlags(row){
  if(Array.isArray(row.data_quality_flags))return row.data_quality_flags;
  if(typeof row.data_quality_flags==='string')return row.data_quality_flags.replace(/^\{|\}$/g,'').split(',').map(v=>v.replace(/^"|"$/g,'').trim()).filter(Boolean);
  return [];
}
const ACTIVITY_REVIEW_FLAGS=new Set(['missing_employee','missing_status','missing_start_time','missing_end_time','start_invalid_time','end_invalid_time','corrected_date','unexpected_year']);
function activityReviewFlags(row){return typeof entryMissing==='function'?entryMissing(row):activityQualityFlags(row).filter(flag=>ACTIVITY_REVIEW_FLAGS.has(flag));}
const ACTIVITY_QUALITY_LABELS={missing_employee:'ไม่มีชื่อพนักงาน',missing_status:'ไม่มีสถานะ',missing_start_time:'ไม่มีเวลาเริ่ม',missing_end_time:'ไม่มีเวลาจบ',corrected_date:'แก้ปีวันที่',date_range_end:'ใช้วันสิ้นสุดกะ',inherited_date:'ใช้วันที่แถวก่อน',start_invalid_time:'เวลาเริ่มไม่ถูกต้อง',end_invalid_time:'เวลาจบไม่ถูกต้อง'};
function activityQualityLabel(flag){return ACTIVITY_QUALITY_LABELS[flag]||String(flag||'').replaceAll('_',' ');}
const ACTIVITY_EXPECTED_SOURCES=[
  ['BOM','ทีมบริหาร (Management)'],['FIN','การเงิน (Finance)'],['AUD123','ออดิท (Audit)'],['HR','ทรัพยากรบุคคล (HR)'],['KPI','ทีม KPI'],
  ['GRAPHIC','Content Creative'],['MKT','การตลาด (Marketing)'],['PROG','Programmer'],['CRM','ลูกค้าสัมพันธ์ (CRM)'],
  ['ADMIN','แอดมิน (Admin) X8'],['ADMIN','แอดมิน (Admin) X5'],['ADMIN','แอดมิน (Admin) X1'],['QC','QC (ตรวจสอบคุณภาพ)'],['BO','Data Provider']
];
function activityReadinessData(){
  const expected=['admin','exec'].includes(AUTH_DB_ROLE)?DEPTS:DEPTS.filter(d=>canViewDept(d.code));
  return expected.map(d=>{const rows=ACTIVITY_ROWS.filter(r=>r.department_code===d.code),dates=rows.map(r=>r.activity_date).filter(Boolean).sort();return {code:d.code,sheet:d.name,rows:rows.length,from:dates[0]||'',to:dates.at(-1)||'',review:rows.filter(r=>activityReviewFlags(r).length).length,state:rows.length?'ready':'missing'};});
}
function activityReadinessBlock(executive=false){
  const data=activityReadinessData(),missing=data.filter(x=>x.state==='missing').length,ready=data.length-missing;
  return `<details class="card activity-readiness"><summary><span>${sic('i-clipboard')} <b>ความพร้อมข้อมูลรายแผนก</b></span><span class="activity-summary-counts"><em>${nf(ready)} แผนกพร้อม</em>${missing?`<em class="warn">${nf(missing)} แผนกยังไม่มีข้อมูล</em>`:''}<i aria-hidden="true">⌄</i></span></summary><div class="pad"><div class="activity-readiness-grid">${data.map(x=>`<button class="activity-readiness-item ${x.state==='missing'?'missing':'ready'}" onclick="${x.graphic?"go('graphic')":`ACTIVITY_FILTER.department='${esc(x.code)}';ACTIVITY_PAGE=1;go('activity')`}"><span><b>${esc(x.sheet)}</b><small>${x.state==='missing'?'ยังไม่มีบันทึกจริง':nf(x.rows)+(x.graphic?' งาน':' กิจกรรม')}</small></span>${x.rows?`<em>${activityDateLabel(x.from)}–${activityDateLabel(x.to)} · ${x.graphic?'รอตรวจ':'ตรวจ'} ${nf(x.review)}</em>`:''}</button>`).join('')}</div>${executive&&missing?`<div class="ai-note" style="margin-top:12px"><b>ข้อควรระวัง:</b> แผนกที่ขึ้นว่า “ยังไม่มีบันทึกจริง” จะไม่ถูกนำไปตีความว่าผลงานเป็นศูนย์</div>`:''}</div></details>`;
}
function activityVisibleRows(){
  const q=ACTIVITY_FILTER.query.trim().toLowerCase();
  return ACTIVITY_ROWS.filter(r=>(!ACTIVITY_FILTER.department||r.department_code===ACTIVITY_FILTER.department)
    &&(!ACTIVITY_FILTER.status||r.status===ACTIVITY_FILTER.status)
    &&(!ACTIVITY_FILTER.flag||r.time_flag===ACTIVITY_FILTER.flag)
    &&(!ACTIVITY_FILTER.quality||(ACTIVITY_FILTER.quality==='review'?activityReviewFlags(r).length>0:activityQualityFlags(r).includes(ACTIVITY_FILTER.quality)))
    &&activityMatchesDateRange(r,ACTIVITY_FILTER.from,ACTIVITY_FILTER.to)
    &&(!q||[activityOwnerLabel(r),r.activity,r.category,r.department_label,r.worksite,r.operational_issue,r.result_note].some(v=>String(v||'').toLowerCase().includes(q))));
}
function activitySet(key,value){ACTIVITY_FILTER[key]=value;if(key==='from'||key==='to')ACTIVITY_RANGE_MODE='custom';ACTIVITY_PAGE=1;RENDER.activity();}
function activityClear(){ACTIVITY_RANGE_MODE='all';ACTIVITY_FILTER={department:'',status:'',query:'',flag:'',quality:'',from:'',to:''};ACTIVITY_PAGE=1;RENDER.activity();}
function activitySetPeriod(mode){ACTIVITY_RANGE_MODE=mode;const base={department:ACTIVITY_FILTER.department,status:ACTIVITY_FILTER.status,query:ACTIVITY_FILTER.query,flag:ACTIVITY_FILTER.flag,quality:ACTIVITY_FILTER.quality,from:'',to:''};if(mode==='today')base.from=base.to=ACTIVITY_TODAY;if(mode==='month'){base.from=ACTIVITY_TODAY.slice(0,7)+'-01';base.to=ACTIVITY_TODAY;}ACTIVITY_FILTER=base;ACTIVITY_PAGE=1;RENDER.activity();}
function activityReviewDepartment(code){ACTIVITY_FILTER.department=code;ACTIVITY_FILTER.quality='review';ACTIVITY_PAGE=1;RENDER.activity();document.querySelector('.activity-scroll')?.scrollIntoView({behavior:'smooth',block:'start'});}
function activityReviewQueue(){
  const review=ACTIVITY_ROWS.filter(row=>activityReviewFlags(row).length),missingName=review.filter(row=>activityReviewFlags(row).includes('missing_employee')).length,groups=DEPTS.map(dept=>({dept,count:review.filter(row=>row.department_code===dept.code).length})).filter(row=>row.count).sort((a,b)=>b.count-a.count);
  return `<details class="card activity-review-queue" ${ACTIVITY_FILTER.quality==='review'?'open':''}><summary><span>${sic('i-target')} <b>คิวตรวจข้อมูลแบบกลุ่ม</b></span><span class="activity-summary-counts"><em>${nf(review.length)} รายการ</em>${missingName?`<em class="warn">ไม่มีชื่อ ${nf(missingName)}</em>`:''}<i aria-hidden="true">⌄</i></span></summary><div class="pad"><div class="activity-review-groups">${groups.map(({dept,count})=>`<button class="tbtn" onclick="activityReviewDepartment('${dept.code}')"><span>${esc(dept.name)}</span><b>${nf(count)}</b></button>`).join('')||'<span class="muted">ไม่มีรายการต้องตรวจ</span>'}</div><div class="activity-review-actions"><span class="muted">เลือกแผนกเพื่อตรวจรายการ หรือส่งออกไปแก้ที่ข้อมูลต้นทาง</span><button class="tbtn" onclick="exportActivityReviewQueue()">ส่งออก CSV</button></div></div></details>`;
}
function exportActivityReviewQueue(){const rows=activityVisibleRows().filter(row=>activityReviewFlags(row).length);downloadRows([['ID','วันที่','แผนก','พนักงาน','กิจกรรม','จุดที่ต้องตรวจ'],...rows.map(row=>[row.id,row.activity_date,row.department_label||deptName(row.department_code),row.employee_name,row.activity,activityReviewFlags(row).map(activityQualityLabel).join(' | ')])],`activity-review-${ACTIVITY_TODAY}.csv`);}
function activityPage(page){ACTIVITY_PAGE=Math.max(1,page);RENDER.activity();document.querySelector('.activity-scroll')?.scrollIntoView({behavior:'smooth',block:'start'});}
function canManageActivity(row){return isExecutiveRole()||(AUTH_DB_ROLE==='lead'&&MANAGE_DEPTS.includes(row.department_code));}
function openActivityTime(id){
  const row=ACTIVITY_ROWS.find(r=>String(r.id)===String(id));if(!row||!canManageActivity(row))return;
  showModal(`<div class="modal-h"><div><h3>ตรวจและยืนยันเวลา</h3><div class="muted" style="font-size:11.5px">${esc(activityOwnerLabel(row))} · ${activityDateLabel(row.activity_date)} · ${esc(row.department_label||deptName(row.department_code))}</div></div><button class="x" onclick="closeModal()">×</button></div><div class="pad"><div class="ai-note"><b>ค่าต้นทาง:</b> ${esc(row.source_start_raw||'(ไม่มีค่าเดิม)')} – ${esc(row.source_end_raw||'(ไม่มีค่าเดิม)')}<br><span class="muted">รายการที่นำเข้าก่อน Migration 009 อาจไม่มีค่าต้นทาง ให้ตรวจจากชีตเดิมก่อนยืนยัน</span></div><div class="two" style="margin-top:14px"><div class="field"><label>เวลาเริ่มที่ถูกต้อง</label><input class="fin" id="avStart" type="time" value="${activityTime(row.start_time)==='-'?'':activityTime(row.start_time)}"></div><div class="field"><label>เวลาสิ้นสุดที่ถูกต้อง</label><input class="fin" id="avEnd" type="time" value="${activityTime(row.end_time)==='-'?'':activityTime(row.end_time)}"></div></div><div class="field"><label>หมายเหตุ / หลักฐานอ้างอิง</label><textarea class="fin" id="avNote" rows="3" placeholder="เช่น ตรวจจาก Google Sheet ต้นทางแล้ว"></textarea></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="tbtn" onclick="closeModal()">ยกเลิก</button><button class="tbtn primary" id="avSave" onclick="saveActivityTime('${esc(row.id)}')">ยืนยันเวลา</button></div></div>`);
}
async function saveActivityTime(id){
  const start=val('avStart'),end=val('avEnd'),note=normSp(val('avNote'));if(!start||!end){toast('กรุณาระบุเวลาเริ่มและสิ้นสุด','info');return;}
  const btn=document.getElementById('avSave');if(btn){btn.disabled=true;btn.textContent='กำลังบันทึก…';}
  try{const result=await SB.rpc('verify_daily_activity_time',{target_id:Number(id),corrected_start:start,corrected_end:end,note});if(result.error)throw result.error;const index=ACTIVITY_ROWS.findIndex(r=>String(r.id)===String(id));if(index>=0)ACTIVITY_ROWS[index]=result.data;closeModal();RENDER.activity();toast('ยืนยันเวลาและบันทึกผู้ตรวจแล้ว');}
  catch(error){if(btn){btn.disabled=false;btn.textContent='ยืนยันเวลา';}toast('บันทึกไม่สำเร็จ · '+(error.message||'กรุณารัน Migration 009'),'info');}
}

function activityLoadingHTML(){
  const openedAsFile=typeof location!=='undefined'&&location.protocol==='file:';
  if(ACTIVITY_ERROR){
    const action=openedAsFile
      ?`<a class="tbtn primary" href="${ACTIVITY_PRODUCTION_URL}">เปิดระบบจริง</a>`
      :'<button class="tbtn primary" onclick="retryActivities()">ลองโหลดอีกครั้ง</button>';
    return `${crumb('หน้าแรก','บันทึกกิจกรรม')}<div class="page-h"><div><h1>บันทึกกิจกรรม</h1><p>ไม่สามารถแสดงข้อมูลได้ในขณะนี้</p></div></div><div class="card pad" role="alert"><h3>${openedAsFile?'กรุณาเปิดผ่าน URL ระบบจริง':'โหลดข้อมูลกิจกรรมไม่สำเร็จ'}</h3><p class="muted">${esc(ACTIVITY_ERROR)}</p><div style="margin-top:14px">${action}</div></div>`;
  }
  return `${crumb('หน้าแรก','บันทึกกิจกรรม')}<div class="page-h"><div><h1>บันทึกกิจกรรม</h1><p>กำลังโหลดข้อมูลตามสิทธิ์ของคุณ…</p></div></div><div class="card pad" role="status" aria-live="polite"><b>กำลังเชื่อมต่อฐานข้อมูลกิจกรรม</b><p class="muted" style="margin-bottom:0">กรุณารอสักครู่ ระบบกำลังตรวจสิทธิ์และโหลดรายการล่าสุด</p></div>`;
}

function retryActivities(){
  if(ACTIVITY_LOADING)return;
  ACTIVITY_ERROR='';
  if(VIEW==='activity')RENDER.activity();
  void loadActivities();
}

async function loadActivities(){
  if(ACTIVITY_LOADING)return;
  if(!SB){
    ACTIVITY_READY=false;
    ACTIVITY_ERROR=typeof location!=='undefined'&&location.protocol==='file:'
      ?'ไฟล์ที่เปิดจากเครื่องไม่ได้เชื่อมต่อฐานข้อมูล กรุณาใช้ลิงก์ Company Hub ระบบจริง'
      :'ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล กรุณาเข้าสู่ระบบใหม่';
    if(VIEW==='activity')main.innerHTML=activityLoadingHTML();
    return;
  }
  ACTIVITY_LOADING=true;
  ACTIVITY_ERROR='';
  try{
    const [result,assignmentResult,fileResult,sessionResult]=await Promise.all([sbAllRows('daily_activities','activity_date',false),sbAllRows('activity_assignees','activity_id',true),sbAllRows('activity_files','created_at',true),sbAllRows('activity_work_sessions','work_date',true)]);
    if(result.error)throw result.error;if(assignmentResult.error)throw assignmentResult.error;if(fileResult.error)throw fileResult.error;
    ACTIVITY_ASSIGNMENTS=assignmentResult.data||[];
    ACTIVITY_FILES=fileResult.data||[];
    ACTIVITY_WORK_SESSIONS=sessionResult.error?[]:(sessionResult.data||[]);
    const byActivity=ACTIVITY_ASSIGNMENTS.reduce((map,item)=>{const key=String(item.activity_id);if(!map.has(key))map.set(key,[]);map.get(key).push(item);return map;},new Map());
    const filesByActivity=ACTIVITY_FILES.reduce((map,item)=>{const key=String(item.activity_id);if(!map.has(key))map.set(key,[]);map.get(key).push(item);return map;},new Map());
    const sessionsByActivity=ACTIVITY_WORK_SESSIONS.reduce((map,item)=>{const key=String(item.activity_id);if(!map.has(key))map.set(key,[]);map.get(key).push(item);return map;},new Map());
    ACTIVITY_ROWS=(result.data||[]).filter(row=>row.is_active!==false).map(row=>({...row,activity_assignees:byActivity.get(String(row.id))||[],activity_files:filesByActivity.get(String(row.id))||[],activity_work_sessions:sessionsByActivity.get(String(row.id))||[]}));
    ACTIVITY_READY=true;
    if(VIEW==='activity')RENDER.activity();
    if(VIEW==='dash')RENDER.dash();
    if(VIEW==='board')RENDER.board(BOARD_DEPT);
    if(VIEW==='timeline')RENDER.timeline();
  }catch(error){
    ACTIVITY_READY=false;
    ACTIVITY_ERROR=(error&&error.message)||'กรุณาลองใหม่ หรือติดต่อผู้ดูแลระบบพร้อมแจ้งเวลาที่พบปัญหา';
    if(VIEW==='activity')main.innerHTML=activityLoadingHTML();
    console.error('activity load failed',error);
  }finally{
    ACTIVITY_LOADING=false;
  }
}

RENDER.activity=function(){
  if(!ACTIVITY_READY){
    main.innerHTML=activityLoadingHTML();
    if(!ACTIVITY_LOADING&&!ACTIVITY_ERROR)void loadActivities();
    return;
  }
  const rows=activityVisibleRows();
  const departments=[...new Map(ACTIVITY_ROWS.map(r=>[r.department_code,r.department_label||deptName(r.department_code)])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'th'));
  const statuses=[...new Set(ACTIVITY_ROWS.map(r=>r.status).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'th'));
  const people=new Set(rows.flatMap(activityAssigneeLabels).filter(label=>label!==inactiveWorkLabel)).size;
  const hours=rows.reduce((sum,r)=>sum+activityCountedDuration(r),0);
  const completed=rows.filter(r=>/Completed|เสร็จ/i.test(r.status)).length;
  const flagged=rows.filter(r=>r.time_flag!=='ok').length;
  const qualityRows=rows.filter(r=>activityReviewFlags(r).length>0).length;
  const flagCounts=rows.reduce((o,r)=>(o[r.time_flag]=(o[r.time_flag]||0)+1,o),{});
  const byDepartment=[...rows.reduce((m,r)=>m.set(r.department_label||deptName(r.department_code),(m.get(r.department_label||deptName(r.department_code))||0)+1),new Map())].map(([label,v])=>({label:esc(label),v})).sort((a,b)=>b.v-a.v);
  const byPerson=[...rows.reduce((m,r)=>{for(const [key,hours] of activityPersonHours(r))if(key!==inactiveWorkLabel)m.set(key,(m.get(key)||0)+hours);return m;},new Map())].map(([label,v])=>({label:esc(label),v:Number(v.toFixed(1))})).sort((a,b)=>b.v-a.v).slice(0,8);
  const byCategory=[...rows.reduce((m,r)=>{const key=r.category||'ไม่ระบุ';return m.set(key,(m.get(key)||0)+1);},new Map())].map(([label,v])=>({label:esc(label),v})).sort((a,b)=>b.v-a.v).slice(0,8);
  const byStatus=[...rows.reduce((m,r)=>{const key=r.status||'ไม่ระบุ';return m.set(key,(m.get(key)||0)+1);},new Map())].map(([label,v])=>({label:esc(label),v})).sort((a,b)=>b.v-a.v);
  const pages=Math.max(1,Math.ceil(rows.length/ACTIVITY_PAGE_SIZE));
  if(ACTIVITY_PAGE>pages)ACTIVITY_PAGE=pages;
  const from=(ACTIVITY_PAGE-1)*ACTIVITY_PAGE_SIZE,pageRows=rows.slice(from,from+ACTIVITY_PAGE_SIZE);
  main.innerHTML=`${crumb('หน้าแรก','บันทึกกิจกรรม')}
    <div class="page-h"><div><h1>บันทึกกิจกรรม</h1><p>บันทึกงานผ่านระบบ · เจ้าของรายการผูกกับบัญชีผู้ใช้ · จำกัดการแก้ไขตามสิทธิ์</p>${sourceBadge('live','บันทึกผ่าน Company Hub','ข้อมูลเก่าเก็บไว้เป็นประวัติ · ข้อมูลใหม่กรอกตรงในระบบ')}</div><div><button class="tbtn primary" onclick="openActivityEntry()">+ บันทึกกิจกรรม</button> <button class="tbtn" onclick="go('completeness')">ข้อมูลที่ต้องเติม</button></div></div>
    <div class="activity-kpis">
      <div class="activity-kpi"><div>รายการที่เห็น</div><div class="n">${nf(rows.length)}</div><div class="sub">ตามตัวกรองปัจจุบัน</div></div>
      <div class="activity-kpi"><div>พนักงาน</div><div class="n">${nf(people)}</div><div class="sub">รายชื่อไม่ซ้ำ</div></div>
      <div class="activity-kpi"><div>เวลาที่นับได้</div><div class="n">${nf(hours.toFixed(1))}</div><div class="sub">ชั่วโมง · เฉพาะรายการข้อมูลครบและเวลาผ่าน</div></div>
      <div class="activity-kpi"><div>เสร็จ</div><div class="n">${nf(completed)}</div><div class="sub">รายการ</div></div>
      <div class="activity-kpi review"><div>ต้องตรวจเวลา</div><div class="n">${nf(flagged)}</div><div class="sub">ไม่ครบ ${nf(flagCounts.missing||0)} · ข้ามวัน ${nf(flagCounts.overnight||0)} · ผิดปกติ ${nf(flagCounts.suspicious||0)} · ไม่นับ ${nf(flagCounts.excluded_all_day||0)}</div></div>
      <div class="activity-kpi quality"><div>ต้องตรวจข้อมูล</div><div class="n">${nf(qualityRows)}</div><div class="sub">ชื่อ · สถานะ · วันที่ · รูปแบบเวลา</div></div>
    </div>
    <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:16px">
      <div class="card"><div class="card-h"><h3>${sic('i-board')} กิจกรรมตามแผนก</h3><span class="act">คลิกชื่อแผนกในตัวกรองเพื่อเจาะลึก</span></div><div class="pad">${hbars(byDepartment)}</div></div>
      <div class="card"><div class="card-h"><h3>${sic('i-users')} พนักงาน (ชั่วโมงสูงสุด)</h3><span class="act">Top 8 · ชั่วโมงที่ตรวจผ่าน</span></div><div class="pad">${hbars(byPerson)}</div></div>
      <div class="card"><div class="card-h"><h3>${sic('i-clipboard')} ตามประเภทงาน</h3><span class="act">Top 8</span></div><div class="pad">${hbars(byCategory)}</div></div>
      <div class="card"><div class="card-h"><h3>${sic('i-target')} ตามสถานะ</h3><span class="act">ข้อมูลตามตัวกรอง</span></div><div class="pad">${hbars(byStatus)}</div></div>
    </div>
    ${activityReadinessBlock(false)}
    ${activityReviewQueue()}
    <div class="card pad activity-filter-card">
      <div class="activity-periods"><b>รายการกิจกรรม</b><div><button class="tbtn sm ${ACTIVITY_RANGE_MODE==='today'?'primary':''}" onclick="activitySetPeriod('today')">วันนี้</button><button class="tbtn sm ${ACTIVITY_RANGE_MODE==='month'?'primary':''}" onclick="activitySetPeriod('month')">เดือนนี้</button><button class="tbtn sm ${ACTIVITY_RANGE_MODE==='all'?'primary':''}" onclick="activitySetPeriod('all')">ทั้งหมด</button></div><span>ค่าเริ่มต้นแสดงเดือนปัจจุบัน</span></div>
      <div class="activity-filters activity-filters-primary">
        <div class="field"><label>แผนก</label><select class="fin" onchange="activitySet('department',this.value)"><option value="">ทั้งหมดที่มีสิทธิ์</option>${departments.map(([code,label])=>`<option value="${esc(code)}" ${ACTIVITY_FILTER.department===code?'selected':''}>${esc(label)}</option>`).join('')}</select></div>
        <div class="field"><label>สถานะ</label><select class="fin" onchange="activitySet('status',this.value)"><option value="">ทั้งหมด</option>${statuses.map(s=>`<option ${ACTIVITY_FILTER.status===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
        <div class="field grow"><label>ค้นหา</label><input class="fin" value="${esc(ACTIVITY_FILTER.query)}" placeholder="ชื่อพนักงาน / กิจกรรม / หมวด" oninput="ACTIVITY_FILTER.query=this.value;ACTIVITY_PAGE=1;clearTimeout(window._activityQ);window._activityQ=setTimeout(()=>RENDER.activity(),200)"></div>
        <button class="tbtn" onclick="activityClear()">ล้างตัวกรอง</button>
      </div>
      <details class="activity-advanced" ${(ACTIVITY_FILTER.flag||ACTIVITY_FILTER.quality||ACTIVITY_RANGE_MODE==='custom')?'open':''}><summary>ตัวกรองเพิ่มเติม${(ACTIVITY_FILTER.flag||ACTIVITY_FILTER.quality||ACTIVITY_RANGE_MODE==='custom')?' · กำลังใช้งาน':''}</summary><div class="activity-advanced-grid"><div class="field"><label>ตรวจเวลา</label><select class="fin" onchange="activitySet('flag',this.value)"><option value="">ทั้งหมด</option><option value="overnight" ${ACTIVITY_FILTER.flag==='overnight'?'selected':''}>ข้ามวัน</option><option value="excluded_all_day" ${ACTIVITY_FILTER.flag==='excluded_all_day'?'selected':''}>ไม่นับทั้งวัน</option><option value="suspicious" ${ACTIVITY_FILTER.flag==='suspicious'?'selected':''}>ผิดปกติ</option><option value="missing" ${ACTIVITY_FILTER.flag==='missing'?'selected':''}>เวลาไม่ครบ</option></select></div><div class="field"><label>คุณภาพข้อมูล</label><select class="fin" onchange="activitySet('quality',this.value)"><option value="">ทั้งหมด</option><option value="review" ${ACTIVITY_FILTER.quality==='review'?'selected':''}>มีจุดต้องตรวจ</option><option value="missing_employee" ${ACTIVITY_FILTER.quality==='missing_employee'?'selected':''}>ไม่มีชื่อพนักงาน</option><option value="missing_status" ${ACTIVITY_FILTER.quality==='missing_status'?'selected':''}>ไม่มีสถานะ</option><option value="corrected_date" ${ACTIVITY_FILTER.quality==='corrected_date'?'selected':''}>แก้ปีวันที่</option><option value="date_range_end" ${ACTIVITY_FILTER.quality==='date_range_end'?'selected':''}>วันที่เป็นช่วงกะ</option></select></div><div class="field"><label>ตั้งแต่</label><input type="date" class="fin" value="${ACTIVITY_FILTER.from}" onchange="activitySet('from',this.value)"></div><div class="field"><label>ถึง</label><input type="date" class="fin" value="${ACTIVITY_FILTER.to}" onchange="activitySet('to',this.value)"></div></div></details>
      <div class="activity-scroll"><table class="activity-table"><thead><tr><th>วันที่</th><th>แผนก / เว็บ</th><th>พนักงาน</th><th>กิจกรรม / ผลลัพธ์</th><th>หมวด</th><th>เวลา / ตรวจ</th><th>ชม.</th><th>สถานะ / คุณภาพ</th></tr></thead><tbody>
      ${pageRows.map(r=>{const quality=activityReviewFlags(r),files=activityAttachmentRows(r),sessions=activityWorkSessionRows(r),canEdit=typeof entryCanEdit==='function'&&entryCanEdit(r),canDelete=typeof activityCanDelete==='function'&&activityCanDelete(r);return `<tr><td class="nowrap">${activityWorkPeriod(r)}</td><td>${esc(r.department_label||deptName(r.department_code))}${r.worksite?`<br><span class="muted">${esc(r.worksite)}</span>`:''}</td><td class="nowrap"><b>${esc(activityOwnerLabel(r))}</b>${activityHasSharedAssignment(r)?'<br><span class="tag">งานร่วม</span>':''}${canDelete?`<br><button class="tbtn sm danger activity-mobile-delete" onclick="confirmDeleteActivity('${r.id}')">ลบบันทึก</button>`:''}</td><td class="work">${esc(r.activity)}${canEdit||canDelete?`<br><span class="activity-row-actions">${canEdit?`<button class="tbtn sm" onclick="openActivityEntry('${r.id}')">รายละเอียด / แนบไฟล์</button>`:''}${canDelete?`<button class="tbtn sm danger" onclick="confirmDeleteActivity('${r.id}')">ลบกิจกรรม</button>`:''}</span>`:''}${files.length?`<br><span class="tag">📎 ${nf(files.length)} ไฟล์</span>`:''}${sessions.length>1?`<br><span class="tag">🕒 ${nf(sessions.length)} ช่วงเวลา</span>`:''}${r.result_note?`<br><span class="muted">ผลลัพธ์: ${esc(r.result_note)}</span>`:''}${r.operational_issue?`<br><span class="activity-issue">ปัญหา: ${esc(r.operational_issue)}</span>`:''}</td><td>${esc(r.category||'-')}</td><td class="nowrap">${activityTimeSummary(r)}${r.time_flag!=='ok'&&canManageActivity(r)?`<br><button class="tbtn sm" style="margin-top:5px" onclick="openActivityTime('${esc(r.id)}')">ตรวจ/แก้เวลา</button>`:''}</td><td>${activityDuration(r)==null?'<span class="muted">-</span>':activityDuration(r).toFixed(2)}${r.time_flag!=='ok'?`<br><span class="activity-flag">${esc(r.time_flag)}</span>`:''}</td><td>${esc(r.status||'-')}${quality.length?`<br><span class="activity-quality" title="${esc(quality.map(activityQualityLabel).join(' · '))}">${nf(quality.length)} จุดต้องตรวจ</span>`:''}</td></tr>`}).join('')}
      </tbody></table>${rows.length?`<div class="activity-pages"><span>แสดง ${nf(from+1)}–${nf(Math.min(from+ACTIVITY_PAGE_SIZE,rows.length))} จาก ${nf(rows.length)} รายการ</span><div><button class="tbtn sm" ${ACTIVITY_PAGE<=1?'disabled':''} onclick="activityPage(${ACTIVITY_PAGE-1})">← ก่อนหน้า</button><span>หน้า ${nf(ACTIVITY_PAGE)} / ${nf(pages)}</span><button class="tbtn sm" ${ACTIVITY_PAGE>=pages?'disabled':''} onclick="activityPage(${ACTIVITY_PAGE+1})">ถัดไป →</button></div></div>`:'<div class="activity-empty">ไม่พบข้อมูลตามตัวกรอง</div>'}</div>
    </div>`;
};

function activityAnswer(question){
  const q=String(question||'').toLowerCase();
  if(!/กิจกรรม|activity|ชั่วโมง|เวลาทำงาน|พนักงาน/.test(q))return null;
  const rows=activityVisibleRows(), hours=rows.reduce((s,r)=>s+activityCountedDuration(r),0),review=rows.filter(r=>r.time_flag!=='ok'),quality=rows.filter(r=>activityReviewFlags(r).length>0);
  const byDept={}; rows.forEach(r=>{const k=r.department_label||r.department_code;byDept[k]=(byDept[k]||0)+activityCountedDuration(r);});
  const top=Object.entries(byDept).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return `พบ <b>${nf(rows.length)}</b> กิจกรรม จาก <b>${nf(new Set(rows.flatMap(activityAssigneeLabels).filter(Boolean)).size)}</b> ผู้รับผิดชอบ รวมเวลาที่ผ่านการตรวจ <b>${nf(hours.toFixed(1))} ชั่วโมง</b> · ต้องตรวจเวลา <b>${nf(review.length)} รายการ</b> · ต้องตรวจข้อมูล <b>${nf(quality.length)} รายการ</b>${top.length?`<br><br><b>ชั่วโมงสูงสุดตามแผนก</b><br>${top.map(([k,v],i)=>`${i+1}. ${esc(k)} — ${nf(v.toFixed(1))} ชม.`).join('<br>')}`:''}`;
}

const coreAsk=ask;
ask=function(question,bodyId,inputId){
  const answer=activityAnswer(question);
  if(!answer)return coreAsk(question,bodyId,inputId);
  const body=document.getElementById(bodyId||'chatBody'), input=document.getElementById(inputId||'chatInput');
  if(!body)return;
  const safe=esc(String(question||'').trim()); if(!safe)return;
  body.insertAdjacentHTML('beforeend',`<div class="msg u">${safe}</div><div class="msg a">${answer}<div class="src">แหล่งข้อมูล: daily_activities · จำกัดตามสิทธิ์แผนก</div></div>`);
  if(input)input.value=''; body.scrollTop=body.scrollHeight;
};

const coreOnLoggedIn=onLoggedIn;
onLoggedIn=async function(session){
  const started=await coreOnLoggedIn(session);
  if(!started||!CLOUD||!ACCESS_PROFILE)return;
  await loadActivities();
  try{let timer;const reload=()=>{clearTimeout(timer);timer=setTimeout(loadActivities,350);};SB.channel('ch_daily_activities').on('postgres_changes',{event:'*',schema:'public',table:'daily_activities'},reload).on('postgres_changes',{event:'*',schema:'public',table:'activity_files'},reload).subscribe();}catch(error){}
  buildNav(); if(VIEW==='activity')RENDER.activity();
};

if(typeof talkContextQuestions==='function'){
  const coreTalkContextQuestions=talkContextQuestions;
  talkContextQuestions=function(){
    if(VIEW==='activity')return ['สรุปกิจกรรมและชั่วโมงที่นับได้','แผนกไหนมีชั่วโมงสูงสุด','มีรายการเวลาผิดปกติกี่รายการ'];
    return coreTalkContextQuestions();
  };
}

buildNav();
