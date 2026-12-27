// Missing entry fields belong to the completion queue, not the approval workflow.
if(typeof boardActivityStatus==='function')boardActivityStatus=function(row){
 const status=String(row.status||'').toLowerCase();
 if(/completed|done|เสร็จ|สำเร็จ/.test(status))return 'done';
 if(/waiting|pending|block|รอ|ค้าง|เลื่อน|ปัญหา/.test(status))return 'block';
 if(/progress|doing|กำลัง|ดำเนิน/.test(status))return 'doing';
 return 'todo';
};
/* Read the existing RLS-scoped work; names are never treated as login IDs. */
let TEAM_BOARD={department:'',person:'',group:'person',query:'',state:'open',limit:30};
NAV.teamBoard={ic:'i-grid',t:'บอร์ดทีม / รายคน'};
NAVGROUPS[0].items.splice(1,0,'teamBoard');
for(const roles of [ROLE_ALLOW,SIMPLE_ALLOW])for(const role of Object.keys(roles))if(!roles[role].includes('teamBoard'))roles[role].push('teamBoard');
function teamAccountName(id,fallback){return TASK_PROFILES.find(p=>p.id===id)?.display_name||fallback||'ยังไม่ระบุชื่อ';}
function teamPersonKey(department,name){return 'name:'+JSON.stringify([department,String(name||'').trim()]);}
function teamWorkPeople(work){
 const people=teamRawWorkPeople(work).filter(person=>{
  const id=person.key.startsWith('user:')?person.key.slice(5):'';
  return !inactiveWorkPerson(id,person.name,work.dept);
 });
 return people.length?people:[{key:'unassigned',name:'ยังไม่มอบหมาย',linked:false}];
}
function teamRawWorkPeople(work){
 if(work._source==='graphic'){
  const job=GRAPHIC_JOBS.find(j=>j.id===work.id);if(!job)return [];
  const members=gpJobMemberRows(job.id).map(m=>({id:m.profile_id||m.linked_profile_id,name:m.full_name||m.username}));
  if(job.assignee_id||!members.length)members.push({id:job.assignee_id,name:job.assignee_name||'ยังไม่มอบหมาย'});
  return [...new Map(members.map(m=>{const key=m.id?'user:'+m.id:teamPersonKey(work.dept,m.name);return [key,{key,name:teamAccountName(m.id,m.name),linked:!!m.id}];})).values()];
 }
 if(work._source==='activity'){
  const row=work.sourceRow||{},assignments=typeof activityAssignmentRows==='function'?activityAssignmentRows(row):[];
  if(assignments.some(a=>a.assignment_type==='department')){
   const ids=typeof activityAssigneeIds==='function'?activityAssigneeIds(row):[];
   return ids.length?ids.map(id=>({key:'user:'+id,name:teamAccountName(id),linked:true})):[{key:'department:'+work.dept,name:'ทุกคนในแผนก '+deptName(work.dept),linked:true}];
  }
  if(assignments.length)return assignments.map(a=>({key:a.profile_id?'user:'+a.profile_id:teamPersonKey(work.dept,a.source_name),name:a.profile_id?teamAccountName(a.profile_id,a.display_name||a.source_name):(a.source_name||'ยังไม่จับคู่บัญชี'),linked:!!a.profile_id}));
  return [{key:row.employee_id?'user:'+row.employee_id:teamPersonKey(work.dept,row.employee_name),name:teamAccountName(row.employee_id,row.employee_name),linked:!!row.employee_id}];
 }
 if(work._source==='issue'&&work.sourceRow?.ownerProfileId){
  const id=work.sourceRow.ownerProfileId;
  return [{key:'user:'+id,name:teamAccountName(id,work.assignee),linked:true}];
 }
 if(work._source==='issue')return [{key:'team:'+JSON.stringify([work.dept,work.assignee]),name:(work.assignee||'ยังไม่ระบุทีม')+' · ทีมรับผิดชอบ',linked:false}];
 return (work.assignees?.length?work.assignees:[work.assignee||'']).map(id=>({key:id?'user:'+id:teamPersonKey(work.dept,''),name:id?shortName(id):'ยังไม่มอบหมาย',linked:!!id}));
}
function teamBoardRows(){return boardAllWork().filter(w=>(!TEAM_BOARD.department||w.dept===TEAM_BOARD.department)&&(!TEAM_BOARD.person||teamWorkPeople(w).some(p=>p.key===TEAM_BOARD.person))&&(TEAM_BOARD.state==='all'||(TEAM_BOARD.state==='done'?w.status==='done':w.status!=='done'))&&(!TEAM_BOARD.query||[w.title,w.desc,...teamWorkPeople(w).map(p=>p.name)].join(' ').toLowerCase().includes(TEAM_BOARD.query.toLowerCase()))).sort((a,b)=>teamWorkDay(b).localeCompare(teamWorkDay(a)));}
function teamWorkDay(w){return String(w.sourceRow?.activity_date||w.sourceRow?.date||w.createdAt||w.startAt||'');}
function teamWorkMeta(w){const date=teamWorkDay(w).slice(0,10);const due=typeof dashboardDueAt==='function'?dashboardDueAt(w):null;return w._deadline===false||['activity','issue'].includes(w._source)?(date?'วันที่ '+date:'ยังไม่มีวันที่'):due?'ส่ง '+due.toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short'}):'ยังไม่กำหนดวันส่ง';}
function openTeamWork(kind,id){
 if(kind==='activity'){const row=ACTIVITY_ROWS.find(r=>String(r.id)===String(id));if(row&&entryCanEdit(row))openActivityEntry(row.id);else openBoardActivity(id);}
 else if(kind==='issue')openProblem(id);else if(kind==='graphic')openGraphicJob(id);else openTask(id);
}
RENDER.teamBoard=function(){
 const departments=DEPTS.filter(d=>canViewDept(d.code));
 if(!departments.some(d=>d.code===TEAM_BOARD.department)){TEAM_BOARD.department=departments.some(d=>d.code===currentDept())?currentDept():(departments[0]?.code||'');TEAM_BOARD.person='';}
 const all=boardAllWork().filter(w=>w.dept===TEAM_BOARD.department);
 const people=new Map();for(const row of all)for(const person of teamWorkPeople(row))people.set(person.key,person);
 if(TEAM_BOARD.person&&!people.has(TEAM_BOARD.person))TEAM_BOARD.person='';
 const rows=teamBoardRows(),groups=TEAM_BOARD.group==='person'?[...people.values()].filter(p=>(!TEAM_BOARD.person||p.key===TEAM_BOARD.person)&&rows.some(w=>teamWorkPeople(w).some(x=>x.key===p.key))).map(p=>({key:p.key,title:p.name,rows:rows.filter(w=>teamWorkPeople(w).some(x=>x.key===p.key))})):Object.entries(STATUS).map(([key,value])=>({key,title:value.t,rows:rows.filter(w=>w.status===key)}));
 const deptName=departments.find(d=>d.code===TEAM_BOARD.department)?.name||'ทีม';
 const done=all.filter(w=>w.status==='done').length,blocked=all.filter(w=>w.status==='block').length;
 const empty=`<section class="team-empty"><div class="team-empty-icon" aria-hidden="true">▦</div><h2>${all.length?'ไม่พบงานตามตัวกรอง':'เริ่มต้นบอร์ดของ'+esc(deptName)}</h2><p>${all.length?'ลองดูงานทุกสถานะ หรือล้างชื่อและคำค้นเพื่อดูภาพรวมของทีม':'เมื่อบันทึกกิจกรรม งานจะแสดงที่นี่ แยกตามคนหรือสถานะได้ทันที'}</p><button class="tbtn ${all.length?'':'primary'}" ${all.length?'data-team-reset':'data-team-create'}>${all.length?'ดูงานทั้งหมดในแผนก':'+ บันทึกกิจกรรมแรก'}</button></section>`;
 main.innerHTML=`<div class="team-page">${crumb('หน้าแรก','บอร์ดทีม / รายคน')}<div class="page-h team-heading"><div><span class="team-eyebrow">TEAM WORKSPACE</span><h1>บอร์ดทีม / รายคน</h1><p>ภาพรวมงานของทีม พร้อมติดตามความคืบหน้ารายคน</p></div><button class="tbtn primary" onclick="openActivityEntry()">+ บันทึกกิจกรรม</button></div><div class="team-overview" aria-label="สรุปงานทั้งแผนก"><div><span>งานทั้งหมดในแผนก</span><strong>${all.length.toLocaleString()}</strong><small>${esc(deptName)}</small></div><div><span>ยังไม่เสร็จ</span><strong>${(all.length-done).toLocaleString()}</strong><small>งานที่ต้องติดตาม</small></div><div><span>รอ / ติดปัญหา</span><strong>${blocked.toLocaleString()}</strong><small>ตรวจสอบสิ่งที่ต้องช่วยเหลือ</small></div><div><span>เสร็จแล้ว</span><strong>${done.toLocaleString()}</strong><small>รวมประวัติงานของทีม</small></div></div><div class="team-filters">
 <label>แผนก<select class="fin" id="team-dept">${departments.map(d=>`<option value="${esc(d.code)}" ${d.code===TEAM_BOARD.department?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>
 <label>ผู้รับผิดชอบ<select class="fin" id="team-person"><option value="">ทุกคน</option>${[...people.values()].filter(p=>p.key!=='unassigned').map(p=>`<option value="${esc(p.key)}" ${p.key===TEAM_BOARD.person?'selected':''}>${esc(p.name)}${p.key.startsWith('name:')?' · รอเชื่อมบัญชี':''}</option>`).join('')}</select></label>
 <label>จัดคอลัมน์<select class="fin" id="team-group"><option value="person" ${TEAM_BOARD.group==='person'?'selected':''}>แยกรายคน</option><option value="status" ${TEAM_BOARD.group==='status'?'selected':''}>แยกสถานะ</option></select></label>
 <label>สถานะงาน<select class="fin" id="team-state">${Object.entries({open:'ยังไม่เสร็จ',done:'เสร็จแล้ว / ประวัติ',all:'ทั้งหมด'}).map(([k,v])=>`<option value="${k}" ${TEAM_BOARD.state===k?'selected':''}>${v}</option>`).join('')}</select></label><form id="team-search"><label>ค้นหางาน<input class="fin" type="search" placeholder="ชื่องาน รายละเอียด หรือชื่อคน…" name="query" value="${esc(TEAM_BOARD.query)}"></label><button class="tbtn">ค้นหา</button></form></div>
 <div class="team-results"><div><h2>${TEAM_BOARD.group==='person'?'งานแยกตามผู้รับผิดชอบ':'งานแยกตามสถานะ'}</h2><span role="status">${rows.length} งาน</span></div><small>กดการ์ดเพื่อดูรายละเอียด · งานร่วมกันนับยอดรวมครั้งเดียว</small></div>${!rows.length?empty:''}<div class="team-work-board">${(rows.length?groups:[]).map(g=>`<section class="team-work-column"><h3>${esc(g.title)} <small>${g.rows.length}</small></h3>${g.rows.slice(0,TEAM_BOARD.limit).map(w=>`<button class="team-work-card" data-team-kind="${esc(w._source)}" data-team-id="${esc(w.sourceId||w.id)}"><span class="ux-card-top"><small>${esc(boardSourceLabel(w))}</small><span class="ux-status ${['done','block','review','doing'].includes(w.status)?w.status:'todo'}">${esc(STATUS[w.status]?.t||w.status)}</span></span><b>${esc(w.title)}</b>${TEAM_BOARD.group==='status'?`<span class="ux-card-owner">${esc(teamWorkPeople(w).map(p=>p.name).join(', '))}</span>`:''}${w.desc&&w.desc!==w.title?`<p>${esc(w.desc)}</p>`:''}<span class="ux-card-foot">${esc(teamWorkMeta(w))}<span>เปิดงาน ↗</span></span></button>`).join('')||'<p class="muted">ไม่มีงานตามตัวกรอง</p>'}${g.rows.length>TEAM_BOARD.limit?`<button class="tbtn" data-team-more>แสดงเพิ่ม (${g.rows.length-TEAM_BOARD.limit})</button>`:''}</section>`).join('')}</div></div>`;
 main.querySelector('[data-team-reset]')?.addEventListener('click',()=>{TEAM_BOARD.person='';TEAM_BOARD.query='';TEAM_BOARD.state='all';TEAM_BOARD.limit=30;RENDER.teamBoard();});
 main.querySelector('[data-team-create]')?.addEventListener('click',()=>openActivityEntry());
 document.getElementById('team-dept').onchange=e=>{TEAM_BOARD.department=e.target.value;TEAM_BOARD.person='';TEAM_BOARD.limit=30;RENDER.teamBoard();};
 document.getElementById('team-person').onchange=e=>{TEAM_BOARD.person=e.target.value;TEAM_BOARD.limit=30;RENDER.teamBoard();};
 document.getElementById('team-state').onchange=e=>{TEAM_BOARD.state=e.target.value;TEAM_BOARD.limit=30;RENDER.teamBoard();};
 document.getElementById('team-group').onchange=e=>{TEAM_BOARD.group=e.target.value;RENDER.teamBoard();};
 document.getElementById('team-search').onsubmit=e=>{e.preventDefault();TEAM_BOARD.query=e.currentTarget.elements.query.value.trim();TEAM_BOARD.limit=30;RENDER.teamBoard();};
 main.querySelectorAll('[data-team-kind]').forEach(b=>b.onclick=()=>openTeamWork(b.dataset.teamKind,b.dataset.teamId));
 main.querySelectorAll('[data-team-more]').forEach(b=>b.onclick=()=>{TEAM_BOARD.limit+=30;RENDER.teamBoard();});
};

const teamReloadActivities=loadActivities;
loadActivities=async function(){await teamReloadActivities();if(VIEW==='teamBoard')RENDER.teamBoard();};
