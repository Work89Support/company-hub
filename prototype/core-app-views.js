/* ============================================================
   VIEWS
============================================================ */
const RENDER={};

/* ===== Graphic Production ===== */
const GP_STATUS={
  intake:{t:'งานใหม่',c:'#64748b'},brief:{t:'รอบรีฟ / การตลาด',c:'#8b5cf6'},doing:{t:'กำลังทำ',c:'#2563eb'},
  review:{t:'ส่งตรวจ',c:'#f59e0b'},revision:{t:'กำลังแก้ไข',c:'#ef4444'},monthly:{t:'งานประจำเดือน',c:'#06b6d4'},done:{t:'เสร็จแล้ว',c:'#10b981'}
};
const GP_PRIO={low:'ต่ำ',mid:'ปกติ',high:'สูง',urgent:'ด่วน'};
const GP_EXCLUDED_BOARD_IDS=new Set(['WpmJKvNo','adzpIT5G']);
function gpExcludedProject(p){return !!p&&(GP_EXCLUDED_BOARD_IDS.has(p.trello_board_id)||String(p.name||'').trim().toLowerCase()==='(center) ทดลอง');}
function canManageGraphic(){return isExecutiveRole()||(AUTH_DB_ROLE==='lead'&&MANAGE_DEPTS.includes('GRAPHIC'));}
function gpProject(id){return GRAPHIC_PROJECTS.find(x=>x.id===id)||{};}
function gpDate(v){if(!v)return '-';try{return new Intl.DateTimeFormat('th-TH',{timeZone:ORG_TIMEZONE,day:'numeric',month:'short',year:'2-digit'}).format(new Date(v));}catch(e){return '-';}}
function gpDateTime(v){if(!v)return '-';try{return new Intl.DateTimeFormat('th-TH',{timeZone:ORG_TIMEZONE,dateStyle:'medium',timeStyle:'short'}).format(new Date(v));}catch(e){return '-';}}
function gpInputDateTime(v){if(!v)return'';const parts=new Intl.DateTimeFormat('en-CA',{timeZone:ORG_TIMEZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(v)),get=t=>parts.find(p=>p.type===t)?.value;return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;}
function gpLate(j){return j.due_at&&!['done','review'].includes(j.status)&&new Date(j.due_at)<new Date();}
function gpJobStartAt(j){return j.started_at||(j.source_payload&&j.source_payload.dateLastActivity)||j.trello_last_activity_at||j.created_at||'';}
function gpJobEndAt(j){return j.completed_at||j.due_at||j.submitted_at||j.updated_at||gpJobStartAt(j);}
function gpFreshness(job){
  const cutoff=Date.now()-30*86400000;
  if(job.status==='done'){
    const completed=Date.parse(job.completed_at||job.updated_at||job.trello_last_activity_at||job.created_at||'');
    return completed>=cutoff?'current':'history';
  }
  const lastActivity=Date.parse(job.trello_last_activity_at||job.updated_at||job.created_at||'');
  if(!(lastActivity<cutoff))return 'current';
  const hasRecentFinal=job.source==='Trello'&&GRAPHIC_FILES.some(file=>
    file.job_id===job.id&&file.file_type==='final'&&!file.source_id&&Date.parse(file.created_at)>=cutoff
  );
  return hasRecentFinal?'current':'stale';
}
function gpJobPeople(j){const names=[j.assignee_name,...gpJobMemberRows(j.id).map(m=>m.full_name||m.username)].flatMap(x=>String(x||'').split(',')).map(x=>x.trim()).filter(Boolean);return [...new Set(names)];}
function gpPersonOptions(){return [...new Set(GRAPHIC_JOBS.flatMap(gpJobPeople))].sort((a,b)=>a.localeCompare(b,'th'));}
function gpMatchesGlobal(j){const people=gpJobPeople(j);if(GF.freshness&&gpFreshness(j)!==GF.freshness)return false;if(GF.person==='__UNASSIGNED__'&&people.length)return false;if(GF.person&&GF.person!=='__UNASSIGNED__'&&!people.includes(GF.person))return false;let start=Date.parse(gpJobStartAt(j)),end=Date.parse(gpJobEndAt(j));if(!Number.isFinite(start)&&Number.isFinite(end))start=end;if(!Number.isFinite(end)&&Number.isFinite(start))end=start;if(Number.isFinite(start)&&Number.isFinite(end)&&start>end)[start,end]=[end,start];if(GF.dateFrom&&Number.isFinite(end)&&end<new Date(GF.dateFrom+'T00:00:00').getTime())return false;if(GF.dateTo&&Number.isFinite(start)&&start>new Date(GF.dateTo+'T23:59:59.999').getTime())return false;return true;}
function gpGlobalVisible(){return GRAPHIC_JOBS.filter(gpMatchesGlobal);}
function gpVisible(){const q=GF.q.toLowerCase();return gpGlobalVisible().filter(j=>(!GF.project||j.project_id===GF.project)&&(!GF.status||j.status===GF.status)&&(!q||[j.title,j.brief,j.requester_name,j.assignee_name,gpProject(j.project_id).name].join(' ').toLowerCase().includes(q)));}
function gpDataRange(){const values=GRAPHIC_JOBS.flatMap(j=>[Date.parse(gpJobStartAt(j)),Date.parse(gpJobEndAt(j))]).filter(Number.isFinite);return values.length?{from:new Date(Math.min(...values)),to:new Date(Math.max(...values))}:null;}
function gpSetDate(k,v){GF[k]=v;if(GF.dateFrom&&GF.dateTo&&GF.dateFrom>GF.dateTo){if(k==='dateFrom')GF.dateTo=v;else GF.dateFrom=v;}GP_VISIBLE_LIMITS={};RENDER.graphic();}
function gpClearFilters(){GF.project='';GF.status='';GF.q='';GF.person='';GF.dateFrom='';GF.dateTo='';GF.freshness='current';GF.sort='manual';GP_VISIBLE_LIMITS={};RENDER.graphic();}
function gpJobChecks(id){return GRAPHIC_CHECKS.filter(x=>x.job_id===id);}
function gpJobFiles(id){return GRAPHIC_FILES.filter(x=>x.job_id===id);}
function gpMember(id){return GRAPHIC_MEMBERS.find(x=>x.trello_member_id===id)||{};}
function gpJobMemberRows(id){return GRAPHIC_JOB_MEMBERS.filter(x=>x.job_id===id).map(x=>({...x,...gpMember(x.trello_member_id)}));}
function gpAvatar(m){return m.avatar_url?`<img class="gp-avatar" src="${esc(m.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<span class="gp-avatar fallback">${esc((m.full_name||m.username||'?').slice(0,2).toUpperCase())}</span>`;}
function gpCanReorder(j){return !!j&&(canManageGraphic()||j.created_by===ACCESS_PROFILE?.id||j.assignee_id===ACCESS_PROFILE?.id);}
function gpPosition(j){if(j?.trello_position==null||j.trello_position==='')return null;const value=Number(j.trello_position);return Number.isFinite(value)?value:null;}
function gpManualRows(rows){return rows.slice().sort((a,b)=>{const ap=gpPosition(a),bp=gpPosition(b);if(ap!==null&&bp!==null&&ap!==bp)return ap-bp;if(ap!==null)return-1;if(bp!==null)return 1;return Date.parse(b.updated_at||b.created_at||0)-Date.parse(a.updated_at||a.created_at||0);});}
function gpSortRows(rows){const mode=GF.sort||'manual';if(mode==='manual')return gpManualRows(rows);const field=mode.startsWith('created')?'created_at':'updated_at',direction=mode.endsWith('asc')?1:-1;return rows.slice().sort((a,b)=>direction*(Date.parse(a[field]||0)-Date.parse(b[field]||0))||String(a.id).localeCompare(String(b.id)));}
async function gpMoveCardOrder(id,direction){const job=GRAPHIC_JOBS.find(x=>x.id===id);if(!gpCanReorder(job)){toast('คุณไม่มีสิทธิ์จัดลำดับการ์ดนี้','info');return;}if((GF.sort||'manual')!=='manual'){toast('เลือก “กำหนดเอง” ก่อนย้ายลำดับ','info');return;}const rows=gpManualRows(gpVisible().filter(x=>x.status===job.status)),index=rows.findIndex(x=>x.id===id),target=index+Number(direction);if(index<0||target<0||target>=rows.length)return;const positions=rows.map(gpPosition),max=Math.max(0,...positions.filter(x=>x!==null)),virtual=positions.map((value,i)=>value===null?max+(i+1)*1024:value);let next;if(direction<0){const targetPos=virtual[target],before=target>0?virtual[target-1]:null;next=before===null?targetPos-1024:(before+targetPos)/2;}else{const targetPos=virtual[target],after=target<rows.length-1?virtual[target+1]:null;next=after===null?targetPos+1024:(targetPos+after)/2;}try{const result=await SB.from('graphic_jobs').update({trello_position:next}).eq('id',id).select('id,trello_position,updated_at').single();if(result.error)throw result.error;Object.assign(job,result.data);renderGraphicBoard();toast(direction<0?'เลื่อนการ์ดขึ้นแล้ว':'เลื่อนการ์ดลงแล้ว');}catch(e){toast('จัดลำดับการ์ดไม่สำเร็จ · '+(e.message||e),'info');}}
function gpJobCard(j){const cs=gpJobChecks(j.id),done=cs.filter(x=>x.done).length,p=gpProject(j.project_id),members=gpJobMemberRows(j.id),submitted=j.status==='review',late=gpLate(j),order=(GF.sort||'manual')==='manual'&&gpCanReorder(j)?`<span class="gp-card-order" aria-label="จัดลำดับการ์ด"><button type="button" title="เลื่อนขึ้น" aria-label="เลื่อน ${esc(j.title)} ขึ้น" onclick="event.stopPropagation();gpMoveCardOrder('${j.id}',-1)">↑</button><button type="button" title="เลื่อนลง" aria-label="เลื่อน ${esc(j.title)} ลง" onclick="event.stopPropagation();gpMoveCardOrder('${j.id}',1)">↓</button></span>`:'',remove=canManageGraphic()?`<button type="button" class="gp-card-delete" title="ลบการ์ด" aria-label="ลบการ์ด ${esc(j.title)}" onclick="event.stopPropagation();confirmDeleteGraphicJob('${j.id}')">×</button>`:'',actions=order||remove?`<span class="gp-card-actions">${order}${remove}</span>`:'';return `<div class="gp-job" draggable="${gpCanReorder(j)}" ondragstart="gpDragStart(event,'${j.id}')" ondragend="gpDragEnd(event)" onclick="openGraphicJob('${j.id}')">${j.cover_url?`<img class="gp-cover" src="${esc(j.cover_url)}" data-preview-link="${esc(j.trello_url||j.cover_url)}" alt="ภาพตัวอย่าง ${esc(j.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="graphicPreviewFallback(this)">`:j.cover_color?`<div class="gp-cover" style="background:${esc(j.cover_color)};height:42px"></div>`:''}<div class="gp-card-head"><div class="gp-meta"><span class="tag">G-${j.job_no}</span>${j.priority!=='mid'?`<span class="tag" style="color:${j.priority==='urgent'?'var(--red)':'var(--amber)'}">${GP_PRIO[j.priority]}</span>`:''}</div>${actions}</div><h4>${esc(j.title)}</h4><div class="gp-meta gp-card-people"><span>${esc(p.name||'ไม่ระบุโปรเจกต์')}</span>${j.assignee_name?`<span>· ${esc(j.assignee_name)}</span>`:''}</div>${members.length?`<div class="gp-member-list" style="margin-top:7px">${members.slice(0,4).map(gpAvatar).join('')}</div>`:''}<div class="gp-card-due ${submitted?'is-submitted':late?'is-late':''}"><small>${submitted?'ส่งงานแล้ว':late?'เกินกำหนด':'กำหนดส่ง'}</small><strong>${submitted?'รอตรวจ':`${late?'⚠ ':''}${gpDate(j.due_at)}`}</strong>${submitted&&j.due_at?`<span>กำหนดเดิม ${gpDate(j.due_at)}</span>`:j.revision_count?`<span>แก้ ${j.revision_count} รอบ</span>`:''}</div><div class="gp-card-dates"><span><small>สร้างการ์ด</small>${gpDate(j.created_at)}</span><span><small>แก้ไขล่าสุด</small>${gpDate(j.updated_at)}</span></div>${cs.length?`<div class="gp-progress"><i style="width:${Math.round(done/cs.length*100)}%"></i></div><div class="gp-meta gp-check-summary">Checklist ${done}/${cs.length}</div>`:''}</div>`;}
function gpTab(tab){GF.tab=tab;GP_VISIBLE_LIMITS={};RENDER.graphic();}
function gpSet(k,v){GF[k]=v;GP_VISIBLE_LIMITS={};RENDER.graphic();}
function gpShowMore(status){GP_VISIBLE_LIMITS[status]=(GP_VISIBLE_LIMITS[status]||GP_COLUMN_PAGE_SIZE)+GP_COLUMN_PAGE_SIZE;renderGraphicBoard();}
let GP_DRAG_ID='';
function gpDragStart(e,id){GP_DRAG_ID=id;e.currentTarget.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id);}
function gpDragEnd(e){e.currentTarget.classList.remove('dragging');document.querySelectorAll('.gp-col.drag-over').forEach(x=>x.classList.remove('drag-over'));}
function gpDragOver(e){e.preventDefault();e.currentTarget.classList.add('drag-over');e.dataTransfer.dropEffect='move';}
function gpDragLeave(e){if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.classList.remove('drag-over');}
async function gpDrop(e,status){e.preventDefault();e.currentTarget.classList.remove('drag-over');const id=e.dataTransfer.getData('text/plain')||GP_DRAG_ID,j=GRAPHIC_JOBS.find(x=>x.id===id);GP_DRAG_ID='';if(!j||j.status===status)return;await moveGraphicJob(id,status,true);}
function gpFilterBar(){const range=gpDataRange(),people=gpPersonOptions(),scope=gpGlobalVisible(),counts={current:0,stale:0,history:0};GRAPHIC_JOBS.forEach(job=>counts[gpFreshness(job)]++);return `<div class="gp-global-filter"><div class="field"><label>ชุดงาน</label><select class="fin" onchange="gpSet('freshness',this.value)"><option value="current" ${GF.freshness==='current'?'selected':''}>งานปัจจุบัน (${nf(counts.current)})</option><option value="stale" ${GF.freshness==='stale'?'selected':''}>ค้างเกิน 30 วัน (${nf(counts.stale)})</option><option value="history" ${GF.freshness==='history'?'selected':''}>ประวัติเสร็จแล้ว (${nf(counts.history)})</option><option value="" ${!GF.freshness?'selected':''}>ทั้งหมด (${nf(GRAPHIC_JOBS.length)})</option></select></div><div class="field"><label>วันที่เริ่มต้น</label><input class="fin" type="date" value="${esc(GF.dateFrom)}" onchange="gpSetDate('dateFrom',this.value)"></div><div class="field"><label>วันที่สิ้นสุด</label><input class="fin" type="date" value="${esc(GF.dateTo)}" onchange="gpSetDate('dateTo',this.value)"></div><div class="field person"><label>ผู้รับผิดชอบ</label><select class="fin" onchange="gpSet('person',this.value)"><option value="">ทุกคน</option><option value="__UNASSIGNED__" ${GF.person==='__UNASSIGNED__'?'selected':''}>ยังไม่มอบหมาย</option>${people.map(name=>`<option value="${esc(name)}" ${GF.person===name?'selected':''}>${esc(name)}</option>`).join('')}</select></div><button class="tbtn sm" onclick="gpClearFilters()">ล้างตัวกรอง</button><div class="gp-filter-summary">${range?`ข้อมูลทั้งหมด ${gpDate(range.from)} – ${gpDate(range.to)} · `:''}แสดง ${nf(scope.length)} จาก ${nf(GRAPHIC_JOBS.length)} งาน</div></div>`;}

RENDER.graphic=function(){
  if(!GRAPHIC_READY){main.innerHTML=`${crumb('หน้าแรก','Graphic Production')}<div class="page-h"><div><h1>Graphic Production</h1><p>กำลังโหลดงานจากฐานข้อมูล…</p></div></div>`;loadGraphic();return;}
  const all=gpGlobalVisible(),active=all.filter(x=>!['done'].includes(x.status)),review=all.filter(x=>x.status==='review'),late=all.filter(gpLate),monthDone=all.filter(x=>x.status==='done'&&x.completed_at&&new Date(x.completed_at).getMonth()===new Date().getMonth()),revs=all.reduce((s,x)=>s+x.revision_count,0);
  const tabs=[['dashboard','ภาพรวม'],['board','บอร์ดงาน'],['monthly','งานรายเดือน'],['projects','ทีม / ผู้รับผิดชอบ']];
  main.innerHTML=`${crumb('หน้าแรก','Graphic Production')}<div class="page-h"><div><h1>Graphic Production</h1><p>รับบรีฟ · ผลิต · ตรวจงาน · แก้ไข · ส่งมอบใน Company Hub ที่เดียว</p>${sourceBadge('live','COMPANY HUB LIVE',`${nf(all.length)} จาก ${nf(GRAPHIC_JOBS.length)} งาน · อัปเดตจากฐานข้อมูลกลางทันที`)}</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="tbtn primary" onclick="openGraphicBrief()">+ เพิ่มการ์ด / รับบรีฟ</button></div></div><div class="gp-tabs">${tabs.map(x=>`<button class="${GF.tab===x[0]?'active':''}" onclick="gpTab('${x[0]}')">${x[1]}</button>`).join('')}</div>${gpFilterBar()}<div class="gp-kpis"><div class="gp-kpi"><span>งานที่กำลังเดิน</span><b>${active.length}</b></div><div class="gp-kpi"><span>รอตรวจ</span><b>${review.length}</b></div><div class="gp-kpi"><span>เกินกำหนด</span><b style="color:${late.length?'var(--red)':'inherit'}">${late.length}</b></div><div class="gp-kpi"><span>เสร็จเดือนนี้</span><b>${monthDone.length}</b></div><div class="gp-kpi"><span>รอบแก้สะสม</span><b>${revs}</b></div></div><div id="gpBody"></div>`;
  if(GF.tab==='dashboard')renderGraphicDashboard();else if(GF.tab==='monthly')renderGraphicMonthly();else if(GF.tab==='projects')renderGraphicProjects();else renderGraphicBoard();
};
function gpToolbar(){return `<div class="gp-toolbar"><div class="field grow"><label>ค้นหา</label><input class="fin" value="${esc(GF.q)}" placeholder="ชื่องาน / บรีฟ / ผู้รับผิดชอบ" oninput="GF.q=this.value;clearTimeout(window._gpt);window._gpt=setTimeout(()=>renderGraphicBoard(),200)"></div><div class="field"><label>โปรเจกต์</label><select class="fin" onchange="gpSet('project',this.value)"><option value="">ทุกโปรเจกต์</option>${GRAPHIC_PROJECTS.filter(x=>x.active).map(p=>`<option value="${p.id}" ${GF.project===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div><div class="field"><label>สถานะ</label><select class="fin" onchange="gpSet('status',this.value)"><option value="">ทุกสถานะ</option>${Object.entries(GP_STATUS).map(([k,v])=>`<option value="${k}" ${GF.status===k?'selected':''}>${v.t}</option>`).join('')}</select></div><div class="field"><label>เรียงลำดับ</label><select class="fin" aria-label="เรียงลำดับการ์ด" onchange="gpSet('sort',this.value)"><option value="manual" ${(GF.sort||'manual')==='manual'?'selected':''}>กำหนดเอง (เลื่อน ↑ ↓)</option><option value="created_desc" ${GF.sort==='created_desc'?'selected':''}>วันที่สร้าง · ล่าสุดก่อน</option><option value="created_asc" ${GF.sort==='created_asc'?'selected':''}>วันที่สร้าง · เก่าสุดก่อน</option><option value="updated_desc" ${GF.sort==='updated_desc'?'selected':''}>วันที่แก้ไข · ล่าสุดก่อน</option><option value="updated_asc" ${GF.sort==='updated_asc'?'selected':''}>วันที่แก้ไข · เก่าสุดก่อน</option></select></div></div>`;}
function renderGraphicBoard(){const box=document.getElementById('gpBody');if(!box)return;const list=gpVisible();box.innerHTML=gpToolbar()+`<div class="gp-board">${Object.entries(GP_STATUS).map(([s,m])=>{const rows=gpSortRows(list.filter(x=>x.status===s)),limit=GP_VISIBLE_LIMITS[s]||GP_COLUMN_PAGE_SIZE,shown=rows.slice(0,limit);return `<section class="gp-col" ondragover="gpDragOver(event)" ondragleave="gpDragLeave(event)" ondrop="gpDrop(event,'${s}')"><div class="gp-col-h"><span><i style="background:${m.c}"></i>${m.t}</span><span class="gp-count">${rows.length}</span></div>${shown.map(gpJobCard).join('')||'<div class="gp-empty">ไม่มีงาน</div>'}${rows.length>shown.length?`<button class="gp-more" onclick="gpShowMore('${s}')">แสดงเพิ่ม ${Math.min(GP_COLUMN_PAGE_SIZE,rows.length-shown.length)} · เหลือ ${rows.length-shown.length}</button>`:''}</section>`;}).join('')}</div><div class="source-note" style="margin-top:8px">ลากการ์ดข้ามสถานะได้ · ${(GF.sort||'manual')==='manual'?'ใช้ปุ่ม ↑ ↓ เพื่อกำหนดลำดับในคอลัมน์':'กำลังเรียงตามวันที่ ปุ่มย้ายลำดับจึงถูกซ่อน'} · Kanban แสดงครั้งละ ${GP_COLUMN_PAGE_SIZE} งานต่อสถานะ</div>`;}
function renderGraphicDashboard(){const box=document.getElementById('gpBody');if(!box)return;const scoped=gpGlobalVisible(),active=scoped.filter(x=>x.status!=='done'),byProject=GRAPHIC_PROJECTS.map(p=>({p,n:active.filter(x=>x.project_id===p.id).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n),personNames=[...new Set(active.flatMap(j=>gpJobPeople(j).length?gpJobPeople(j):['ยังไม่มอบหมาย']))],byPerson=personNames.map(n=>({n,v:active.filter(j=>n==='ยังไม่มอบหมาย'?!gpJobPeople(j).length:gpJobPeople(j).includes(n)).length})).sort((a,b)=>b.v-a.v);box.innerHTML=`<div class="two"><div class="card pad"><h3>งานค้างตามโปรเจกต์</h3>${byProject.length?hbars(byProject.slice(0,10).map(x=>({label:x.p.name,v:x.n}))):'<div class="gp-empty">ไม่มีงานค้าง</div>'}</div><div class="card pad"><h3>Workload ทีมกราฟิก</h3>${byPerson.length?hbars(byPerson.slice(0,10).map(x=>({label:x.n,v:x.v}))):'<div class="gp-empty">ยังไม่มีการมอบหมาย</div>'}</div></div><div class="card pad" style="margin-top:12px"><h3>งานที่ต้องจัดการทันที</h3><div class="gp-projects" style="margin-top:10px">${scoped.filter(x=>gpLate(x)||x.status==='review'||x.status==='revision').sort((a,b)=>gpLate(b)-gpLate(a)).slice(0,12).map(gpJobCard).join('')||'<div class="gp-empty">ไม่มีงานเร่งด่วน</div>'}</div></div>`;}
function renderGraphicMonthly(){const box=document.getElementById('gpBody');if(!box)return;const rows=gpGlobalVisible().filter(x=>x.status==='monthly'||x.work_type==='monthly');box.innerHTML=`<div class="ai-note"><b>งานรายเดือน:</b> แตกเป้าหมายด้วย Checklist และใช้วันกำหนดจริง เพื่อให้ Dashboard เตือนได้</div><div class="gp-projects" style="margin-top:12px">${rows.map(gpJobCard).join('')||'<div class="gp-empty">ยังไม่มีงานรายเดือน</div>'}</div>`;}
function gpAccountStatus(m){return m.linked_profile_id?'<span class="tag" style="color:var(--green)">เชื่อมบัญชีแล้ว</span>':m.email?'<span class="tag" style="color:var(--amber)">พร้อมเชิญ</span>':'<span class="tag">รออีเมล</span>';}
function gpMemberAccounts(){if(!canManageGraphic())return'';const members=GRAPHIC_MEMBERS.filter(m=>m.account_status!=='disabled'&&!inactiveWorkPerson(m.linked_profile_id,m.full_name||m.username,'GRAPHIC'));return `<div class="card pad" style="margin-top:14px"><div class="card-h" style="padding:0 0 10px"><div><h3>สมาชิกทีมกราฟิก → บัญชี Company Hub</h3><div class="muted" style="font-size:11px">กรอกอีเมลจริง แล้วเชื่อมบัญชีเดิมหรือส่งคำเชิญสร้างบัญชีใหม่</div></div><span class="tag">${members.length} คน</span></div><div class="gp-account-grid">${members.map(m=>`<div class="gp-account"><div style="display:flex;align-items:center;gap:8px">${gpAvatar(m)}<div><b>${esc(m.full_name||m.username)}</b><div class="muted" style="font-size:10px">@${esc(m.username||'-')} · ${gpAccountStatus(m)}</div></div></div><input class="fin" id="gmEmail_${m.trello_member_id}" type="email" value="${esc(m.email||'')}" placeholder="name@company.com"><select class="fin" id="gmProfile_${m.trello_member_id}"><option value="">ยังไม่เชื่อมบัญชีเดิม</option>${GRAPHIC_PEOPLE.map(p=>`<option value="${p.id}" ${m.linked_profile_id===p.id?'selected':''}>${esc(p.display_name||p.email)} · ${esc(p.email)}</option>`).join('')}</select><div style="display:flex;gap:5px;flex-wrap:wrap"><button class="tbtn sm" onclick="saveGraphicMemberLink('${m.trello_member_id}')">บันทึกการเชื่อม</button>${!m.linked_profile_id&&canAdminAccess()?`<button class="tbtn sm primary" onclick="inviteGraphicMember('${m.trello_member_id}')">สร้าง/เชิญบัญชี</button>`:''}</div></div>`).join('')||'<div class="gp-empty">ยังไม่มีรายชื่อสมาชิกทีม</div>'}</div></div>`;}
function gpOpenProject(id){GF.project=id;GF.status='';GF.q='';GF.tab='board';GP_VISIBLE_LIMITS={};RENDER.graphic();}
function renderGraphicProjects(){const box=document.getElementById('gpBody');if(!box)return;const scoped=gpGlobalVisible();box.innerHTML=`<div class="gp-import"><b>เลือกทีม / ผู้รับผิดชอบเพื่อดูงานทั้งหมด</b><div class="muted" style="font-size:11.5px;margin-top:4px">กดการ์ดเพื่อเปิด Kanban ที่กรองเฉพาะงานของทีมหรือบุคคลนั้น</div></div><div class="gp-projects">${GRAPHIC_PROJECTS.map(p=>{const rows=scoped.filter(x=>x.project_id===p.id);return `<div class="gp-project clickable" role="button" tabindex="0" aria-label="ดูงาน ${esc(p.name)} จำนวน ${rows.length} งาน" onclick="gpOpenProject('${p.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();gpOpenProject('${p.id}')}"><div class="gp-meta"><span class="tag">${esc(p.workstream.toUpperCase())}</span><span>${rows.length} งาน</span></div><h3>${esc(p.name)}</h3><div class="muted" style="font-size:11px">ค้าง ${rows.filter(x=>x.status!=='done').length} · เสร็จ ${rows.filter(x=>x.status==='done').length}</div><div class="gp-meta" style="margin-top:10px;color:var(--blue-700)">ดูรายการงานทั้งหมด →</div></div>`;}).join('')}</div>${gpMemberAccounts()}`;}
async function saveGraphicMemberLink(id){const email=normSp(val('gmEmail_'+id)),profile=val('gmProfile_'+id)||null;try{const r=await SB.rpc('set_graphic_trello_member_link',{p_trello_member_id:id,p_email:email||null,p_profile_id:profile});if(r.error)throw r.error;toast('บันทึกการเชื่อมสมาชิกแล้ว');GRAPHIC_READY=false;await loadGraphic();GF.tab='projects';RENDER.graphic();}catch(e){toast('บันทึกไม่สำเร็จ · '+(e.message||''),'info');}}
async function inviteGraphicMember(id){const m=gpMember(id),email=normSp(val('gmEmail_'+id));if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('กรุณากรอกอีเมลจริงของสมาชิกก่อน','info');return;}if(!confirm(`ส่งคำเชิญสร้างบัญชี Company Hub ไปที่ ${email} ใช่หรือไม่?`))return;try{const r=await SB.functions.invoke('invite-company-user',{body:{email,display_name:m.full_name||m.username,position_title:'Graphic Designer',role:'staff',department_code:'GRAPHIC',visible_departments:['GRAPHIC'],managed_departments:[],trello_member_id:id}});if(r.error)throw r.error;if(r.data&&r.data.error)throw new Error(r.data.error);toast('ส่งคำเชิญและสร้างบัญชีแล้ว');GRAPHIC_READY=false;await loadGraphic();GF.tab='projects';RENDER.graphic();}catch(e){toast('สร้างบัญชีไม่สำเร็จ · '+(e.message||'ตรวจ Edge Function'),'info');}}

async function sbAllRows(table,order,ascending=true){const all=[];for(let from=0;;from+=1000){const r=await SB.from(table).select('*').order(order,{ascending}).range(from,from+999);if(r.error)throw r.error;const rows=r.data||[];all.push(...rows);if(rows.length<1000)break;}return{data:all,error:null};}
async function loadGraphic(){if(!SB||!canViewDept('GRAPHIC'))return;try{const [jr,pr,fr,cr,ur,mr,jmr]=await Promise.all([sbAllRows('graphic_jobs','updated_at',false),SB.from('graphic_projects').select('*').order('name'),sbAllRows('graphic_job_files','created_at'),sbAllRows('graphic_job_checklist_items','position'),SB.rpc('activity_entry_people').then(r=>({...r,data:(r.data||[]).filter(p=>p.department_code==='GRAPHIC')})),SB.from('graphic_trello_members').select('*').order('full_name'),sbAllRows('graphic_job_members','created_at')]);const err=[jr,pr,fr,cr,ur,mr,jmr].find(x=>x.error);if(err)throw err.error;const excludedProjects=new Set((pr.data||[]).filter(gpExcludedProject).map(p=>p.id));GRAPHIC_PROJECTS=(pr.data||[]).filter(p=>!excludedProjects.has(p.id));GRAPHIC_JOBS=(jr.data||[]).filter(j=>!excludedProjects.has(j.project_id));const visibleJobs=new Set(GRAPHIC_JOBS.map(j=>j.id));GRAPHIC_FILES=(fr.data||[]).filter(x=>visibleJobs.has(x.job_id));GRAPHIC_CHECKS=(cr.data||[]).filter(x=>visibleJobs.has(x.job_id));GRAPHIC_PEOPLE=ur.data||[];GRAPHIC_MEMBERS=mr.data||[];GRAPHIC_JOB_MEMBERS=(jmr.data||[]).filter(x=>visibleJobs.has(x.job_id));GRAPHIC_READY=true;if(VIEW==='graphic')RENDER.graphic();else if(VIEW==='dash')RENDER.dash();else if(VIEW==='board')RENDER.board(BOARD_DEPT);else if(VIEW==='timeline')RENDER.timeline();}catch(e){GRAPHIC_READY=false;if(VIEW==='graphic')main.innerHTML=`${crumb('หน้าแรก','Graphic Production')}<div class="ai-note"><b>ยังเปิดโมดูลไม่ได้</b><br>กรุณารัน Migration 011 · ${esc(e.message||'')}</div>`;throw e;}}
function openGraphicBrief(){showModal(`<div class="modal-h"><div><h3>รับบรีฟงานกราฟิก</h3><div class="muted" style="font-size:11.5px">กรอกข้อมูลให้ครบ เพื่อลดรอบถามกลับ</div></div><button class="x" onclick="closeModal()">×</button></div><div class="pad"><div class="field"><label>ชื่องาน *</label><input class="fin" id="gbTitle" maxlength="300" placeholder="เช่น Banner โปรโมชันเดือนกันยายน"></div><div class="field"><label>รายละเอียดบรีฟ *</label><textarea class="fin" id="gbBrief" rows="4" placeholder="วัตถุประสงค์, ข้อความ, mood & tone, สิ่งห้าม"></textarea></div><div class="two"><div class="field"><label>โปรเจกต์</label><select class="fin" id="gbProject"><option value="">ไม่ระบุ</option>${GRAPHIC_PROJECTS.filter(x=>x.active).map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div><div class="field"><label>ประเภท</label><select class="fin" id="gbType"><option value="general">งานทั่วไป</option><option value="social">Social</option><option value="ui">UI</option><option value="monthly">รายเดือน</option><option value="urgent">งานด่วน</option></select></div></div><div class="two"><div class="field"><label>ผู้ของาน</label><input class="fin" id="gbRequester" maxlength="120" value="${esc(ACCESS_PROFILE&&ACCESS_PROFILE.display_name||'')}"></div><div class="field"><label>ผู้รับผิดชอบ</label><select class="fin" id="gbAssignee"><option value="">ยังไม่มอบหมาย</option>${GRAPHIC_PEOPLE.map(p=>`<option value="${p.id}" data-name="${esc(p.display_name||p.email)}">${esc(p.display_name||p.email)}</option>`).join('')}</select></div></div><div class="two"><div class="field"><label>กำหนดส่ง *</label><input type="datetime-local" class="fin" id="gbDue"></div><div class="field"><label>ความสำคัญ</label><select class="fin" id="gbPrio">${Object.entries(GP_PRIO).map(([k,v])=>`<option value="${k}" ${k==='mid'?'selected':''}>${v}</option>`).join('')}</select></div></div><div class="two"><div class="field"><label>ขนาด / สเปก</label><input class="fin" id="gbDim" maxlength="200" placeholder="1080×1080 px"></div><div class="field"><label>ช่องทาง</label><input class="fin" id="gbChannel" maxlength="120" placeholder="Facebook / LINE / Web"></div></div><div class="field"><label>Checklist (1 บรรทัดต่อ 1 รายการ)</label><textarea class="fin" id="gbChecks" rows="3" placeholder="Draft 1\nแก้ไขตาม Feedback\nFinal export"></textarea></div><button class="tbtn primary" id="gbSave" onclick="createGraphicJob()">สร้างงาน</button></div>`);}
async function createGraphicJob(){const title=normSp(val('gbTitle')),brief=normSp(val('gbBrief')),due=val('gbDue');if(!title||!brief||!due){toast('กรุณากรอกชื่อ บรีฟ และกำหนดส่ง','info');return;}const ae=document.getElementById('gbAssignee'),aid=ae.value,an=aid?(ae.options[ae.selectedIndex].dataset.name||ae.options[ae.selectedIndex].text):'';const btn=document.getElementById('gbSave');btn.disabled=true;try{const row={title,brief,project_id:val('gbProject')||null,work_type:val('gbType'),requester_name:normSp(val('gbRequester')),assignee_id:aid||null,assignee_name:an,due_at:new Date(due).toISOString(),priority:val('gbPrio'),dimensions:normSp(val('gbDim')),channel:normSp(val('gbChannel')),status:val('gbType')==='monthly'?'monthly':'intake',source:'Company Hub'};const r=await SB.from('graphic_jobs').insert(row).select().single();if(r.error)throw r.error;const checks=(val('gbChecks')||'').split('\n').map(normSp).filter(Boolean);if(checks.length){const cr=await SB.from('graphic_job_checklist_items').insert(checks.map((title,i)=>({job_id:r.data.id,title,position:i}))).select();if(cr.error)throw cr.error;GRAPHIC_CHECKS.push(...cr.data);}GRAPHIC_JOBS.unshift(r.data);closeModal();RENDER.graphic();toast('สร้างงาน G-'+r.data.job_no+' แล้ว');}catch(e){btn.disabled=false;toast('สร้างงานไม่สำเร็จ · '+(e.message||''),'info');}}
function gpExtractLinks(body){return [...new Set((body||'').match(/https?:\/\/[^\s\])>\"]+/g)||[])];}
function gpSafeHttpUrl(value){try{const url=new URL(String(value));return url.protocol==='http:'||url.protocol==='https:'?url.href:'';}catch(e){return'';}}
function gpLinkPlainText(value){const text=String(value||''),re=/https?:\/\/[^\s<>\"']+/gi;let html='',last=0,match;while((match=re.exec(text))){html+=esc(text.slice(last,match.index));let href=match[0],tail='';while(/[\]\),.!?;:]$/.test(href)){tail=href.slice(-1)+tail;href=href.slice(0,-1);}const safe=gpSafeHttpUrl(href);html+=safe?`<a class="gp-rich-link" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(href)}</a>${esc(tail)}`:esc(match[0]);last=match.index+match[0].length;}return html+esc(text.slice(last));}
function gpRichText(value){const tokens=[];const marked=String(value==null?'':value).replace(/\[([^\]\r\n]+)\]\((https?:\/\/[^\s)]+)(?:\s+(?:\"[^\"]*\"|'[^']*'))?\)/gi,(all,label,url)=>{const safe=gpSafeHttpUrl(url);if(!safe)return all;const index=tokens.push(`<a class="gp-rich-link" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`)-1;return `\uE000${index}\uE001`;});return marked.split(/(\uE000\d+\uE001)/).map(part=>{const match=part.match(/^\uE000(\d+)\uE001$/);return match?tokens[Number(match[1])]:gpLinkPlainText(part);}).join('');}
function gpEnhanceModalLinks(root){if(!root)return;root.querySelectorAll('.v,.gp-comment-body').forEach(node=>{const text=node.textContent||'';if(!node.querySelector('a')&&/https?:\/\//i.test(text))node.innerHTML=gpRichText(text);});}
function gpEventTitle(e){return ({trello_status_changed:'ย้ายสถานะงาน',trello_comment:'แสดงความคิดเห็น',status_changed:'เปลี่ยนสถานะ',trello_add_attachment_to_card:'เพิ่มไฟล์แนบ',trello_create_card:'สร้างงาน',trello_update_check_item_state_on_card:'อัปเดต Checklist'})[e.event_type]||e.event_type.replace(/^trello_/,'').replaceAll('_',' ');}
async function openGraphicJob(id){const j=GRAPHIC_JOBS.find(x=>x.id===id);if(!j)return;const cs=gpJobChecks(id),fs=gpJobFiles(id),p=gpProject(j.project_id),members=gpJobMemberRows(id);showModal(`<div class="modal-h"><div><h3>${esc(j.title)}</h3><div class="muted">กำลังโหลดรายละเอียดและกิจกรรม…</div></div><button class="x" onclick="closeModal()">×</button></div>`);try{const [cm,ev]=await Promise.all([SB.from('graphic_job_comments').select('*').eq('job_id',id).order('created_at',{ascending:false}).limit(200),SB.from('graphic_job_events').select('*').eq('job_id',id).order('created_at',{ascending:false}).limit(300)]);if(cm.error)throw cm.error;if(ev.error)throw ev.error;const comments=cm.data||[],events=ev.data||[];showModal(`<div class="modal-h"><div><div class="gp-meta"><span class="tag">G-${j.job_no}</span><span class="tag" style="color:${GP_STATUS[j.status].c}">${GP_STATUS[j.status].t}</span>${j.source==='Trello'?'<span class="tag">Trello</span>':''}</div><h3 style="margin-top:7px">${esc(j.title)}</h3><div class="muted" style="font-size:11.5px">${esc(p.name||'ไม่ระบุโปรเจกต์')} · กำหนด ${gpDate(j.due_at)}</div></div><button class="x" onclick="closeModal()">×</button></div><div class="pad">${j.cover_url?`<img class="gp-cover-lg" src="${esc(j.cover_url)}" data-preview-link="${esc(j.trello_url||j.cover_url)}" alt="ภาพตัวอย่าง ${esc(j.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="graphicPreviewFallback(this)">`:''}${members.length?`<div class="field"><label>สมาชิกที่รับผิดชอบ</label><div class="gp-member-list">${members.map(m=>`<span class="gp-member">${gpAvatar(m)} ${esc(m.full_name||m.username)}</span>`).join('')}</div></div>`:''}<div class="field"><label>บรีฟ</label><div class="v" style="white-space:pre-wrap">${esc(j.brief||'-')}</div></div><div class="two"><div class="field"><label>ผู้ของาน</label><div class="v">${esc(j.requester_name||'-')}</div></div><div class="field"><label>ผู้รับผิดชอบ</label><div class="v">${esc(j.assignee_name||'ยังไม่มอบหมาย')}</div></div></div><div class="field"><label>เปลี่ยนสถานะ / บันทึก Feedback</label><input class="fin" id="gjNote" maxlength="2000" placeholder="เหตุผลที่ตีกลับ หรือหมายเหตุการส่งมอบ"><div class="gp-status-actions" style="margin-top:7px">${Object.entries(GP_STATUS).map(([s,m])=>`<button class="tbtn sm" style="${s===j.status?'border-color:'+m.c+';color:'+m.c:''}" onclick="moveGraphicJob('${id}','${s}')">${m.t}</button>`).join('')}</div></div><div class="field"><label>Checklist</label><div>${cs.map(x=>`<label class="checkbox" style="padding:5px 0"><input type="checkbox" ${x.done?'checked':''} onchange="toggleGraphicCheck('${x.id}',this.checked)"> ${esc(x.title)}</label>`).join('')||'<div class="muted">ไม่มี Checklist</div>'}</div><div style="display:flex;gap:6px;margin-top:7px"><input class="fin" id="gjCheck" placeholder="เพิ่มรายการ"><button class="tbtn sm" onclick="addGraphicCheck('${id}')">+เพิ่ม</button></div></div><div class="field"><label>ไฟล์งาน / ลิงก์ (${fs.length})</label>${fs.map(f=>`<div class="gp-file-row">${f.preview_url?`<img class="gp-file-preview" src="${esc(f.preview_url)}" data-preview-link="${esc(f.url||f.preview_url)}" alt="ภาพตัวอย่าง ${esc(f.name||'ไฟล์งาน')}" loading="lazy" referrerpolicy="no-referrer" onerror="graphicPreviewFallback(this)">`:''}<div style="min-width:0;flex:1"><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name||f.url)}</a><div class="gp-meta">${esc(f.mime_type||f.file_type)}${f.size_bytes?` · ${nf(Math.round(f.size_bytes/1024))} KB`:''}</div></div><span class="tag">${esc(f.file_type)}</span></div>`).join('')||'<div class="muted">ยังไม่มีไฟล์</div>'}<div class="two" style="margin-top:8px"><input class="fin" id="gjFileName" placeholder="ชื่อไฟล์"><input class="fin" id="gjFileUrl" type="url" placeholder="https://drive.google.com/..."></div><div style="display:flex;gap:6px"><select class="fin" id="gjFileType"><option value="reference">ไฟล์อ้างอิง</option><option value="working">ไฟล์กำลังทำ</option><option value="final">ไฟล์ Final</option></select><button class="tbtn sm" onclick="addGraphicFile('${id}')">+เพิ่มลิงก์</button></div></div><div class="field"><label>ความคิดเห็น (${comments.length})</label><div style="display:flex;gap:6px;margin-bottom:9px"><textarea class="fin" id="gjComment" rows="2" placeholder="เขียนความคิดเห็นหรือวางลิงก์งาน"></textarea><button class="tbtn primary" onclick="addGraphicComment('${id}')">ส่ง</button></div><div class="gp-comments">${comments.map(c=>{const links=gpExtractLinks(c.body);return `<div class="gp-comment"><div class="gp-comment-head">${c.author_avatar_url?`<img class="gp-avatar" src="${esc(c.author_avatar_url)}" alt="">`:'<span class="gp-avatar fallback">•</span>'}<b>${esc(c.author_name||c.source)}</b><span class="muted">${gpDateTime(c.created_at)}</span></div><div class="gp-comment-body">${esc(c.body)}</div>${links.length?`<div class="gp-comment-links">${links.map((u,i)=>`<a class="tbtn sm" href="${esc(u)}" target="_blank" rel="noopener">เปิดลิงก์ ${i+1} ↗</a>`).join('')}</div>`:''}</div>`;}).join('')||'<div class="muted">ยังไม่มีความคิดเห็น</div>'}</div></div><div class="field"><label>ประวัติกิจกรรม (${events.length})</label>${events.map(e=>`<div class="gp-activity"><b>${esc(gpEventTitle(e))}</b>${e.note?` · ${esc(e.note)}`:''}<div class="muted">${gpDateTime(e.created_at)}</div></div>`).join('')||'<div class="muted">ยังไม่มีกิจกรรม</div>'}</div>${j.trello_url?`<a class="tbtn" href="${esc(j.trello_url)}" target="_blank" rel="noopener">เปิดการ์ด Trello ↗</a>`:''}</div>`);}catch(e){showModal(`<div class="modal-h"><h3>เปิดรายละเอียดไม่สำเร็จ</h3><button class="x" onclick="closeModal()">×</button></div><div class="pad ai-note">${esc(e.message||'')}</div>`);}}
function openGraphicDue(id){const j=GRAPHIC_JOBS.find(x=>x.id===id);if(!j)return;if(!canManageGraphic()){openGraphicJob(id);return;}showModal(`<div class="modal-h"><div><span class="tag">G-${j.job_no}</span><h3 style="margin-top:7px">กำหนดวันส่งงาน</h3><div class="muted" style="font-size:11.5px">${esc(j.title)}</div></div><button class="x" onclick="closeModal()">×</button></div><div class="pad"><div class="field"><label>กำหนดส่ง *</label><input type="datetime-local" class="fin" id="gjDue" value="${gpInputDateTime(j.due_at)}"></div><button class="tbtn primary" onclick="updateGraphicDue('${id}')">บันทึกกำหนดส่ง</button></div>`);}
async function updateGraphicDue(id){const j=GRAPHIC_JOBS.find(x=>x.id===id),value=val('gjDue');if(!j||!value){toast('กรุณาระบุกำหนดส่ง','info');return;}try{const r=await SB.from('graphic_jobs').update({due_at:new Date(value).toISOString()}).eq('id',id).select().single();if(r.error)throw r.error;Object.assign(j,r.data);closeModal();RENDER[VIEW](BOARD_DEPT);toast('บันทึกกำหนดส่ง G-'+j.job_no+' แล้ว');}catch(e){toast('บันทึกกำหนดส่งไม่สำเร็จ · '+(e.message||e),'info');}}
function graphicCompletionMissing(job,checks,_files,members=[]){
 const missing=[];
 if(!job?.assignee_id&&!members.some(m=>m.profile_id||m.linked_profile_id))missing.push('เชื่อมบัญชีผู้รับผิดชอบ');
 if(checks.some(c=>!c.done))missing.push('ทำ Checklist ให้ครบ');
 return missing;
}
async function moveGraphicJob(id,status,fromDrag=false){try{
 if(status==='done'){const job=GRAPHIC_JOBS.find(j=>j.id===id),missing=graphicCompletionMissing(job,gpJobChecks(id),gpJobFiles(id),gpJobMemberRows(id));if(missing.length){toast('ยังปิดงานไม่ได้ · '+missing.join(' · '),'info');return;}}
const r=await SB.rpc('move_graphic_job',{target_job:id,next_status:status,event_note:normSp(val('gjNote'))});if(r.error)throw r.error;const i=GRAPHIC_JOBS.findIndex(x=>x.id===id);GRAPHIC_JOBS[i]=r.data;if(!fromDrag)closeModal();RENDER.graphic();toast('อัปเดตเป็น “'+GP_STATUS[status].t+'” แล้ว');}catch(e){toast('เปลี่ยนสถานะไม่สำเร็จ · '+(e.message||''),'info');}}
async function addGraphicComment(job){const body=normSp(val('gjComment'));if(!body)return;try{const r=await SB.from('graphic_job_comments').insert({job_id:job,author_profile_id:ACCESS_PROFILE.id,author_name:ACCESS_PROFILE.display_name||ACCESS_PROFILE.email||'',body,source:'Company Hub'});if(r.error)throw r.error;await openGraphicJob(job);}catch(e){toast('เพิ่มความคิดเห็นไม่สำเร็จ · '+(e.message||''),'info');}}
async function toggleGraphicCheck(id,done){try{const r=await SB.from('graphic_job_checklist_items').update({done}).eq('id',id).select().single();if(r.error)throw r.error;const i=GRAPHIC_CHECKS.findIndex(x=>x.id===id);GRAPHIC_CHECKS[i]=r.data;}catch(e){toast('อัปเดต Checklist ไม่สำเร็จ','info');}}
async function addGraphicCheck(job){const title=normSp(val('gjCheck'));if(!title)return;try{const r=await SB.from('graphic_job_checklist_items').insert({job_id:job,title,position:gpJobChecks(job).length}).select().single();if(r.error)throw r.error;GRAPHIC_CHECKS.push(r.data);openGraphicJob(job);}catch(e){toast('เพิ่ม Checklist ไม่สำเร็จ','info');}}
async function addGraphicFile(job){const url=normSp(val('gjFileUrl')),name=normSp(val('gjFileName'))||url;if(!/^https?:\/\//i.test(url)){toast('กรุณาใส่ลิงก์ http/https','info');return;}try{const r=await SB.from('graphic_job_files').insert({job_id:job,name,url,file_type:val('gjFileType')}).select().single();if(r.error)throw r.error;GRAPHIC_FILES.push(r.data);openGraphicJob(job);}catch(e){toast('เพิ่มไฟล์ไม่สำเร็จ · '+(e.message||''),'info');}}

RENDER.dash=function(){return isExecutiveRole()?execDash():leadDash();};

function dashboardGraphicRows(){
  const statusMap={intake:'todo',brief:'todo',doing:'doing',review:'review',revision:'block',monthly:'doing',done:'done'};
  const mmdd=value=>{if(!value)return'';const d=new Date(value);return Number.isNaN(d.getTime())?'':String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  return GRAPHIC_JOBS.map(j=>({id:j.id,jobNo:j.job_no,title:j.title,dept:'GRAPHIC',status:statusMap[j.status]||'todo',prio:j.priority==='urgent'?'high':(j.priority||'mid'),priority:j.priority==='urgent'?'high':(j.priority||'mid'),assignee:j.assignee_id||j.assignee_name||'',assignees:j.assignee_id?[j.assignee_id]:[],creator:j.requester_name||'',createdAt:j.created_at,startAt:j.created_at,start:mmdd(j.created_at),due:mmdd(j.due_at),dueAt:j.due_at||'',completedAt:j.completed_at||'',spent:0,ontime:!!(j.completed_at&&j.due_at&&new Date(j.completed_at)<=new Date(j.due_at)),desc:j.brief||'',solution:'',tags:[j.work_type,j.channel].filter(Boolean),_source:'graphic',_graphicStatus:j.status,_originSource:j.source||''}));
}
/* Current reporting rule: the person who created/source-entered a record is its responsible person.
   Keep the original database assignment untouched so it remains available when the assignment policy changes. */
function boardResponsibilityByCreator(t){
  if((t?._source==='activity'||t?._source==='task')&&Array.isArray(t.assignees)&&t.assignees.length)return t;
  const creator=String(t?.creator||'').trim();
  return creator?{...t,assignee:creator,assignees:[creator],_responsibilityBasis:'creator'}:t;
}
function dashboardAllWork(){return [...TASKS.map(t=>({...t,_source:'task'})),...dashboardGraphicRows()].map(boardResponsibilityByCreator);}
/* Unified production board: include every real source already returned by Supabase/RLS. */
function boardMmdd(value){const s=String(value||'');if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(5,10);const d=new Date(value);return Number.isNaN(d.getTime())?'':String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function boardActivityStatus(row){
  const s=String(row.status||'').toLowerCase();
  if((row.time_flag&&row.time_flag!=='ok')||(typeof activityReviewFlags==='function'&&activityReviewFlags(row).length))return'review';
  if(/completed|done|เสร็จ|สำเร็จ/.test(s))return'done';
  if(/waiting|pending|block|รอ|ค้าง|เลื่อน|ปัญหา/.test(s)||row.operational_issue)return'block';
  if(/progress|doing|กำลัง|ดำเนิน/.test(s))return'doing';
  return'todo';
}
function boardActivityRows(){
  if(typeof ACTIVITY_READY==='undefined'||!ACTIVITY_READY||!Array.isArray(ACTIVITY_ROWS))return[];
  return ACTIVITY_ROWS.map(row=>{const owner=typeof activityOwnerLabel==='function'?activityOwnerLabel(row):String(row.employee_name||'ยังไม่ระบุ').trim(),ids=typeof activityAssigneeIds==='function'?activityAssigneeIds(row):(row.employee_id?[row.employee_id]:[]),date=boardMmdd(row.activity_date),quality=typeof activityReviewFlags==='function'?activityReviewFlags(row):[];return {
    id:'ACT-'+row.id,sourceId:String(row.id),_source:'activity',_deadline:false,dept:row.department_code||'',title:row.activity||row.category||'บันทึกกิจกรรม',creator:'',assignee:owner,assignees:ids,status:boardActivityStatus(row),prio:(row.operational_issue||quality.length)?'high':'mid',start:date,due:date,spent:row.time_flag==='ok'?Number(row.duration_minutes||0)/60:0,ontime:true,tags:[row.category,row.time_flag!=='ok'?'ต้องตรวจเวลา':'',...quality].filter(Boolean),desc:row.result_note||row.operational_issue||'',sourceRow:row
  };});
}
function boardIssueRows(){return PROBLEMS.map(p=>{const date=boardMmdd(p.date),owner=String(p.owner||p.reporter||'ยังไม่มอบหมาย').trim(),priority=String(p.prio||'').toLowerCase();return {
  id:'ISSUE-'+p.id,sourceId:String(p.id),_source:'issue',_deadline:false,dept:p.dept||'',title:(p.cat?p.cat+' — ':'')+(p.problem||p.project||'ปัญหาหน้างาน'),creator:p.reporter||'',assignee:owner,assignees:[owner],status:p.status==='Resolved'?'done':p.status==='In Progress'?'doing':'block',prio:/critical|high|สูง|ด่วน/.test(priority)?'high':/low|ต่ำ/.test(priority)?'low':'mid',start:date,due:date,spent:p.resmin?Number(p.resmin)/60:0,ontime:p.status==='Resolved',tags:[p.project,p.cat,p.solution?'มีวิธีแก้แล้ว':'ยังไม่มีวิธีแก้'].filter(Boolean),desc:p.solution||p.problem||'',sourceRow:p
  };});}
function boardAllWork(){return [...TASKS.map(t=>({...t,_source:'task',sourceId:t.id})),...dashboardGraphicRows().map(t=>({...t,sourceId:t.id})),...boardActivityRows(),...boardIssueRows()].map(boardResponsibilityByCreator).filter(t=>t.dept&&canViewDept(t.dept));}
const BOARD_SOURCE_LABEL={task:'งานที่มอบหมาย',graphic:'Graphic Production',activity:'บันทึกกิจกรรม',issue:'ศูนย์ปัญหา'};
function boardSourceLabel(t){return BOARD_SOURCE_LABEL[t._source]||'งาน';}
function boardOriginLabel(t){
  const raw=String(t?._payload?.source_system||t?._payload?.source||t?._originSource||t?.sourceRow?.source||'').toLowerCase();
  if(t?._source==='graphic'&&raw.includes('trello'))return'นำเข้าจาก Trello';
  if(raw.includes('google')||raw.includes('sheet'))return'นำเข้าจาก Google Sheets';
  if(raw.includes('trello'))return'นำเข้าจาก Trello';
  return t?._source==='task'?'สร้างใน Company Hub':'บันทึกใน Company Hub';
}
function boardCreatorLabel(t){const origin=boardOriginLabel(t);if(origin.startsWith('นำเข้าจาก'))return origin;return t.creator?`${origin} โดย ${taskCreatorInfo(t).name}`:origin;}
function boardTaskProgress(t){
  if(t?._source!=='task')return null;
  const people=assigneesOf(t),spaces=taskWorkspaces(t),done=people.filter(id=>spaces[id]?.status==='done'),started=people.filter(id=>spaces[id]&&spaces[id].status!=='todo');
  return {total:people.length,done:done.length,started:started.length,mineDone:!!(ACCESS_PROFILE?.id&&done.includes(ACCESS_PROFILE.id))};
}
function boardTaskStatus(t){
  const progress=boardTaskProgress(t);if(!progress||t.status==='done'||!progress.total)return statusPill(t.status);
  const derived=progress.started?'doing':t.status,remaining=Math.max(0,progress.total-progress.done);
  const detail=progress.done?(progress.mineDone?`คุณส่งแล้ว · รออีก ${remaining} คน`:`ส่งแล้ว ${progress.done}/${progress.total} คน`):(progress.started?`เริ่มแล้ว ${progress.started}/${progress.total} คน`:'รอผู้รับทราบ');
  return `<div class="board-task-status">${statusPill(derived)}<small>${esc(detail)}</small></div>`;
}
function openBoardActivity(id){const row=ACTIVITY_ROWS.find(r=>String(r.id)===String(id));if(!row)return;const hours=activityCountedDuration(row),flags=activityQualityFlags(row),owner=typeof activityOwnerLabel==='function'?activityOwnerLabel(row):row.employee_name||'ไม่ระบุพนักงาน';showModal(`<div class="modal-h"><div><span class="tag">บันทึกกิจกรรม</span><h3 style="margin-top:7px">${esc(row.activity||row.category||'กิจกรรม')}</h3><div class="muted">${esc(owner)} · ${esc(activityDateLabel(row.activity_date))} · ${esc(deptName(row.department_code))}</div></div><button class="x" onclick="closeModal()">×</button></div><div class="pad"><div class="two"><div class="field"><label>สถานะ</label><div class="v">${esc(row.status||'-')}</div></div><div class="field"><label>เวลาที่นับได้</label><div class="v">${nf(hours)} ชม.</div></div></div><div class="field"><label>ผลการดำเนินงาน</label><div class="v" style="white-space:pre-wrap">${esc(row.result_note||'-')}</div></div>${row.operational_issue?`<div class="field"><label>ปัญหาหน้างาน</label><div class="v">${esc(row.operational_issue)}</div></div>`:''}${flags.length?`<div class="ai-note"><b>ต้องตรวจข้อมูล:</b> ${flags.map(activityQualityLabel).map(esc).join(' · ')}</div>`:''}<button class="tbtn primary" style="margin-top:12px" onclick="openBoardActivitySource('${esc(String(row.id))}')">เปิดในบันทึกกิจกรรม →</button></div>`);}
function openBoardActivitySource(id){const row=ACTIVITY_ROWS.find(r=>String(r.id)===String(id));if(!row)return;closeModal();ACTIVITY_FILTER.department=row.department_code||'';ACTIVITY_FILTER.query=row.employee_name||'';ACTIVITY_PAGE=1;go('activity');}
function openBoardWork(source,id){if(source==='graphic')openGraphicJob(id);else if(source==='activity')openBoardActivity(id);else if(source==='issue')openProblem(id);else openTask(id);}
function dashboardDueAt(t){if(t.dueAt)return new Date(t.dueAt);if(/^\d{2}-\d{2}$/.test(t.due||'')){const [m,d]=t.due.split('-').map(Number);return new Date(2026,m-1,d,23,59,59);}const v=new Date(t.due||'');return Number.isNaN(v.getTime())?null:v;}
function dashboardIsOverdue(t){const due=dashboardDueAt(t);return !!due&&t.status!=='done'&&due<new Date();}
function dashboardDueText(t){const due=dashboardDueAt(t);return due?new Intl.DateTimeFormat('th-TH',{timeZone:ORG_TIMEZONE,day:'numeric',month:'short',year:'2-digit'}).format(due):'-';}
function openDashboardWork(source,id){openBoardWork(source,id);}
function openDashboardAllWork(){goBoardFiltered({source:'work'});}
function openDashboardStatus(status){goBoardFiltered({source:'work',status});}
function openDashboardDepartment(code){if(code==='GRAPHIC'){GF.project='';GF.status='';go('graphic');}else goBoardFiltered({dept:code,source:'work'});}

function execDash(){
  const all=dashboardAllWork(),done=all.filter(t=>t.status==='done').length,block=all.filter(t=>t.status==='block').length;
  const overdue=all.filter(dashboardIsOverdue).length,donePct=all.length?Math.round(done/all.length*100):0;
  const graphicActive=GRAPHIC_JOBS.filter(j=>j.status!=='done');
  const activeWork=all.filter(t=>t.status!=='done'),reviewWork=all.filter(t=>t.status==='review'),unassignedWork=activeWork.filter(t=>!workOwner(t)||workOwner(t)==='-');
  const openIssues=PROBLEMS.filter(p=>p.status!=='Resolved'),verifiedIssues=PROBLEMS.filter(p=>p.verified).length;
  const activityRows=ACTIVITY_READY?ACTIVITY_ROWS:[],activityReview=activityRows.filter(r=>activityReviewFlags(r).length>0).length,activityTimeReview=activityRows.filter(r=>r.time_flag!=='ok').length;
  const rolloutOpen=IMPLEMENTATION_ACTIONS.filter(a=>a.status!=='done'),rolloutOverdue=rolloutOpen.filter(actionDaysOver),rolloutDone=IMPLEMENTATION_ACTIONS.length-rolloutOpen.length;
  const x3Issues=PROBLEMS.filter(p=>String(p.project||'').toUpperCase()==='3X'),x3Open=x3Issues.filter(p=>!reportIssueResolved(p));
  const kpiCodes=Object.keys(KPI),overall=kpiCodes.length?Math.round(kpiCodes.reduce((s,c)=>s+deptScore(c),0)/kpiCodes.length):null;
  const byDept=DEPTS.filter(d=>all.some(t=>t.dept===d.code)).map(d=>({label:d.name,v:all.filter(t=>t.dept===d.code).length,click:`openDashboardDepartment('${d.code}')`})).sort((a,b)=>b.v-a.v);
  // Action Center — งานที่ผู้บริหารควรลงมือ (ไม่ซ้ำ)
  const seen=new Set(),action=[];
  all.filter(t=>t.status==='block').forEach(t=>{action.push({t,ic:'⛔',bg:'#fde7ea',reason:'ติดปัญหา ต้องช่วยปลดล็อก',tag:'ติดปัญหา',color:'var(--red)'});seen.add(t.id);});
  all.filter(dashboardIsOverdue).forEach(t=>{if(seen.has(t.id))return;action.push({t,ic:'⏰',bg:'#fff3e0',reason:'เกินกำหนดส่ง',tag:'เกินกำหนด',color:'var(--amber)'});seen.add(t.id);});
  all.filter(t=>t.status==='review').forEach(t=>{if(seen.has(t.id))return;action.push({t,ic:'👀',bg:'#eef2ff',reason:'รอตรวจ/อนุมัติ',tag:'รออนุมัติ',color:'var(--sky)'});seen.add(t.id);});
  // แผนกที่ต้องจับตา — จัดอันดับความเสี่ยง
  const risk=kpiCodes.map(c=>{const dt=all.filter(t=>t.dept===c);const bl=dt.filter(t=>t.status==='block').length;const ov=dt.filter(dashboardIsOverdue).length;const sc=deptScore(c);const reasons=[];if(sc<90)reasons.push('KPI '+sc);if(bl)reasons.push(bl+' ติดปัญหา');if(ov)reasons.push(ov+' เกินกำหนด');return {code:c,score:sc,rk:(100-sc)+bl*12+ov*8,reason:reasons.join(' · ')||'อยู่ในเกณฑ์ดี'};}).sort((a,b)=>b.rk-a.rk).slice(0,4);
  const kpiBars=kpiCodes.map(c=>({label:deptName(c),v:deptScore(c),click:`go('kpi')`})).sort((a,b)=>b.v-a.v);
  const doneT=all.filter(t=>t.status==='done');const ontimeRate=doneT.length?Math.round(doneT.filter(t=>t.ontime).length/doneT.length*100):0;
  main.innerHTML=`
  ${crumb('หน้าแรก','ภาพรวมองค์กร')}
  <div class="page-h"><div><h1>ภาพรวมองค์กร</h1><p>สรุปสถานะงาน · แนวโน้ม KPI · สิ่งที่ผู้บริหารต้องรู้วันนี้ · ${new Date().toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric'})}</p>${sourceBadge('live','SUPABASE LIVE',`${nf(all.length)} งานที่บัญชีนี้มีสิทธิ์เห็น · Action Plan ${nf(IMPLEMENTATION_ACTIONS.length)} รายการ`)}</div>
    <div style="display:flex;gap:8px"><button class="tbtn" onclick="go('reports')">${sic('i-report')} รายงานสรุป</button><button class="tbtn primary" onclick="openTalkPopup()">🤖 ถามข้อมูล</button></div></div>
  <div class="stats" style="margin-bottom:14px">
    <div class="stat accent click" onclick="go('kpi')"><div class="lbl">คะแนน KPI รวมบริษัท</div><div class="val">${overall==null?'รอตั้ง':overall+(overall==null?'':'')}<span style="font-size:14px">${overall==null?'':'/100'}</span></div><div class="sub">${nf(kpiCodes.length)} แผนกที่มี KPI จริง</div><div class="icn">${sic('i-target')}</div><span class="go">ดู KPI →</span></div>
    <div class="stat click" onclick="openDashboardAllWork()"><div class="lbl">งานทั้งหมดในระบบ</div><div class="val">${all.length}</div><div class="sub up">เสร็จแล้ว ${done} งาน (${donePct}%)</div><div class="icn">${sic('i-board')}</div><span class="go">ดูรายการ →</span></div>
    <div class="stat click" onclick="openDashboardStatus('block')"><div class="lbl">งานติดปัญหา / กำลังแก้</div><div class="val" style="color:var(--red)">${block}</div><div class="sub down">ต้องเข้าดูด่วน</div><div class="icn">${sic('i-block')}</div><span class="go">ดูงาน →</span></div>
    <div class="stat click" onclick="goBoardFiltered({source:'work',period:'overdue'})"><div class="lbl">งานเกินกำหนด</div><div class="val" style="color:var(--amber)">${overdue}</div><div class="sub muted">คำนวณจากกำหนดส่งจริง</div><div class="icn">${sic('i-clock')}</div><span class="go">ดูงาน →</span></div>
  </div>
  <div class="grid" style="grid-template-columns:1fr 1fr 1fr;margin-bottom:14px">
    <div class="card"><div class="card-h"><h3>${sic('i-pie')} สัดส่วนสถานะงาน</h3></div><div class="pad">${statusDonutBlock(all,true)}</div></div>
    <div class="card"><div class="card-h"><h3>${sic('i-board')} งานตามแผนก</h3><span class="act">จำนวนงาน</span></div><div class="pad">${hbars(byDept)}</div></div>
    <div class="card"><div class="card-h"><h3>${sic('i-line')} KPI ล่าสุดจากฐานข้อมูล</h3><span class="act">Production</span></div><div class="pad">${kpiBars.length?hbars(kpiBars):'<div class="muted">ยังไม่มีผล KPI ที่รับรองครบในรอบเดียวกัน — เปิดหน้า KPI เพื่อดูเกณฑ์และข้อมูลที่ต้องเติม</div>'}</div></div>
  </div>
  <div class="grid" style="grid-template-columns:1.4fr 1fr">
    <div class="card"><div class="card-h"><h3>${sic('i-target')} คะแนน KPI รายแผนก</h3><span class="act">คะแนนเต็ม 100</span></div><div class="pad">
      ${kpiCodes.map(c=>{const s=deptScore(c);return `<div class="kpirow"><div class="nm">${deptName(c)}<small>${KPI[c].length} ตัวชี้วัด · <span style="color:${scoreColor(s)}">${scoreLabel(s,c)}</span></small></div>
      <div class="bar"><i style="width:${s}%;background:${scoreColor(s)}"></i></div><div class="score" style="color:${scoreColor(s)}">${s==null?'รอรับรอง':s+'/100'}</div></div>`;}).join('')}${kpiLegend()}</div></div>
    <div class="card"><div class="card-h"><h3>${sic('i-pin')} ข้อมูลจริงที่ต้องติดตาม</h3></div><div class="pad">
      <div>${[
        ['งานที่กำลังดำเนินการ',nf(activeWork.length)+' งาน','var(--blue-700)',"openDashboardAllWork()"],
        ['งานที่รอตรวจ',nf(reviewWork.length)+' งาน','var(--amber)',"openDashboardStatus('review')"],
        ['งานที่ยังไม่มอบหมาย',nf(unassignedWork.length)+' งาน',unassignedWork.length?'var(--red)':'var(--green)',"openDashboardAllWork()"],
        ['ปัญหาหน้างานยังไม่ปิด',nf(openIssues.length)+' เคส',openIssues.length?'var(--red)':'var(--green)',"go('problems')"],
        ['กิจกรรมที่ต้องตรวจข้อมูล',ACTIVITY_READY?nf(activityReview)+' รายการ':'กำลังโหลด…',activityReview?'var(--amber)':'var(--green)',"go('activity')"],
      ].map(r=>`<div class="legrow" onclick="${r[3]}" style="display:flex;justify-content:space-between;align-items:center"><span class="muted" style="font-size:12.5px">${r[0]}</span><b style="color:${r[2]};font-size:12.5px">${r[1]} ›</b></div>`).join('')}</div>
      <div class="ai-note" style="margin-top:12px"><b>${sic('i-chat')} สรุปจากฐานข้อมูล:</b> งานที่ยังไม่เสร็จ ${nf(activeWork.length)} งาน · เกินกำหนด ${nf(overdue)} งาน · ปัญหาหน้างานยังไม่ปิด ${nf(openIssues.length)} เคส</div></div></div>
  </div>
  <div class="grid" style="grid-template-columns:1.5fr 1fr;margin-top:16px">
    <div class="card"><div class="card-h"><h3>${sic('i-warning')} ต้องดำเนินการ / ตัดสินใจ</h3><span class="act">${action.length} รายการ</span></div><div class="pad">
      ${action.length?action.slice(0,20).map(a=>`<div class="feed-item" style="cursor:pointer" onclick="openDashboardWork('${a.t._source}','${a.t.id}')"><span class="fi" style="background:${a.bg}">${a.ic}</span><div style="flex:1"><b style="font-weight:500">${esc(a.t.title)}</b><div class="muted" style="font-size:11px">${a.t._source==='graphic'?'Graphic G-'+(GRAPHIC_JOBS.find(j=>j.id===a.t.id)?.job_no||''):a.t.id} · ${deptName(a.t.dept)} · ${a.reason} · กำหนด ${dashboardDueText(a.t)}</div></div><span class="pill" style="background:${a.color}">${a.tag}</span></div>`).join(''):'<div class="muted" style="padding:8px 0">ไม่มีงานที่ต้องดำเนินการด่วน 🎉</div>'}
    </div></div>
    <div class="card"><div class="card-h"><h3>${sic('i-warning')} แผนกที่ต้องจับตา</h3><span class="act">เรียงตามความเสี่ยง</span></div><div class="pad">
      ${risk.length?risk.map((r,i)=>`<div class="kpirow" style="grid-template-columns:1fr 72px;cursor:pointer" onclick="openDashboardDepartment('${r.code}')"><div class="nm">${i+1}. ${deptName(r.code)}<small>${r.reason}</small></div><div class="score" style="color:${scoreColor(r.score)}">${r.score}/100</div></div>`).join(''):'<div class="muted">ยังไม่มี KPI Production สำหรับจัดอันดับความเสี่ยง</div>'}
    </div></div>
  </div>
  <div class="grid" style="grid-template-columns:1fr 1fr 1fr;margin-top:16px">
    <div class="card click" onclick="go('graphic')"><div class="card-h"><h3>${sic('i-board')} Graphic Production</h3><span class="act">Supabase</span></div><div class="pad"><div class="val" style="font-size:28px;font-weight:700">${nf(GRAPHIC_JOBS.length)}</div><div class="muted">กำลังเดิน ${nf(graphicActive.length)} · เสร็จ ${nf(GRAPHIC_JOBS.length-graphicActive.length)} · ตรงเวลา ${ontimeRate}%</div></div></div>
    <div class="card click" onclick="go('problems')"><div class="card-h"><h3>${sic('i-warning')} ปัญหาหน้างาน</h3><span class="act">Supabase</span></div><div class="pad"><div class="val" style="font-size:28px;font-weight:700">${nf(PROBLEMS.length)}</div><div class="muted">ยังไม่ปิด ${nf(openIssues.length)} · ยืนยันวิธีแก้แล้ว ${nf(verifiedIssues)}</div></div></div>
    <div class="card click" onclick="go('activity')"><div class="card-h"><h3>${sic('i-clipboard')} บันทึกกิจกรรม</h3><span class="act">Supabase Live</span></div><div class="pad"><div class="val" style="font-size:28px;font-weight:700">${ACTIVITY_READY?nf(activityRows.length):'…'}</div><div class="muted">${ACTIVITY_READY?`ต้องตรวจข้อมูล ${nf(activityReview)} · ตรวจเวลา ${nf(activityTimeReview)}`:'กำลังโหลดข้อมูลตามสิทธิ์'}</div></div></div>
  </div>
  ${ACTIVITY_READY&&typeof activityReadinessBlock==='function'?activityReadinessBlock(true):''}`;
}

function leadDash(){
  const dept=currentDept(), dt=boardAllWork().filter(t=>t.dept===dept), s=KPI[dept]?deptScore(dept):0;
  if(ACCESS_PROFILE?.department_code==='GRAPHIC'&&GRAPHIC_READY){GF.tab='board';return RENDER.graphic();}
  const byAssignee=[...new Set(dt.map(t=>t.assignee))].map(a=>({label:shortName(a),v:dt.filter(t=>t.assignee===a).length,dot:u(a).c,click:`goBoardFiltered({dept:'${dept}',assignee:'${a}'})`}));
  main.innerHTML=`
  ${crumb('หน้าแรก','แดชบอร์ดหัวหน้า',deptName(dept))}
  <div class="page-h"><div><h1>แดชบอร์ดหัวหน้า — ${deptName(dept)}</h1><p>ภาพรวมงานทีม · อนุมัติ · KPI แผนก</p></div>
    <div style="display:flex;gap:8px"><button class="tbtn" onclick="go('reports')">${sic('i-report')} รายงานทีม</button><button class="tbtn primary" onclick="openCompose()">${sic('i-sparkle')} สั่งงานใหม่</button></div></div>
  <div class="stats" style="margin-bottom:14px">
    <div class="stat accent click" onclick="go('kpi')"><div class="lbl">KPI แผนก</div><div class="val">${s==null?'รอรับรอง':s+'/100'}</div><div class="sub">เกณฑ์: ${scoreLabel(s,dept)}</div><div class="icn">${sic('i-target')}</div><span class="go">ดู KPI →</span></div>
    <div class="stat click" onclick="goBoardFiltered({dept:'${dept}'})"><div class="lbl">งานในทีม</div><div class="val">${dt.length}</div><div class="sub up">กำลังทำ ${dt.filter(t=>t.status==='doing').length}</div><div class="icn">${sic('i-board')}</div><span class="go">ดูบอร์ด →</span></div>
    <div class="stat click" onclick="goBoardFiltered({dept:'${dept}',status:'review'})"><div class="lbl">รอฉันอนุมัติ</div><div class="val" style="color:var(--amber)">${dt.filter(t=>t.status==='review').length}</div><div class="sub muted">คลิกเพื่อตรวจ</div><div class="icn">${sic('i-eye')}</div><span class="go">ตรวจงาน →</span></div>
    <div class="stat click" onclick="goBoardFiltered({dept:'${dept}',status:'block'})"><div class="lbl">ติดปัญหา</div><div class="val" style="color:var(--red)">${dt.filter(t=>t.status==='block').length}</div><div class="sub down">ช่วยปลดล็อก</div><div class="icn">${sic('i-block')}</div><span class="go">ดูงาน →</span></div>
  </div>
  <div class="grid" style="grid-template-columns:1fr 1fr;margin-bottom:14px">
    <div class="card"><div class="card-h"><h3>${sic('i-pie')} สัดส่วนสถานะงานทีม</h3></div><div class="pad">${statusDonutBlock(dt)}</div></div>
    <div class="card"><div class="card-h"><h3>${sic('i-users')} ภาระงานรายคน</h3><span class="act">จำนวนงาน</span></div><div class="pad">${hbars(byAssignee)}</div></div>
  </div>
  <div class="grid" style="grid-template-columns:1.5fr 1fr">
    <div><div class="card"><div class="card-h"><h3>${sic('i-board')} งานทีมล่าสุด</h3><span class="act">${dt.length} งาน</span></div>${boardTableInner(dt.slice(0,6))}</div></div>
    <div class="card"><div class="card-h"><h3>${sic('i-target')} KPI ${deptName(dept)}</h3><span class="act" style="color:${scoreColor(s)};font-weight:500">${s==null?'รอรับรอง':s+'/100'} · ${scoreLabel(s,dept)}</span></div><div class="pad">${kpiList(dept,true)}${kpiLegend()}</div></div>
  </div>`;
}

RENDER.myTasks=function(){
  const base=myTasks(),list=applyFilters(base);
  main.innerHTML=`${crumb('หน้าแรก','งานของฉัน')}
  <div class="page-h"><div><h1>งานของฉัน</h1><p>งานที่ได้รับมอบหมายและงานที่ฉันสั่ง</p></div>
    <button class="tbtn primary" onclick="openCompose()">${sic('i-sparkle')} เพิ่มงานใหม่</button></div>
  ${filterBar(false)}${activeFilterChips()}
  <div class="resultline">แสดง ${list.length} จาก ${base.length} งาน</div>
  ${groupedBoards(list)}`;
};

let BOARD_PAGE=1,BOARD_FILTER_KEY='';
const BOARD_PAGE_SIZE=50;
function boardGoPage(page,totalPages){
  BOARD_PAGE=Math.max(1,Math.min(Number(page)||1,totalPages||1));
  RENDER.board(BOARD_DEPT);
  document.querySelector('.resultline')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function boardJumpPage(event,totalPages){
  event.preventDefault();
  const field=event.currentTarget.elements.page;
  boardGoPage(field.value,totalPages);
}
function boardPagination(total){
  const pages=Math.max(1,Math.ceil(total/BOARD_PAGE_SIZE)),current=Math.max(1,Math.min(BOARD_PAGE,pages));
  const wanted=new Set([1,pages,current-2,current-1,current,current+1,current+2].filter(n=>n>=1&&n<=pages));
  const numbers=[...wanted].sort((a,b)=>a-b),tokens=[];
  numbers.forEach((n,index)=>{if(index&&n-numbers[index-1]>1)tokens.push('<span class="muted" aria-hidden="true">…</span>');tokens.push(`<button class="tbtn sm ${n===current?'primary':''}" ${n===current?'aria-current="page"':''} onclick="boardGoPage(${n},${pages})">${nf(n)}</button>`);});
  return `<nav class="filterbar board-pages" aria-label="เลือกหน้ารายการงาน" style="justify-content:center;gap:6px;flex-wrap:wrap">
    <button class="tbtn sm" ${current<=1?'disabled':''} onclick="boardGoPage(1,${pages})">« หน้าแรก</button>
    <button class="tbtn sm" ${current<=1?'disabled':''} onclick="boardGoPage(${current-1},${pages})">‹ ก่อนหน้า</button>
    ${tokens.join('')}
    <button class="tbtn sm" ${current>=pages?'disabled':''} onclick="boardGoPage(${current+1},${pages})">ถัดไป ›</button>
    <button class="tbtn sm" ${current>=pages?'disabled':''} onclick="boardGoPage(${pages},${pages})">หน้าสุดท้าย »</button>
    <form onsubmit="boardJumpPage(event,${pages})" style="display:flex;align-items:center;gap:6px;margin-left:6px">
      <label for="board-page-jump" class="muted">ไปหน้า</label>
      <input id="board-page-jump" class="fin" name="page" type="number" min="1" max="${pages}" value="${current}" inputmode="numeric" style="width:76px">
      <button class="tbtn sm" type="submit">ไป</button>
    </form>
    <span class="muted">หน้า ${nf(current)} / ${nf(pages)}</span>
  </nav>`;
}
RENDER.board=function(deptFilter){
  if(deptFilter)F.dept=deptFilter;
  const filterKey=JSON.stringify(F);if(filterKey!==BOARD_FILTER_KEY){BOARD_PAGE=1;BOARD_FILTER_KEY=filterKey;}
  const selectedDept=deptFilter||F.dept,base=boardAllWork(),list=applyFilters(base);BOARD_PAGE=Math.min(BOARD_PAGE,Math.max(1,Math.ceil(list.length/BOARD_PAGE_SIZE)));const shown=list.slice((BOARD_PAGE-1)*BOARD_PAGE_SIZE,BOARD_PAGE*BOARD_PAGE_SIZE);
  const sourceCount=Object.entries(BOARD_SOURCE_LABEL).map(([key,label])=>{const n=base.filter(t=>t._source===key).length;return n?`${label} ${nf(n)}`:'';}).filter(Boolean).join(' · ');
  main.innerHTML=`${crumb('หน้าแรก','บอร์ดงาน',selectedDept?deptName(selectedDept):'ทุกแผนก')}
  <div class="page-h"><div><h1>บอร์ดงาน ${selectedDept?'— '+deptName(selectedDept):''}</h1>
    <p>มุมมองตารางสไตล์ Monday · กรอง จัดกลุ่ม เรียงลำดับ · คลิกงานเพื่อดูรายละเอียด</p></div>
    <div style="display:flex;gap:8px"><button class="tbtn" onclick="go('timeline')">${sic('i-calendar')} ไทม์ไลน์</button><button class="tbtn primary" onclick="openCompose()">+ งานใหม่</button></div></div>
  ${filterBar(!!deptFilter)}${boardDateSummary(list)}${activeFilterChips()}
  ${sourceBadge('live','PRODUCTION BOARD',sourceCount||'ยังไม่พบข้อมูลตามสิทธิ์')}
  <div class="resultline">ตรงตัวกรอง ${list.length} จาก ${base.length} รายการ${list.length>shown.length?` · แสดง ${shown.length} รายการในหน้านี้`:''} · จัดกลุ่ม${{dept:'ตามแผนก',status:'ตามสถานะ',assignee:'ตามผู้รับผิดชอบ',none:'ปิด'}[F.group]}</div>
  ${groupedBoards(shown)}${boardPagination(list.length)}`;
};

function groupedBoards(list){
  if(!list.length)return `<div class="card pad" style="text-align:center;color:var(--muted);padding:40px">ไม่พบงานที่ตรงกับตัวกรอง <br><button class="tbtn sm" style="margin-top:10px" onclick="clearAllFilters()">ล้างตัวกรอง</button></div>`;
  if(F.group==='none')return `<div class="board">${boardTableInner(list)}</div>`;
  const groups={};
  list.forEach(t=>{let key=F.group==='dept'?t.dept:F.group==='status'?t.status:t.assignee;(groups[key]=groups[key]||[]).push(t);});
  return Object.keys(groups).map(g=>{
    let label,color;
    if(F.group==='dept'){label=deptName(g);color=deptColor(g);}
    else if(F.group==='status'){label=STATUS[g].t;color=STATUS[g].c;}
    else {label=esc(shortName(g));color=u(g).c;}
    return `<div class="board"><div class="board-grp"><span class="dot" style="background:${color}"></span>${label} <span class="muted" style="font-weight:300;font-size:11.5px">(${groups[g].length})</span></div>${boardTableInner(groups[g],F.group!=='dept')}</div>`;
  }).join('');
}
function boardTableInner(list,showDept=true){
  const th=(k,t)=>`<th onclick="toggleSort('${k}')">${t}${F.sort===k?(F.dir>0?' ▲':' ▼'):''}</th>`;
  const totalSpent=list.reduce((s,t)=>s+t.spent,0);
  return `<table><thead><tr>
    <th>งาน</th>${showDept?'<th>แผนก</th>':''}<th>ผู้รับผิดชอบ</th>${th('status','สถานะ')}${th('prio','ความสำคัญ')}${th('start','วันเริ่ม')}${th('due','วันส่ง')}${th('spent','เวลาที่ใช้')}</tr></thead>
    <tbody>${list.map(t=>`<tr class="${t.prio==='high'?'trow-lead':''}" onclick="openBoardWork('${t._source||'task'}','${t.sourceId||t.id}')">
      <td><b style="font-weight:500">${esc(t.title)}</b><div class="muted" style="font-size:10.5px"><span class="tag">${esc(boardSourceLabel(t))}</span> ${esc(t._source==='graphic'?'G-'+(t.jobNo||t.id):t.sourceId||t.id)} · ${esc(boardCreatorLabel(t))}${t.sub&&t.sub.length?` · ↳ ${t.sub.length} งานย่อย`:''}</div></td>
      ${showDept?`<td>${deptPill(t.dept)}</td>`:''}
      <td><div class="people">${avStack(assigneesOf(t))}<span style="font-size:12px">${esc(shortName(assigneesOf(t)[0]))}${assigneesOf(t).length>1?` +${assigneesOf(t).length-1}`:''}</span></div></td>
      <td>${boardTaskStatus(t)}</td><td>${prioPill(t.prio)}</td>
      <td class="nowrap">${t.start?fmtDate(t.start,true):'<span class="date-missing">ยังไม่ระบุ</span>'}</td>
      <td class="nowrap">${t.due?fmtDate(t.due,true):'<span class="date-missing">ยังไม่ระบุ</span>'} ${t._deadline!==false&&dashboardIsOverdue(t)?'<span style="color:var(--red)" title="เกินกำหนด">⚠</span>':''}</td><td class="muted nowrap">${t.spent?t.spent+' ชม.':'-'}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="${showDept?7:6}">รวม ${list.length} งาน</td><td>${totalSpent}ชม.</td></tr></tfoot></table>`;
}

RENDER.timeline=function(){
  const base=applyFilters(boardAllWork()).filter(t=>t.status!=='done'),dated=base.filter(t=>t.start&&t.due),undated=base.filter(t=>!t.start||!t.due);
  const list=dated.slice().sort((a,b)=>d2(a.due).localeCompare(d2(b.due))||d2(a.start).localeCompare(d2(b.start))).slice(0,300);
  const today=DFROM(TODAY_ISO),dayMs=86400000,deadlineRows=base.filter(t=>t._deadline!==false),overdue=deadlineRows.filter(t=>t.due&&DFROM(t.due)<today).length;
  const due7=deadlineRows.filter(t=>{if(!t.due)return false;const n=(DFROM(t.due)-today)/dayMs;return n>=0&&n<=7;}).length;
  const all=list.flatMap(t=>[t.start,t.due]).filter(Boolean).map(DFROM).sort((a,b)=>a-b);
  const sD=all[0]||today,eD=all[all.length-1]||new Date(today.getTime()+7*dayMs);
  const span=Math.max(Math.round((eD-sD)/dayMs)+1,1),idx=s=>Math.max(0,Math.min(span-1,Math.round((DFROM(s)-sD)/dayMs)));
  const tickStep=Math.max(1,Math.ceil(span/10)),ticks=[];
  for(let i=0;i<span;i+=tickStep){const d=new Date(sD);d.setDate(d.getDate()+i);ticks.push(fmtDate(`${d.getFullYear()}-${('0'+(d.getMonth()+1)).slice(-2)}-${('0'+d.getDate()).slice(-2)}`));}
  const todayPos=(today-sD)/dayMs/span*100,showToday=today>=sD&&today<=eD;
  const urgent=list.filter(t=>t._deadline!==false&&(DFROM(t.due)<today||((DFROM(t.due)-today)/dayMs<=7))).slice(0,12);
  const sourceUniverse=boardAllWork().filter(t=>t.status!=='done'),sourceCounts=Object.entries(BOARD_SOURCE_LABEL).map(([key,label])=>({key,label,n:sourceUniverse.filter(t=>t._source===key).length})).filter(x=>x.n);
  main.innerHTML=`${crumb('หน้าแรก','ไทม์ไลน์งาน')}
  <div class="page-h"><div><h1>ไทม์ไลน์งาน</h1><p>ค่าเริ่มต้นแสดงเฉพาะงานที่มีกำหนดส่ง · ปัญหาและบันทึกกิจกรรมเลือกดูย้อนหลังได้จาก “ประเภทข้อมูล”</p></div><button class="tbtn" onclick="go('board')">${sic('i-board')} เปิดบอร์ดงาน</button></div>
  ${filterBar(false)}${activeFilterChips()}
  <div class="source-row" style="margin:0 0 12px">${sourceCounts.map(x=>`<button class="source-badge imported" onclick="setF('source','${x.key}')">${esc(x.label)} ${nf(x.n)}</button>`).join('')}<button class="source-badge live" onclick="setF('source','work')">งานตามกำหนด</button></div>
  <div class="stats" style="margin-bottom:14px;grid-template-columns:repeat(4,minmax(160px,1fr))">
    <div class="stat accent"><div class="lbl">รายการที่ยังไม่เสร็จ</div><div class="val">${nf(base.length)}</div><div class="sub">ตามประเภทและตัวกรอง</div></div>
    <div class="stat click" onclick="setF('period','overdue')"><div class="lbl">งานเกินกำหนดจริง</div><div class="val" style="color:var(--red)">${nf(overdue)}</div><div class="sub down">ไม่นับวันที่เกิดปัญหา/วันที่บันทึก</div></div>
    <div class="stat"><div class="lbl">ครบกำหนดใน 7 วัน</div><div class="val" style="color:var(--amber)">${nf(due7)}</div><div class="sub">ควรจัดลำดับก่อน</div></div>
    <div class="stat"><div class="lbl">วันที่ไม่ครบ</div><div class="val">${nf(undated.length)}</div><div class="sub ${undated.length?'down':'up'}">เฉพาะรายการตามตัวกรอง</div></div>
  </div>
  ${list.length?`<div class="card pad">
    <div class="tl-help"><b>วิธีอ่าน:</b><span>ซ้าย = งาน/ผู้รับผิดชอบ</span><span>แถบ = ช่วงทำงาน</span><span style="color:var(--red)">เส้นแดง = วันนี้</span><span>สี = สถานะ</span></div>
    <div class="tl-wrap"><div class="tl-canvas"><div class="tl-scale">${ticks.map(d=>`<span>${d}</span>`).join('')}</div>
    ${list.map(t=>{const l=idx(t.start)/span*100,w=Math.max((idx(t.due)-idx(t.start)+1)/span*100,1.2),isLate=t._deadline!==false&&DFROM(t.due)<today;
      return `<div class="tl-row"><div class="tl-label" onclick="openBoardWork('${t._source||'task'}','${t.sourceId||t.id}')"><div class="tl-title">${deptPill(t.dept)} ${esc(t.title)}</div><div class="tl-meta"><span>${esc(boardSourceLabel(t))}</span><span>• ${esc(shortName(assigneesOf(t)[0]))}</span><span>• ${fmtDate(t.start)} → ${fmtDate(t.due)}</span>${isLate?'<span style="color:var(--red);font-weight:600">เกินกำหนด</span>':''}</div></div>
        <div class="tl-track">${showToday?`<i class="tl-today" style="left:${todayPos}%"></i>`:''}<div class="tl-bar" style="left:${l}%;width:${w}%;background:${STATUS[t.status].c}" onclick="openBoardWork('${t._source||'task'}','${t.sourceId||t.id}')" title="${esc(t.title)} (${fmtDate(t.start)} → ${fmtDate(t.due)})">${esc(t._source==='graphic'?'G-'+(t.jobNo||t.id):t.sourceId||t.id)}</div></div></div>`;}).join('')}
    </div></div>
    <div class="legend" style="margin-top:12px">${Object.keys(STATUS).map(s=>`<span><span class="dot" style="background:${STATUS[s].c}"></span>${STATUS[s].t}</span>`).join('')}</div>
    ${urgent.length?`<h3 style="margin-top:18px">งานที่ต้องจัดการก่อน</h3><div class="tl-list">${urgent.map(t=>`<div class="tl-item" style="border-left-color:${DFROM(t.due)<today?'var(--red)':'var(--amber)'}" onclick="openBoardWork('${t._source||'task'}','${t.sourceId||t.id}')"><b>${esc(t.title)}</b><div class="muted" style="font-size:11px;margin-top:4px">${deptName(t.dept)} · ${shortName(assigneesOf(t)[0])} · ส่ง ${fmtDate(t.due,true)}</div></div>`).join('')}</div>`:''}
  </div>`:'<div class="card pad" style="text-align:center;color:var(--muted);padding:40px">ไม่มีงานที่มีวันเริ่มและกำหนดส่งครบตามตัวกรอง</div>'}
  ${undated.length?`<div class="card" style="margin-top:14px"><div class="card-h"><h3>${sic('i-clock')} รายการที่ต้องกำหนดวัน</h3><span class="act">${nf(undated.length)} รายการ</span></div><div class="pad"><div class="ai-note" style="margin-bottom:10px">รายการเหล่านี้ยังไม่ถูกนับเป็นงานเกินกำหนด จนกว่าจะระบุวันเริ่มและกำหนดส่งจริง</div><div class="tl-list">${undated.slice(0,30).map(t=>`<div class="tl-item" style="border-left-color:var(--amber)" onclick="${t._source==='graphic'&&canManageGraphic()?`openGraphicDue('${t.id}')`:`openBoardWork('${t._source||'task'}','${t.sourceId||t.id}')`}"><b>${esc(t.title)}</b><div class="muted" style="font-size:11px;margin-top:4px">${esc(boardSourceLabel(t))} · ${deptName(t.dept)} · ${t.start?'ขาดกำหนดส่ง':'ขาดวันเริ่ม'}${t._source==='graphic'&&canManageGraphic()?' · คลิกเพื่อตั้งวัน':''}</div></div>`).join('')}</div>${undated.length>30?`<div class="muted" style="margin-top:10px">แสดง 30 จาก ${nf(undated.length)} รายการ — ใช้ตัวกรองแผนก/ผู้รับผิดชอบเพื่อดูส่วนที่เหลือ</div>`:''}</div></div>`:''}`;
};

RENDER.kpi=function(){
  const codes=Object.keys(KPI);
  main.innerHTML=`${crumb('หน้าแรก','KPI แดชบอร์ด')}
  <div class="page-h"><div><h1>KPI แดชบอร์ด</h1><p>ตัวชี้วัดจริงรายทีม · เทียบ Target · คะแนนถ่วงน้ำหนักเต็ม 100 · เกณฑ์ 5 ระดับ · <b style="color:var(--accent)">กรอก Actual รายเดือนในการ์ดแต่ละทีมได้เลย</b></p></div></div>
  ${codes.length?`<div class="card pad" style="margin-bottom:14px;padding-top:10px;padding-bottom:10px">${kpiLegend().replace('margin-top:10px;padding-top:9px;border-top:1px dashed var(--line-2)','')}</div>`:`<div class="card pad" style="margin-bottom:14px"><b>ยังไม่มี KPI Production</b><div class="muted" style="margin-top:6px">ระบบไม่แสดงค่าตัวอย่างแล้ว กรุณาเพิ่ม KPI Definition และผลจริงของแผนกในฐานข้อมูล</div></div>`}
  <div class="stats" style="margin-bottom:14px">
    ${codes.slice(0,4).map(c=>{const s=deptScore(c);return `<div class="stat"><div class="lbl">${deptName(c)}</div><div class="val" style="color:${scoreColor(s)}">${s}<span style="font-size:14px;color:var(--muted)">/100</span></div><div style="font-size:11px;color:${scoreColor(s)};margin-top:1px">${scoreLabel(s,c)}</div><div class="bar" style="margin-top:8px"><i style="width:${s}%;background:${scoreColor(s)}"></i></div></div>`;}).join('')}
  </div>
  <div class="grid" style="grid-template-columns:1fr 1fr">
    ${codes.map(c=>{const s=deptScore(c);return `<div class="card"><div class="card-h"><h3><span class="dot" style="background:${deptColor(c)}"></span> ${deptName(c)}</h3><span class="act" style="color:${scoreColor(s)};font-weight:500">${s==null?'รอรับรอง':s+'/100'} · ${scoreLabel(s,c)}</span></div><div class="pad">${kpiList(c,true)}</div></div>`;}).join('')}
  </div>`;
};
function kpiStatus(pct){return pct>=100?{t:'ดีเยี่ยม',c:'var(--green)',ic:'✓'}:pct>=95?{t:'ดีมาก',c:'var(--green)',ic:'✓'}:pct>=90?{t:'ดี',c:'var(--amber)',ic:'≈'}:pct>=80?{t:'พอใช้',c:'var(--amber)',ic:'≈'}:{t:'ต้องปรับปรุง',c:'var(--red)',ic:'!'};}
function kpiList(c,editable){return KPI[c].map((k,i)=>{const st=kpiStatus(k.pct);const over=k.pct>100;const real=k.tgt!=null;return `
  <div class="kpi-item">
    <span class="kpi-icn" style="background:${st.c}" title="${st.t}">${st.ic}</span>
    <div style="flex:1;min-width:0">
      <div class="kpi-name">${k.n}</div>
      <div class="bar" style="margin:6px 0 4px"><i style="width:${Math.min(k.pct,100)}%;background:${st.c}"></i></div>
      <div class="kpi-val muted">ทำได้ <b style="color:var(--ink)">${acDisp(k)}</b> · เป้า ${k.tg}${real?` · น้ำหนัก ${Math.round(k.w*100)}% · Achievement <b style="color:${st.c}">${k.pct}%</b>`:''}</div>
      ${real&&editable&&!CLOUD?`<div class="kpi-edit">Actual รายเดือน <input type="number" min="0" max="100" step="0.1" value="${k.ac}" onchange="setKpiActual('${c}',${i},this.value)"> % <span class="muted">แก้แล้วคำนวณคะแนนใหม่ให้อัตโนมัติ</span></div>`:''}
    </div>
    <span class="pill" style="background:${st.c};margin-top:2px">${st.t}${over?' ▲':''}</span>
  </div>`;}).join('');}
/* แก้ค่า Actual รายเดือน → คำนวณใหม่ + บันทึก */
function setKpiActual(c,i,v){let n=parseFloat(v);if(isNaN(n))return;n=Math.max(0,Math.min(100,n));KPI[c][i].ac=n;KPI[c][i].pct=kpiAch(KPI[c][i]);saveState();refresh();toast('อัปเดต '+deptName(c)+' — คำนวณคะแนนใหม่แล้ว');}

