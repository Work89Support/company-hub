/* ============================================================
   INTERACTIVE STATE (ทำให้ทุกปุ่มทำงานจริง — in-memory)
============================================================ */
let ASSIGNABLE=['a','b','c','d','e','f','lead_gr','lead_crm','lead_mkt'];
const me=()=>ACCESS_PROFILE?.id||ROLE_META[ROLE].u;
const annAudienceIds=a=>(a.dbId||a.audienceIds?.length)?(a.audienceIds||[]):ASSIGNABLE;
const annAudienceLabel=a=>'ผู้รับ '+annAudienceIds(a).length+' คน';
function annPersonName(id){
  if(!id)return '';
  const name=shortName(id).trim();
  const isIdentifier=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(name);
  return isIdentifier||(CLOUD&&name===id)?'':name;
}
function annAcknowledgementNames(ids,empty){
  if(!ids.length)return empty;
  const names=ids.map(annPersonName).filter(Boolean);
  const unknown=ids.length-names.length;
  if(unknown)names.push('ไม่พบชื่อ '+unknown+' คน');
  return names.map(esc).join(', ');
}
const nextAnnId=()=>'A'+(++ANN_SEQ);
const canManageAnnouncement=a=>!!a&&(a.who===me()||canAdminAccess());
const annHtml=value=>esc(value).replace(/\n/g,'<br>');
let ANN_POPUP_ACCOUNT='', ANN_POPUP_CONTENT='';
const ANN_POPUP_SHOWN=new Set(), ANN_POPUP_CONFIRMED=new Set(), ANN_ACK_BUSY=new Set();
const annReceiptKey=a=>a.id+':'+(a.revision||1);
function enableAnnouncementPopups(profileId){
  if(ANN_POPUP_ACCOUNT!==profileId){
    ANN_POPUP_ACCOUNT=profileId;ANN_POPUP_CONTENT='';
    ANN_POPUP_SHOWN.clear();ANN_POPUP_CONFIRMED.clear();ANN_ACK_BUSY.clear();
  }
  updateBell();
  showNewAnnouncementPopup();
}
function pendingAcks(){
  const viewer=me();
  return ANN.filter(a=>annStatus(a).t!=='หมดอายุ'&&annAudienceIds(a).includes(viewer)&&
    !(a.acks||[]).includes(viewer)&&!(ANN_POPUP_ACCOUNT===viewer&&ANN_POPUP_CONFIRMED.has(annReceiptKey(a))));
}
function updateBell(){const el=document.getElementById('bell');if(!el)return;const n=pendingAcks().length;el.innerHTML='<svg class="svic"><use href="#i-bell"></use></svg>'+(n?` <span style="background:var(--red);color:#fff;border-radius:20px;padding:0 6px;font-size:10px">${n}</span>`:'');}
function showNewAnnouncementPopup(){
  if(!CLOUD||!ACCESS_PROFILE||ANN_POPUP_ACCOUNT!==ACCESS_PROFILE.id||document.hidden)return;
  const modalOpen=overlay.classList.contains('show');
  const receiptOpen=modalOpen&&!!document.getElementById('ackpop');
  if(modalOpen&&!receiptOpen)return;
  const list=pendingAcks();
  if(!list.length){if(receiptOpen)closeModal();return;}
  if(receiptOpen?list.map(annReceiptKey).join('|')!==ANN_POPUP_CONTENT:list.some(a=>!ANN_POPUP_SHOWN.has(annReceiptKey(a)))){
    showAckPopup(false,list);
  }
}
async function ackAnn(id){
  const a=ANN.find(x=>x.id===id),viewer=me();
  if(!a||!annAudienceIds(a).includes(viewer)||(a.acks||[]).includes(viewer))return;
  const key=annReceiptKey(a);
  if(ANN_ACK_BUSY.has(key))return;
  ANN_ACK_BUSY.add(key);
  try{
    if(CLOUD&&a.dbId){
      const r=await SB.rpc('acknowledge_announcement_revision',{p_announcement:a.dbId,p_revision:a.revision||1});
      if(r.error)throw r.error;
      if(ANN_POPUP_ACCOUNT===viewer)ANN_POPUP_CONFIRMED.add(key);
    }
    if(me()!==viewer)return;
    const current=ANN.find(x=>x.id===id&&annReceiptKey(x)===key);
    if(current&&!current.acks?.includes(viewer)){
      current.acks=[...(current.acks||[]),viewer];
      logFeed('✅','#e6f7f1',`<b>${esc(shortName(viewer))}</b> รับทราบประกาศ: ${esc(a.title)}`);
    }
    toast('รับทราบประกาศแล้ว');
    updateBell();saveState();
    if(overlay.classList.contains('show')&&document.getElementById('ackpop')){
      if(pendingAcks().length)showAckPopup(false);else closeModal();
    }else if(overlay.classList.contains('show')&&document.getElementById('anndetail')?.dataset.annId===id)openAnn(id);
    if(VIEW==='ann')RENDER.ann();
  }catch(e){
    if(e.code==='PT409'){
      await cloudLoadAnnouncements();
      if(overlay.classList.contains('show')&&document.getElementById('anndetail')?.dataset.annId===id)openAnn(id);
      toast('ประกาศมีการแก้ไข กรุณาอ่านฉบับล่าสุดก่อนกดรับทราบ','info');
    }else toast('บันทึกรับทราบไม่สำเร็จ · '+esc(e.message||'กรุณาลองอีกครั้ง'),'info');
  }finally{ANN_ACK_BUSY.delete(key);}
}
function showAckPopup(manual,list=pendingAcks()){
  if(!list.length){ if(manual)toast('ไม่มีประกาศที่ต้องรับทราบ 🎉'); return; }
  const opened=showModal(`<div class="modal-h"><div><h3>${sic('i-bell')} ประกาศที่ต้องรับทราบ (${list.length})</h3><div class="muted" style="font-size:11.5px">กรุณากดรับทราบ เพื่อให้ผู้ประกาศทราบ</div></div><button class="x" onclick="closeModal()">×</button></div>
  <div class="pad" id="ackpop">${list.map(a=>`<div class="feed-item" style="align-items:flex-start;border-bottom:1px solid var(--line-2);padding-bottom:10px"><span class="fi" style="background:${u(a.who).c};color:#fff">${u(a.who).s}</span>
    <div style="flex:1"><b style="font-weight:500">${a.pin?'📌 ':''}${esc(a.title)}</b><div class="muted" style="font-size:11px">${esc(annPersonName(a.who)||'ผู้ประกาศ')} · ${a.time}</div><div style="font-size:12.5px;margin-top:3px">${annHtml(a.body)}</div>
    <div style="margin-top:7px;display:flex;gap:6px"><button class="tbtn sm primary" onclick="ackAnn('${a.id}')">✓ รับทราบ</button><button class="tbtn sm" onclick="openAnn('${a.id}')">เปิดอ่าน / ตอบกลับ</button></div></div></div>`).join('')}</div>`);
  if(opened!==false&&ANN_POPUP_ACCOUNT===me()){
    list.forEach(a=>ANN_POPUP_SHOWN.add(annReceiptKey(a)));
    ANN_POPUP_CONTENT=list.map(annReceiptKey).join('|');
  }
}
function openAnn(id){const a=ANN.find(x=>x.id===id);if(!a)return;const st=annStatus(a);
  const aud=annAudienceIds(a),ack=a.acks||[],pend=aud.filter(x=>!ack.includes(x));
  const knownAck=ack.filter(annPersonName);
  const canSee=a.who===me()||isExecutiveRole()||AUTH_DB_ROLE==='lead';const iRecip=aud.includes(me()),iAck=ack.includes(me());
  showModal(`<div class="modal-h"><div><div style="margin-bottom:4px"><span class="pill" style="background:${st.c}">${st.t}</span></div><h3>${a.pin?'📌 ':''}${esc(a.title)}</h3>
    <div class="muted" style="font-size:11.5px">${esc(annPersonName(a.who)||'ผู้ประกาศ')} · ${a.time} · 📨 ${esc(annAudienceLabel(a))}${a.from?` · 🗓 มีผล ${fmtDate(a.from)}${a.until?(' – '+fmtDate(a.until)):' (ไม่มีสิ้นสุด)'}`:''}</div>${a.history?.length?`<div style="margin-top:5px"><span class="pill" style="background:var(--amber);font-size:10px">✏️ แก้ไขแล้ว ${a.history.length} ครั้ง · ล่าสุด ${esc(a.updatedTime)}</span></div>`:''}</div><button class="x" onclick="closeModal()">×</button></div>
  <div class="pad" id="anndetail" data-ann-id="${esc(a.id)}">
    ${canManageAnnouncement(a)?`<div style="display:flex;gap:8px;justify-content:flex-end;margin-bottom:12px"><button class="tbtn" onclick="openAnnForm('${a.id}')">✏️ แก้ไข</button><button class="tbtn danger" onclick="confirmDeleteAnn('${a.id}')">🗑 ลบ</button></div>`:''}
    <div class="v" style="font-size:13.5px;line-height:1.65">${annHtml(a.body)}</div>
    ${a.history?.length?`<button class="tbtn sm" style="margin-top:12px" onclick="openAnnHistory('${a.id}')">🕘 ดูประวัติการแก้ไข (${a.history.length})</button>`:''}
    ${iRecip?(iAck?`<div class="ai-note" style="margin-top:12px">✅ คุณรับทราบประกาศนี้แล้ว</div>`:`<button class="tbtn primary" style="margin-top:12px" onclick="ackAnn('${a.id}')">✓ กดรับทราบ</button>`):`<div class="muted" style="margin-top:12px;font-size:12px">คุณไม่ได้อยู่ในผู้รับของประกาศนี้</div>`}
    <div class="field" style="margin-top:14px"><label>สถานะการรับทราบ — ${ack.length}/${aud.length} คน</label>
      ${!ack.length?'<span class="muted" style="font-size:12px">ยังไม่มีใครรับทราบ</span>':''}
      ${canSee?`${knownAck.length?avStack(knownAck):''}<details style="margin-top:6px;font-size:12px"><summary style="cursor:pointer">ดูรายชื่อและสถานะรับทราบ</summary>
        <div style="max-height:160px;overflow:auto;margin-top:4px;overflow-wrap:anywhere">
          <div><b style="color:var(--green)">รับทราบแล้ว ${ack.length} คน</b> · ${annAcknowledgementNames(ack,'–')}</div>
          <div style="margin-top:4px"><b style="color:var(--amber)">ยังไม่รับทราบ ${pend.length} คน</b> · ${annAcknowledgementNames(pend,'–')}</div>
        </div></details>`:''}
    </div>
    <div class="field"><label>ตอบกลับประกาศ (${(a.comments||[]).length})</label>
      <div style="display:flex;gap:6px;margin-bottom:8px"><input class="fin" id="annCmt_${a.id}" placeholder="เขียนตอบกลับ..." style="flex:1" onkeydown="if(event.key==='Enter')addAnnComment('${a.id}')"><button class="tbtn" title="พูด" onclick="voiceDictate('annCmt_${a.id}')">🎤</button><button class="tbtn primary" onclick="addAnnComment('${a.id}')">ส่ง</button></div>
      ${(a.comments||[]).map(cm=>`<div class="logline"><span class="mini" style="background:${u(cm.who).c}">${u(cm.who).s}</span><div><b style="font-weight:500;font-size:12px">${esc(annPersonName(cm.who)||'ผู้ตอบกลับ')}</b> <span class="muted" style="font-size:11px">· ${cm.time}</span><div style="font-size:12.5px">${annHtml(cm.text)}</div></div></div>`).join('')||'<div class="muted" style="font-size:12px">ยังไม่มีการตอบกลับ</div>'}
    </div>
  </div>`);
}
function openAnnHistory(id){const a=ANN.find(x=>x.id===id);if(!a)return;const items=a.history||[];showModal(`<div class="modal-h"><div><h3>🕘 ประวัติการแก้ไข</h3><div class="muted" style="font-size:11.5px">${esc(a.title)} · เวอร์ชันปัจจุบัน ${a.revision||1}</div></div><button class="x" onclick="openAnn('${a.id}')">×</button></div><div class="pad">${items.length?items.map((h,i)=>`<div class="card pad" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b>แก้ไขโดย ${esc(annPersonName(h.who)||'ผู้แก้ไข')}</b><span class="muted" style="font-size:11px">${esc(h.time)}</span></div><div style="margin-top:6px;font-size:12px"><span class="pill" style="background:var(--amber)">แก้: ${(h.fields||[]).map(esc).join(', ')||'ข้อมูลประกาศ'}</span></div><details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--blue-700)">ดูข้อมูลก่อนแก้ไข</summary><div style="margin-top:8px"><b>${esc(h.title)}</b><div class="v" style="margin-top:5px;font-size:12.5px;line-height:1.6">${annHtml(h.body)}</div></div></details></div>`).join(''):'<div class="muted">ยังไม่มีประวัติการแก้ไข</div>'}</div>`);}
async function addAnnComment(id){const a=ANN.find(x=>x.id===id);const v=normSp(val('annCmt_'+id));if(!v)return;
  if(CLOUD&&a.dbId){try{const r=await SB.from('announcement_comments').insert({announcement_id:a.dbId,author_id:ACCESS_PROFILE.id,body:v});if(r.error)throw r.error;}catch(e){toast('ตอบกลับไม่สำเร็จ · '+(e.message||e),'info');return;}}
  a.comments=a.comments||[];a.comments.push({who:me(),text:v,time:'เมื่อสักครู่'});
  logFeed('💬','#eef2ff',`<b>${shortName(me())}</b> ตอบกลับประกาศ: ${a.title}`);saveState();toast('ตอบกลับแล้ว');
  if(VIEW==='ann')RENDER.ann();openAnn(id);}
const sopForDept=c=>c==='GRAPHIC'?'SOP-GR':('SOP-'+c);
const val=id=>{const el=document.getElementById(id);return el?el.value:'';};
function toast(msg,type='ok'){
  const wrap=document.getElementById('toast');const d=document.createElement('div');
  d.className='toast-item'+(type==='info'?' info':'');d.innerHTML=(type==='info'?'ℹ️ ':'✅ ')+msg;wrap.appendChild(d);
  setTimeout(()=>{d.style.opacity='0';setTimeout(()=>d.remove(),300);},2600);
}
function refresh(){RENDER[VIEW](BOARD_DEPT);if(typeof saveState==='function')saveState();}
function nextTaskId(){const nums=TASKS.map(t=>Number(String(t.id).split('-').pop())).filter(Number.isFinite);return 'T-'+((nums.length?Math.max(...nums):0)+1);}
function logFeed(ic,c,txt){FEED.unshift({u:me(),ic,c,t:txt,time:'เมื่อสักครู่',live:CLOUD,account:ACCESS_PROFILE?.id});}

function canCreateTask(dept){return !!SB&&!!ACCESS_PROFILE&&creatableDepartmentCodes().includes(dept);}
function canManageTaskUi(t){return !!t&&(canAdminAccess()||(AUTH_DB_ROLE==='lead'&&MANAGE_DEPTS.includes(t.dept)));}
function canCloseTaskUi(t){return !!t&&(!CLOUD||ACCESS_PROFILE?.id===t.creator);}
function taskCloseMode(t){return t?._payload?.close_mode==='auto_assignees'?'auto_assignees':'manual_creator';}
function taskAutoCloses(t){return taskCloseMode(t)==='auto_assignees';}
function isMyTaskAssignee(t){return !!t&&!!ACCESS_PROFILE&&assigneesOf(t).includes(ACCESS_PROFILE.id);}
function canProgressTaskUi(t){return canManageTaskUi(t)||isMyTaskAssignee(t);}
function canEditTaskDetails(t){return !!t&&(!CLOUD||ACCESS_PROFILE?.id===t.creator);}
function taskAcknowledgements(t){return t?.acknowledgements&&typeof t.acknowledgements==='object'?t.acknowledgements:{};}
function taskWorkspaces(t){return t?.assigneeWorkspaces&&typeof t.assigneeWorkspaces==='object'?t.assigneeWorkspaces:{};}
function taskWorkspaceFiles(t){return Array.isArray(t?.assigneeFiles)?t.assigneeFiles:[];}
const TASK_WORK_STATUS={todo:'ยังไม่เริ่ม',doing:'กำลังทำ',review:'ส่งตรวจ',block:'ติดปัญหา',done:'เสร็จสิ้นแล้ว'};
const TASK_WORK_EDITING=new Set();
function editCompletedTaskWorkspace(id){TASK_WORK_EDITING.add(id);openTask(id);}
function taskElapsedLabel(start,end){
  const from=Date.parse(start||''),to=end?Date.parse(end):Date.now();if(!Number.isFinite(from)||!Number.isFinite(to))return 'ยังไม่เริ่มจับเวลา';
  let seconds=Math.max(0,Math.floor((to-from)/1000));const days=Math.floor(seconds/86400);seconds%=86400;const hours=Math.floor(seconds/3600);seconds%=3600;const minutes=Math.floor(seconds/60),secs=seconds%60;
  return `${days?days+' วัน ':''}${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
}
function updateTaskElapsedTimers(){document.querySelectorAll('.task-work-elapsed[data-start]').forEach(el=>{el.textContent=taskElapsedLabel(el.dataset.start,el.dataset.end);});}
if(!window._taskElapsedTicker)window._taskElapsedTicker=setInterval(updateTaskElapsedTimers,1000);
function taskAssignmentGate(t){
  const people=assigneesOf(t),acks=taskAcknowledgements(t),spaces=taskWorkspaces(t),acked=people.filter(id=>acks[id]),started=people.filter(id=>spaces[id]&&spaces[id].status!=='todo');
  return {total:people.length,acked:acked.length,started:started.length,ready:!people.length||(acked.length===people.length&&started.length===people.length)};
}
function taskCompletionGate(t){const people=assigneesOf(t),spaces=taskWorkspaces(t),completed=people.filter(id=>spaces[id]?.status==='done');return {total:people.length,completed:completed.length,ready:!people.length||completed.length===people.length};}
function taskAcknowledgementUi(t){
  const assignees=assigneesOf(t),acks=taskAcknowledgements(t),mine=ACCESS_PROFILE?.id&&acks[ACCESS_PROFILE.id],myWorkspace=ACCESS_PROFILE?.id&&taskWorkspaces(t)[ACCESS_PROFILE.id],acked=assignees.filter(id=>acks[id]);
  const rows=assignees.map(id=>`<span class="task-ack-person ${acks[id]?'is-acked':''}">${acks[id]?'✓':'○'} ${esc(shortName(id))}${acks[id]?` <small>${new Date(acks[id]).toLocaleString('th-TH',{timeZone:ORG_TIMEZONE,dateStyle:'short',timeStyle:'short'})}</small>`:''}</span>`).join('');
  const action=isMyTaskAssignee(t)?(mine&&myWorkspace?`<span class="task-ack-mine">✓ คุณรับทราบแล้ว ${new Date(mine).toLocaleString('th-TH',{timeZone:ORG_TIMEZONE,dateStyle:'short',timeStyle:'short'})}</span>`:`<button class="tbtn primary task-ack-button" id="taskAckButton" onclick="acknowledgeTask('${t.id}')">${mine?'เปิดงานย่อยส่วนตัว':'✓ รับทราบงาน'}</button>`):'';
  return `<div class="task-ack-box"><div class="task-ack-head"><div><b>การรับทราบงาน</b><small>${acked.length}/${assignees.length} คนรับทราบแล้ว</small></div>${action}</div><div class="task-ack-people">${rows||'<span class="muted">ยังไม่มีผู้รับผิดชอบ</span>'}</div></div>`;
}
function taskAssigneeWorkspaceUi(t){
  const acks=taskAcknowledgements(t),spaces=taskWorkspaces(t),files=taskWorkspaceFiles(t),canOverview=canManageTaskUi(t)||t.creator===ACCESS_PROFILE?.id;
  if(!assigneesOf(t).length)return '';
  const cards=assigneesOf(t).map(uid=>{
    const space=spaces[uid],mine=uid===ACCESS_PROFILE?.id,visible=mine||canOverview;
    if(!visible)return '';
    if(!acks[uid]||!space)return `<div class="task-work-card is-pending"><div class="task-work-title"><b>${esc(shortName(uid))}</b><span>รอรับทราบ</span></div><small>งานย่อยส่วนตัวจะเปิดหลังผู้รับกดรับทราบงาน</small></div>`;
    const personFiles=files.filter(f=>f.user_id===uid),status=space.status||'todo',progress=Number(space.progress_percent||0),started=status!=='todo',completed=status==='done',editing=TASK_WORK_EDITING.has(t.id);
    const statusChoices=Object.entries(TASK_WORK_STATUS).filter(([k])=>!['todo','done'].includes(k));
    const progressChoices=[...new Set([0,25,50,75,100,progress])].filter(n=>n>=0&&n<=100).sort((a,b)=>a-b);
    const timerStart=space.started_at||space.acknowledged_at;
    const flow=`<div class="task-work-flow"><span class="is-done">1 รับทราบ / เริ่มจับเวลา</span><span class="${started?'is-done':'is-current'}">2 เริ่มดำเนินการ</span><span class="${started?'is-current':''}">3 อัปเดต / เสร็จสิ้น</span></div><div class="task-work-timer"><span>⏱ เวลาตั้งแต่รับทราบ${space.completed_at?' (หยุดแล้ว)':''}</span><b class="task-work-elapsed" data-start="${esc(timerStart)}" data-end="${esc(space.completed_at||'')}">${taskElapsedLabel(timerStart,space.completed_at)}</b><small>รับทราบและเริ่มนับ ${new Date(timerStart).toLocaleString('th-TH',{timeZone:ORG_TIMEZONE,dateStyle:'short',timeStyle:'short'})}</small></div>`;
    const completionHint=taskAutoCloses(t)?(t.status==='done'?'ระบบปิดงานอัตโนมัติแล้ว':'แจ้งผู้มอบหมายแล้ว · รอผู้ร่วมงานให้ครบ'):'แจ้งผู้มอบหมายแล้ว · รอตรวจและปิดงาน';
    const completedSummary=`<div class="task-work-complete-summary"><div class="task-work-complete-head"><div><b>✓ เสร็จสิ้นแล้ว</b><small>${completionHint}</small></div>${mine?`<button class="tbtn sm" onclick="editCompletedTaskWorkspace('${t.id}')">แก้ไขสรุป</button>`:''}</div><div class="task-work-complete-note">${esc(space.update_note||'ไม่ได้ระบุสรุปงาน')}</div></div>`;
    const editor=mine?(completed&&!editing?completedSummary:(started?`<div class="task-work-editor"><label>สถานะของฉัน<select class="fin" id="taskWorkStatus_${t.id}">${statusChoices.map(([k,v])=>`<option value="${k}" ${status===k?'selected':''}>${v}</option>`).join('')}</select></label><label>ความคืบหน้า<select class="fin task-progress-select" id="taskWorkProgress_${t.id}">${progressChoices.map(n=>`<option value="${n}" ${progress===n?'selected':''}>${n}%</option>`).join('')}</select></label><label class="task-work-note">อัปเดตงาน<textarea class="fin" id="taskWorkNote_${t.id}" maxlength="5000" rows="3" placeholder="สรุปสิ่งที่ทำ ปัญหา หรือสิ่งที่รอตรวจ">${esc(space.update_note||'')}</textarea></label><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="tbtn" id="taskWorkSave_${t.id}" onclick="saveTaskAssigneeWorkspace('${t.id}')">บันทึกอัปเดต</button><button class="tbtn primary" id="taskWorkComplete_${t.id}" onclick="completeTaskAssigneeWorkspace('${t.id}')">✓ เสร็จสิ้นและแจ้งผู้มอบหมาย</button></div><small class="muted">${taskAutoCloses(t)?'เมื่อผู้รับทุกคนกดเสร็จสิ้น ระบบจะปิดงานให้อัตโนมัติ':'ผู้มอบหมายจะได้รับแจ้งและเป็นผู้ตรวจปิดงาน'}</small></div>`:`<div class="task-work-start"><b>รับทราบแล้ว · ต้องเริ่มงานก่อนออก</b><p>กดกำลังดำเนินการเพื่อยืนยันว่าเปิดงานแล้ว จากนั้นจึงออกจากหน้านี้หรืออัปเดตงานได้</p><button class="tbtn primary task-work-start-btn" id="taskWorkStart_${t.id}" onclick="startTaskAssigneeWorkspace('${t.id}')">▶ กำลังดำเนินการ</button></div>`)):(completed?completedSummary:`<div class="task-work-note-read">${esc(space.update_note||'ยังไม่มีข้อความอัปเดต')}</div>`);
    const canEditFiles=mine&&(!completed||editing);
    const fileRows=personFiles.map(f=>`<div class="task-work-file"><button class="gp-file-link" onclick="openTaskAssigneeFile('${f.id}')">📎 ${esc(f.file_name)}</button><small>${Math.max(1,Math.round(Number(f.size_bytes||0)/1024))} KB</small>${canEditFiles?`<button class="tbtn sm danger" onclick="deleteTaskAssigneeFile('${t.id}','${f.id}')">ลบ</button>`:''}</div>`).join('')||'<small class="muted">ยังไม่มีไฟล์แนบ</small>';
    const uploader=canEditFiles?`<div class="task-work-upload"><input type="file" id="taskWorkFile_${t.id}" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,text/csv,application/zip,.docx,.xlsx,.pptx"><button class="tbtn" id="taskWorkUpload_${t.id}" onclick="uploadTaskAssigneeFile('${t.id}')">แนบไฟล์</button></div>`:'';
    return `<div class="task-work-card"><div class="task-work-title"><div><b>${esc(shortName(uid))}</b><small>รับทราบ ${new Date(space.acknowledged_at).toLocaleString('th-TH',{timeZone:ORG_TIMEZONE,dateStyle:'short',timeStyle:'short'})}</small></div><span class="task-work-status is-${status}">${TASK_WORK_STATUS[status]||status}</span></div>${flow}<div class="task-work-progress"><i style="width:${progress}%"></i></div><small class="task-work-percent">${progress}%</small>${editor}<div class="task-work-files"><b>ไฟล์ของ ${esc(shortName(uid))}</b>${fileRows}${uploader}</div></div>`;
  }).join('');
  setTimeout(updateTaskElapsedTimers,0);
  return `<div class="field task-workspaces"><div class="task-workspace-head"><div><label>งานของผู้รับผิดชอบ</label><small>เริ่มนับเวลาตั้งแต่กดรับทราบ แต่ยังต้องกดเริ่มดำเนินการก่อนอัปเดตหรือกดเสร็จสิ้น</small></div></div><div class="task-work-grid">${cards||'<div class="muted">คุณไม่มีสิทธิ์ดูงานย่อยของผู้รับคนอื่น</div>'}</div></div>`;
}
async function acknowledgeTask(id){
  const t=TASKS.find(x=>x.id===id);if(!t||!isMyTaskAssignee(t)){toast('รับทราบได้เฉพาะผู้ที่ได้รับมอบหมาย','info');return;}
  if(taskAcknowledgements(t)[ACCESS_PROFILE.id]&&taskWorkspaces(t)[ACCESS_PROFILE.id]){toast('คุณรับทราบงานนี้แล้ว','info');return;}
  const button=document.getElementById('taskAckButton');if(button){button.disabled=true;button.textContent='กำลังบันทึก…';}
  try{
    let acknowledgedAt=new Date().toISOString();
    if(CLOUD&&t.dbId){const result=await SB.rpc('acknowledge_my_task',{p_task:t.dbId});if(result.error)throw result.error;acknowledgedAt=result.data||acknowledgedAt;}
    t.acknowledgements={...taskAcknowledgements(t),[ACCESS_PROFILE.id]:acknowledgedAt};
    if(!CLOUD){const old=taskWorkspaces(t)[ACCESS_PROFILE.id]||{};t.assigneeWorkspaces={...taskWorkspaces(t),[ACCESS_PROFILE.id]:{...old,status:old.status||'todo',progress_percent:Number(old.progress_percent||0),update_note:old.update_note||'',acknowledged_at:acknowledgedAt,started_at:old.started_at||acknowledgedAt}};}
    (t.log=t.log||[]).unshift({who:ACCESS_PROFILE.id,txt:'รับทราบงาน',time:new Date(acknowledgedAt).toLocaleString('th-TH',{timeZone:ORG_TIMEZONE,dateStyle:'short',timeStyle:'short'})});
    if(CLOUD)await cloudLoadTasks();toast('รับทราบงานแล้ว และเปิดงานย่อยส่วนตัวให้แล้ว');refresh();openTask(id);
  }catch(e){toast('บันทึกรับทราบไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='✓ รับทราบงาน';}}
}
async function startTaskAssigneeWorkspace(id){
  const t=TASKS.find(x=>x.id===id);if(!t||!isMyTaskAssignee(t)||!taskAcknowledgements(t)[ACCESS_PROFILE.id]){toast('ต้องรับทราบงานก่อนเริ่มดำเนินการ','info');return;}
  const button=document.getElementById('taskWorkStart_'+id);if(button){button.disabled=true;button.textContent='กำลังเริ่มงาน…';}
  try{
    if(CLOUD&&t.dbId){const result=await SB.rpc('update_my_task_workspace',{p_task:t.dbId,p_status:'doing',p_progress:0,p_note:''});if(result.error)throw result.error;await cloudLoadTasks();}
    else {const old=taskWorkspaces(t)[ACCESS_PROFILE.id]||{};t.assigneeWorkspaces={...taskWorkspaces(t),[ACCESS_PROFILE.id]:{...old,status:'doing',progress_percent:0,update_note:old.update_note||'',acknowledged_at:taskAcknowledgements(t)[ACCESS_PROFILE.id],started_at:old.started_at||new Date().toISOString()}};}
    toast('เริ่มดำเนินการแล้ว · อัปเดตความคืบหน้าได้ทันที');refresh();openTask(id);
  }catch(e){toast('เริ่มงานไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='▶ กำลังดำเนินการ';}}
}
async function saveTaskAssigneeWorkspace(id){
  const t=TASKS.find(x=>x.id===id);if(!t||!isMyTaskAssignee(t)||!taskAcknowledgements(t)[ACCESS_PROFILE.id]){toast('ต้องรับทราบงานก่อนอัปเดตงานย่อย','info');return;}
  const status=val('taskWorkStatus_'+id);const progress=Number(val('taskWorkProgress_'+id));const note=val('taskWorkNote_'+id).trim(),button=document.getElementById('taskWorkSave_'+id);
  if(!TASK_WORK_STATUS[status]||!Number.isInteger(progress)||progress<0||progress>100){toast('กรุณาระบุสถานะและความคืบหน้า 0–100%','info');return;}
  if(button){button.disabled=true;button.textContent='กำลังบันทึก…';}
  try{
    if(CLOUD&&t.dbId){const result=await SB.rpc('update_my_task_workspace',{p_task:t.dbId,p_status:status,p_progress:progress,p_note:note});if(result.error)throw result.error;await cloudLoadTasks();}
    else {const old=taskWorkspaces(t)[ACCESS_PROFILE.id]||{};t.assigneeWorkspaces={...taskWorkspaces(t),[ACCESS_PROFILE.id]:{...old,status,progress_percent:progress,update_note:note,acknowledged_at:taskAcknowledgements(t)[ACCESS_PROFILE.id],started_at:status==='doing'?(old.started_at||new Date().toISOString()):old.started_at,completed_at:status==='done'?(old.completed_at||new Date().toISOString()):null}};}
    TASK_WORK_EDITING.delete(id);toast('อัปเดตงานย่อยแล้ว');refresh();openTask(id);
  }catch(e){toast('อัปเดตงานย่อยไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='บันทึกอัปเดต';}}
}
async function completeTaskAssigneeWorkspace(id){
  const t=TASKS.find(x=>x.id===id);if(!t||!isMyTaskAssignee(t)||!taskAcknowledgements(t)[ACCESS_PROFILE.id]){toast('ต้องรับทราบและเริ่มงานก่อนกดเสร็จสิ้น','info');return;}
  const space=taskWorkspaces(t)[ACCESS_PROFILE.id];if(!space||space.status==='todo'){toast('กรุณากดเริ่มดำเนินการก่อนกดเสร็จสิ้น','info');return;}
  const note=val('taskWorkNote_'+id).trim(),button=document.getElementById('taskWorkComplete_'+id);if(button){button.disabled=true;button.textContent='กำลังแจ้ง…';}
  try{
    if(CLOUD&&t.dbId){const result=await SB.rpc('update_my_task_workspace',{p_task:t.dbId,p_status:'done',p_progress:100,p_note:note});if(result.error)throw result.error;await cloudLoadTasks();}
    else {const old=taskWorkspaces(t)[ACCESS_PROFILE.id]||{};t.assigneeWorkspaces={...taskWorkspaces(t),[ACCESS_PROFILE.id]:{...old,status:'done',progress_percent:100,update_note:note,completed_at:old.completed_at||new Date().toISOString()}};if(taskAutoCloses(t)&&assigneesOf(t).every(uid=>taskWorkspaces(t)[uid]?.status==='done'))t.status='done';}
    TASK_WORK_EDITING.delete(id);toast(taskAutoCloses(t)?'แจ้งผู้มอบหมายแล้ว · ระบบจะปิดเมื่อทุกคนเสร็จ':'แจ้งผู้มอบหมายเพื่อตรวจปิดงานแล้ว');refresh();openTask(id);
  }catch(e){toast('แจ้งเสร็จสิ้นไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='✓ เสร็จสิ้นและแจ้งผู้มอบหมาย';}}
}
function taskFileRowById(fileId){for(const t of TASKS){const row=taskWorkspaceFiles(t).find(f=>f.id===fileId);if(row)return row;}return null;}
async function openTaskAssigneeFile(fileId){
  const row=taskFileRowById(fileId);if(!row)return;
  const result=await SB.storage.from('task-assignee-files').createSignedUrl(row.storage_path,300,{download:row.file_name});
  if(result.error){toast('เปิดไฟล์ไม่สำเร็จ · '+result.error.message,'info');return;}window.open(result.data.signedUrl,'_blank','noopener');
}
async function uploadTaskAssigneeFile(id){
  const t=TASKS.find(x=>x.id===id),input=document.getElementById('taskWorkFile_'+id),file=input?.files?.[0],button=document.getElementById('taskWorkUpload_'+id);
  if(!t||!file)return toast('กรุณาเลือกไฟล์','info');if(file.size>10485760)return toast('ไฟล์ต้องไม่เกิน 10 MB','info');
  const rawExt=(file.name.split('.').pop()||'bin').toLowerCase(),ext=rawExt.replace(/[^a-z0-9]/g,'').slice(0,10)||'bin';
  const objectId=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2,12)}`;
  const path=`${t.dbId}/${ACCESS_PROFILE.id}/${objectId}.${ext}`;
  if(button){button.disabled=true;button.textContent='กำลังแนบ…';}
  try{
    const uploaded=await SB.storage.from('task-assignee-files').upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false,cacheControl:'3600'});if(uploaded.error)throw uploaded.error;
    const saved=await SB.rpc('set_my_task_file',{p_task:t.dbId,p_path:path,p_name:file.name,p_mime:file.type||'',p_size:file.size});if(saved.error){await SB.storage.from('task-assignee-files').remove([path]);throw saved.error;}
    await cloudLoadTasks();toast('แนบไฟล์ในงานย่อยแล้ว');openTask(id);
  }catch(e){toast('แนบไฟล์ไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='แนบไฟล์';}}
}
async function deleteTaskAssigneeFile(taskId,fileId){
  const row=taskFileRowById(fileId);if(!row)return;
  try{const removed=await SB.rpc('delete_my_task_file',{p_file:fileId});if(removed.error)throw removed.error;const storage=await SB.storage.from('task-assignee-files').remove([removed.data]);if(storage.error)throw storage.error;await cloudLoadTasks();toast('ลบไฟล์แล้ว');openTask(taskId);}catch(e){toast('ลบไฟล์ไม่สำเร็จ · '+(e.message||e),'info');}
}
function openTaskDetailsEditor(id){
  const t=TASKS.find(x=>x.id===id);if(!t)return;
  if(!canEditTaskDetails(t)){toast('แก้ไขชื่อและรายละเอียดได้เฉพาะผู้สร้างงาน','info');return;}
  showModal(`<div class="modal-h"><div><h3>แก้ไขข้อมูลงาน</h3><div class="muted" style="font-size:11.5px">${esc(t.id)} · เฉพาะผู้สร้างงานเท่านั้น</div></div><button class="x" onclick="openTask('${t.id}')">×</button></div>
    <div class="pad"><div class="field"><label for="taskEditTitle">ชื่องาน *</label><input class="fin" id="taskEditTitle" maxlength="300" value="${esc(t.title)}"></div>
    <div class="field"><label for="taskEditDescription">รายละเอียดงาน</label><textarea class="fin" id="taskEditDescription" rows="9" maxlength="20000">${esc(t.desc||'')}</textarea></div>
    <div class="ux-modal-actions"><button class="tbtn" onclick="openTask('${t.id}')">ยกเลิก</button><button class="tbtn primary" id="taskDetailSave" onclick="saveTaskDetails('${t.id}')">บันทึกการแก้ไข</button></div></div>`);
}
async function saveTaskDetails(id){
  const t=TASKS.find(x=>x.id===id);if(!t)return;
  if(!canEditTaskDetails(t)){toast('แก้ไขชื่อและรายละเอียดได้เฉพาะผู้สร้างงาน','info');return;}
  const title=val('taskEditTitle').trim(),description=val('taskEditDescription').trim(),button=document.getElementById('taskDetailSave');
  if(!title){toast('กรุณาระบุชื่องาน','info');document.getElementById('taskEditTitle')?.focus();return;}
  if(title.length>300||description.length>20000){toast('ข้อมูลยาวเกินขนาดที่กำหนด','info');return;}
  if(title===t.title&&description===(t.desc||'')){toast('ข้อมูลยังไม่มีการเปลี่ยนแปลง','info');return;}
  if(button){button.disabled=true;button.textContent='กำลังบันทึก…';}
  try{
    if(CLOUD&&t.dbId){const result=await SB.rpc('update_own_task_details',{p_task:t.dbId,p_title:title,p_description:description});if(result.error)throw result.error;}
    t.title=title;t.desc=description;toast('บันทึกชื่อและรายละเอียดงานแล้ว');refresh();openTask(id);
  }catch(e){toast('แก้ไขรายละเอียดไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='บันทึกการแก้ไข';}}
}
function taskSlaMinutes(s){if(!s)return null;return Math.max(1,Number(s.n)||1)*(s.unit==='hr'?60:1440);}
async function createTask(d){
  const assignees=(d.assignees&&d.assignees.length)?d.assignees:(d.assignee?[d.assignee]:['a']);
  const due=normalizeTaskDateInput(d.due||addFrom(TODAY_ISO,5));if(!due)throw new Error('กำหนดส่งไม่ถูกต้อง กรุณาใช้ปี ค.ศ. เช่น 2026');
  if(CLOUD){
    if(!canCreateTask(d.dept))throw new Error('บัญชีนี้ไม่มีสิทธิ์สร้างงานในแผนก '+deptName(d.dept));
    const payload={tags:d.tags||[],sop:sopForDept(d.dept),sub:[],source_system:'company_hub',close_mode:d.closeMode==='auto_assignees'?'auto_assignees':'manual_creator',created_by:{profile_id:ACCESS_PROFILE.id,display_name:ACCESS_PROFILE.display_name||ACCESS_PROFILE.email||'ผู้มอบหมาย',department_code:ACCESS_PROFILE.department_code||'',position_title:ACCESS_PROFILE.position_title||''},...(d.batchId?{assignment_batch_id:d.batchId,assignment_departments:d.departments||[d.dept]}:{})};
    const inserted=await SB.from('tasks').insert({department_code:d.dept,title:normSp(d.title)||'งานใหม่',description:normSp(d.desc),status:'todo',priority:d.prio||'mid',creator_id:ACCESS_PROFILE.id,start_at:TODAY_ISO+'T00:00:00+07:00',due_at:due+'T23:59:59+07:00',sla_minutes:taskSlaMinutes(d.sla),auto_close_enabled:false,prototype_payload:payload}).select('id,task_no').single();
    if(inserted.error)throw inserted.error;
    const validAssignees=assignees.filter(id=>TASK_PROFILES.some(p=>p.id===id));
    if(validAssignees.length){const assigned=await SB.from('task_assignees').insert(validAssignees.map(user_id=>({task_id:inserted.data.id,user_id,assigned_by:ACCESS_PROFILE.id})));if(assigned.error)throw assigned.error;}
    await cloudLoadTasks();
    return TASKS.find(t=>t.dbId===inserted.data.id);
  }
  const t={id:nextTaskId(),dept:d.dept,title:normSp(d.title)||'งานใหม่',creator:ROLE_META[ROLE].u,assignee:assignees[0],assignees,
    status:'todo',prio:d.prio||'mid',start:TODAY_ISO,due,spent:0,ontime:true,sla:d.sla||null,
    tags:d.tags||[],sop:sopForDept(d.dept),desc:normSp(d.desc),sub:[],_payload:{close_mode:d.closeMode==='auto_assignees'?'auto_assignees':'manual_creator',...(d.batchId?{assignment_batch_id:d.batchId,assignment_departments:d.departments||[d.dept]}:{})},log:[{who:ROLE_META[ROLE].u,txt:'สร้างงาน',time:'เมื่อสักครู่'}]};
  TASKS.unshift(t);
  logFeed('🆕','#eef2ff',`<b>${shortName(t.creator)}</b> สร้างงาน <b>${t.id}</b> ${t.title} · มอบ ${assignees.map(shortName).join(', ')}`);
  return t;
}
async function cloudUpdateTask(t,changes){if(!CLOUD||!t.dbId)return;const r=await SB.from('tasks').update(changes).eq('id',t.dbId).select('id').single();if(r.error)throw r.error;}
async function setTaskStatus(id,st){const t=TASKS.find(x=>x.id===id);if(!t||t.status===st)return;
  if(CLOUD&&!canProgressTaskUi(t)){toast('คุณไม่มีสิทธิ์อัปเดตงานนี้','info');return;}
  if(CLOUD&&(st==='done'||t.status==='done')&&!canCloseTaskUi(t)){toast('เฉพาะผู้มอบหมายงานคนนี้เท่านั้นที่ปิดหรือเปิดงานใหม่ได้','info');return;}
  if(st==='done'&&taskAutoCloses(t)){toast('งานนี้ตั้งปิดอัตโนมัติ · ระบบจะปิดเมื่อผู้รับทุกคนกดเสร็จสิ้น','info');return;}
  if(st==='done'&&!taskCompletionGate(t).ready){const g=taskCompletionGate(t);toast(`ปิดไม่ได้ · ผู้รับกดเสร็จสิ้น ${g.completed}/${g.total} คน`,'info');return;}
  const auditText='เปลี่ยนสถานะเป็น '+STATUS[st].t;
  try{if(CLOUD&&!canManageTaskUi(t)){const r=await SB.rpc('update_my_task_progress',{p_task:t.dbId,p_status:st});if(r.error)throw r.error;}else{const changes={status:st,closed_at:st==='done'?new Date().toISOString():null};if(st!=='done'&&t._payload?.auto_closed)changes.prototype_payload={...t._payload,auto_closed:false};await cloudUpdateTask(t,changes);}}catch(e){toast('อัปเดตสถานะไม่สำเร็จ · '+(e.message||e),'info');return;}
  if(CLOUD&&t.dbId){const audit=await SB.from('task_comments').insert({task_id:t.dbId,author_id:ACCESS_PROFILE.id,body:auditText});if(audit.error)console.warn('task status audit:',audit.error.message||audit.error);}
  t.status=st;(t.log=t.log||[]).unshift({who:me(),txt:auditText,time:'เมื่อสักครู่'});
  logFeed('🔄','#eef2ff',`<b>${shortName(me())}</b> เปลี่ยน <b>${id}</b> เป็น ${STATUS[st].t}`);
  toast('อัปเดต '+id+' → '+STATUS[st].t);refresh();openTask(id);}
function setAssignee(id,v){const t=TASKS.find(x=>x.id===id);t.assignee=v;
  toast('เปลี่ยนผู้รับผิดชอบเป็น '+shortName(v));refresh();openTask(id);}
async function setPrio(id,v){const t=TASKS.find(x=>x.id===id);try{await cloudUpdateTask(t,{priority:v});}catch(e){toast('ปรับความสำคัญไม่สำเร็จ · '+(e.message||e),'info');return;}t.prio=v;toast('ปรับความสำคัญเป็น '+PRIO[v].t);refresh();openTask(id);}
async function setDue(id,v){const t=TASKS.find(x=>x.id===id),due=normalizeTaskDateInput(v);if(!due){toast('กำหนดส่งไม่ถูกต้อง กรุณาใช้ปี ค.ศ. เช่น 2026','info');return;}const start=d2(due)<d2(t.start)?due:t.start;try{await cloudUpdateTask(t,{due_at:due+'T23:59:59+07:00',start_at:start?d2(start)+'T00:00:00+07:00':null});}catch(e){toast('เปลี่ยนกำหนดส่งไม่สำเร็จ · '+(e.message||e),'info');return;}t.due=due;t.start=start;t.ontime=!dashboardIsOverdue(t);toast('เปลี่ยนกำหนดส่งเป็น '+fmtDate(t.due));refresh();openTask(id);}
async function recordTaskTime(id,h){const t=TASKS.find(x=>x.id===id),hours=Math.round(Math.max(0,Number(h)||0)*10)/10;if(!hours){toast('กรุณาระบุเวลาที่ต้องการเพิ่ม','info');return;}
  if(CLOUD){if(!isMyTaskAssignee(t)){toast('ลงเวลาได้เฉพาะงานที่มอบหมายให้คุณ','info');return;}try{const r=await SB.from('time_entries').insert({task_id:t.dbId,user_id:ACCESS_PROFILE.id,minutes:Math.round(hours*60),note:'บันทึกผ่าน Company Hub'});if(r.error)throw r.error;}catch(e){toast('บันทึกเวลาไม่สำเร็จ · '+(e.message||e),'info');return;}}
  t.spent=Math.round(((t.spent||0)+hours)*10)/10;toast('บันทึกเวลา +'+hours+' ชม. (รวม '+t.spent+' ชม.)');refresh();openTask(id);}
function setSpent(id){return recordTaskTime(id,val('spent_'+id));}
function addSpent(id,h){return recordTaskTime(id,h);}
async function setSla(id){const t=TASKS.find(x=>x.id===id),sla={n:Math.max(1,parseInt(val('sla_n_'+id))||1),unit:val('sla_u_'+id)||'day'};try{await cloudUpdateTask(t,{sla_minutes:taskSlaMinutes(sla)});}catch(e){toast('บันทึก SLA ไม่สำเร็จ · '+(e.message||e),'info');return;}t.sla=sla;toast('บันทึกระยะเวลาดำเนินการ '+slaText(t));refresh();openTask(id);}
function taskPayload(t,extra={}){return {...(t._payload||{}),tags:t.tags||[],sop:t.sop||sopForDept(t.dept),sub:t.sub||[],...extra};}
async function saveTaskPayload(t,extra={}){if(CLOUD&&t.dbId){const payload=taskPayload(t,extra);await cloudUpdateTask(t,{prototype_payload:payload});t._payload=payload;}}
async function addSub(id){
  const name=val('subName').trim(),who=val('subWho');
  if(!name){toast('กรุณาระบุชื่องานย่อยก่อน','info');return;}
  const t=TASKS.find(x=>x.id===id);if(CLOUD&&!canManageTaskUi(t)){toast('เฉพาะหัวหน้าหรือผู้ดูแลเท่านั้นที่มอบงานย่อยได้','info');return;}t.sub.push({t:name,who,st:'todo'});
  try{await saveTaskPayload(t);}catch(e){t.sub.pop();toast('บันทึกงานย่อยไม่สำเร็จ · '+(e.message||e),'info');return;}
  logFeed('🔀','#eef2ff',`<b>${shortName(me())}</b> มอบงานย่อยใน <b>${id}</b> ให้ ${shortName(who)}`);
  toast('มอบงานต่อให้ '+shortName(who)+' แล้ว');refresh();openTask(id);}
async function toggleSub(id,i){const t=TASKS.find(x=>x.id===id),o=['todo','doing','review','done'];if(CLOUD&&!canManageTaskUi(t)){toast('เฉพาะหัวหน้าหรือผู้ดูแลเท่านั้นที่เปลี่ยนงานย่อยได้','info');return;}
  const before=t.sub[i].st;t.sub[i].st=o[(o.indexOf(t.sub[i].st)+1)%o.length];try{await saveTaskPayload(t);}catch(e){t.sub[i].st=before;toast('อัปเดตงานย่อยไม่สำเร็จ · '+(e.message||e),'info');return;}saveState();openTask(id);}
async function saveSolution(id){const t=TASKS.find(x=>x.id===id),sol=val('solIn').trim();
  if(!sol){toast('ยังไม่ได้กรอกวิธีแก้','info');return;}if(CLOUD&&t.dbId){try{if(canManageTaskUi(t)){const r=await SB.from('knowledge_articles').insert({source_task_id:t.dbId,department_code:t.dept,title:t.title,problem:t.desc||t.title,solution:sol,status:'review',created_by:ACCESS_PROFILE.id,prototype_payload:{tags:t.tags||[]}});if(r.error)throw r.error;await saveTaskPayload(t,{solution_proposal:sol});}else{const r=await SB.rpc('submit_my_task_solution',{p_task:t.dbId,p_solution:sol});if(r.error)throw r.error;}await cloudLoadKnowledge();}catch(e){toast('บันทึกวิธีแก้ไม่สำเร็จ · '+(e.message||e),'info');return;}}t.solution=sol;saveState();toast('บันทึกวิธีแก้เข้าคิวตรวจคลังความรู้แล้ว');openTask(id);}
async function closeTaskWithSolution(id){
  const t=TASKS.find(x=>x.id===id);if(!canCloseTaskUi(t)){toast('เฉพาะผู้มอบหมายงานคนนี้เท่านั้นที่ปิดงานได้','info');return;}if(taskAutoCloses(t)){toast('งานนี้ตั้งปิดอัตโนมัติ · รอผู้รับทุกคนกดเสร็จสิ้น','info');return;}const gate=taskCompletionGate(t);if(!gate.ready){toast(`ปิดไม่ได้ · ผู้รับกดเสร็จสิ้น ${gate.completed}/${gate.total} คน`,'info');return;}const sol=(val('solIn')||t.solution||'').trim(),before=t.status;t.status='done';
  if(CLOUD&&t.dbId){try{await cloudUpdateTask(t,{status:'done',closed_at:new Date().toISOString()});if(sol&&!t.solution){const r=await SB.from('knowledge_articles').insert({source_task_id:t.dbId,department_code:t.dept,title:t.title,problem:t.desc||t.title,solution:sol,status:'review',created_by:ACCESS_PROFILE.id,prototype_payload:{tags:t.tags||[]}});if(r.error)throw r.error;await cloudLoadKnowledge();}if(sol)await saveTaskPayload(t,{solution_proposal:sol});t.solution=sol;toast(sol?'ปิดงานแล้ว และส่งวิธีแก้เข้าคิวตรวจคลังความรู้':'ปิดงาน '+id+' แล้ว');closeModal();refresh();return;}catch(e){t.status=before;toast('ปิดงานไม่สำเร็จ · '+(e.message||e),'info');return;}}
  if(sol){t.solution=sol;const kbid='KB-'+String(KB.length+9).padStart(2,'0');
    KB.unshift({id:kbid,dept:t.dept,title:t.title.length>44?t.title.slice(0,44)+'…':t.title,problem:t.desc||t.title,solution:sol,from:t.id,tags:t.tags});
    logFeed('✅','#e6f7f1',`<b>${shortName(ROLE_META[ROLE].u)}</b> ปิดงาน <b>${id}</b> + บันทึก ${kbid} ลงคลังความรู้`);
    toast('ปิดงานแล้ว + สร้างบทความ '+kbid+' ในคลังความรู้');
  }else{logFeed('✅','#e6f7f1',`<b>${shortName(ROLE_META[ROLE].u)}</b> ปิดงาน <b>${id}</b>`);toast('ปิดงาน '+id+' แล้ว');}
  closeModal();refresh();}
async function addComment(id){const v=val('cmtIn').trim();if(!v)return;
  const t=TASKS.find(x=>x.id===id);if(CLOUD&&t.dbId){try{const r=await SB.from('task_comments').insert({task_id:t.dbId,author_id:ACCESS_PROFILE.id,body:v});if(r.error)throw r.error;}catch(e){toast('เพิ่มความคิดเห็นไม่สำเร็จ · '+(e.message||e),'info');return;}}
  (t.log=t.log||[]).unshift({who:ACCESS_PROFILE?.id||ROLE_META[ROLE].u,txt:v,time:'เมื่อสักครู่'});
  logFeed('💬','#eef2ff',`<b>${shortName(me())}</b> คอมเมนต์ใน <b>${id}</b>`);
  saveState();toast('เพิ่มความคิดเห็นแล้ว');openTask(id);}
function assigneeOptions(sel){return ASSIGNABLE.map(a=>`<option value="${a}" ${sel===a?'selected':''}>${shortName(a)}</option>`).join('');}
function deptOptions(sel){const allowed=CLOUD&&!canAdminAccess()?DEPTS.filter(d=>MANAGE_DEPTS.includes(d.code)):DEPTS;return allowed.map(d=>`<option value="${d.code}" ${sel===d.code?'selected':''}>${d.name}</option>`).join('');}

/* Announcements */
function openAnnForm(id=''){const a=id?ANN.find(x=>x.id===id):null;if(id&&!a)return;if(a&&!canManageAnnouncement(a)){toast('แก้ไขได้เฉพาะผู้สร้างหรือผู้ดูแลระบบ','info');return;}PICK=new Set(a?annAudienceIds(a):[]);PICK_QUERY='';PICK_DEPT='';PICK_POSITION='';PICK_MULTI_DEPTS=[];showModal(`<div class="modal-h"><div><h3>${sic('i-megaphone')} ${a?'แก้ไขประกาศ':'ประกาศ / สั่งการใหม่'}</h3><div class="muted" style="font-size:11.5px">เลือกผู้รับได้หลายคน / ทั้งกลุ่ม / ทั้งบริษัท</div></div><button class="x" onclick="closeModal()">×</button></div>
  <div class="pad">
    <div class="field"><label>หัวข้อ</label><input class="fin" id="annT" value="${esc(a?.title||'')}" placeholder="เช่น ปรับเป้าหมายทีมสัปดาห์นี้"></div>
    <div class="field"><label>รายละเอียด (พิมพ์หรือพูด)</label><textarea class="fin" id="annB" rows="3" placeholder="เนื้อหาประกาศ">${esc(a?.body||'')}</textarea>
      <button class="tbtn sm" style="margin-top:6px" onclick="voiceDictate('annB')">${sic('i-mic')} พูดใส่</button></div>
    <div class="two"><div class="field"><label>มีผลตั้งแต่</label><input type="date" class="fin" id="annFrom" value="${esc(a?.from||TODAY_ISO)}"></div>
      <div class="field"><label>ถึงวันที่ (เว้นว่าง = ไม่มีกำหนดสิ้นสุด)</label><input type="date" class="fin" id="annUntil" value="${esc(a?.until||'')}"></div></div>
    <label class="checkbox" style="margin-bottom:12px"><input type="checkbox" id="annPin" ${a?.pin?'checked':''}> 📌 ปักหมุดไว้ด้านบน</label>
    <div class="field"><label>ส่งถึง (เลือกกลุ่ม/หลายคน — ไม่เลือก = ทั้งบริษัท)</label><div id="pickerBox"></div></div>
    <button class="tbtn primary" onclick="postAnn('${a?.id||''}')">${sic('i-megaphone')} ${a?'บันทึกการแก้ไข':'โพสต์ & แจ้งเตือน'}</button></div>`);renderPicker();}
async function postAnn(editId=''){const t=normSp(val('annT')),editing=editId?ANN.find(x=>x.id===editId):null;
  if(!t){toast('กรุณาใส่หัวข้อประกาศ','info');return;}
  if(editId&&(!editing||!canManageAnnouncement(editing))){toast('แก้ไขได้เฉพาะผู้สร้างหรือผู้ดูแลระบบ','info');return;}
  const sel=[...PICK];const all=(!sel.length||sel.length>=ASSIGNABLE.length),targetIds=all?[...ASSIGNABLE]:sel;
  const audience=all?(canAdminAccess()?'ทั้งบริษัท':'ทุกคนในแผนกที่จัดการ'):'ผู้รับ '+targetIds.length+' คน';
  const from=val('annFrom')||TODAY_ISO,until=val('annUntil')||'';
  const payload={p_title:t,p_body:normSp(val('annB')),p_starts_on:from,p_ends_on:until||null,p_pinned:document.getElementById('annPin').checked,p_recipients:targetIds};
  if(CLOUD){try{const r=editing?await SB.rpc('update_announcement',{p_announcement:editing.dbId,...payload}):await SB.rpc('post_announcement',payload);if(r.error)throw r.error;await cloudLoadAnnouncements();}catch(e){toast((editing?'แก้ไข':'โพสต์')+'ประกาศไม่สำเร็จ · '+(e.message||e),'info');return;}}
  else if(editing){editing.history=editing.history||[];editing.history.unshift({no:editing.revision||1,who:me(),time:'เมื่อสักครู่',fields:['ข้อมูลประกาศ'],title:editing.title,body:editing.body,from:editing.from,until:editing.until,pin:editing.pin,audienceIds:[...(editing.audienceIds||[])]});Object.assign(editing,{pin:payload.p_pinned,title:t,body:payload.p_body,audience,from,until,audienceIds:targetIds,revision:(editing.revision||1)+1,updatedTime:'เมื่อสักครู่'});editing.acks=[];}
  else ANN.unshift({id:nextAnnId(),who:me(),pin:payload.p_pinned,title:t,body:payload.p_body,time:'เมื่อสักครู่',audience,from,until,audienceIds:targetIds,acks:[],comments:[]});
  logFeed(editing?'✏️':'📢','#eef2ff',`<b>${shortName(me())}</b> ${editing?'แก้ไข':'ประกาศ'}: ${esc(t)} → ${esc(audience)}`);
  closeModal();toast(editing?'บันทึกการแก้ไขแล้ว':'โพสต์ประกาศ & แจ้งเตือนถึง '+audience);go('ann');}
function confirmDeleteAnn(id){const a=ANN.find(x=>x.id===id);if(!a||!canManageAnnouncement(a)){toast('ลบได้เฉพาะผู้สร้างหรือผู้ดูแลระบบ','info');return;}showModal(`<div class="modal-h"><div><h3>ยืนยันลบประกาศ</h3><div class="muted" style="font-size:11.5px">การลบไม่สามารถย้อนกลับได้</div></div><button class="x" onclick="closeModal()">×</button></div><div class="pad"><div class="ai-note"><b>${esc(a.title)}</b><br>รายชื่อผู้รับ สถานะรับทราบ และความคิดเห็นของประกาศนี้จะถูกลบด้วย</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="tbtn" onclick="openAnn('${a.id}')">ยกเลิก</button><button class="tbtn danger" id="deleteAnnBtn" onclick="deleteAnn('${a.id}')">ลบประกาศ</button></div></div>`);}
async function deleteAnn(id){const a=ANN.find(x=>x.id===id);if(!a||!canManageAnnouncement(a)){toast('ลบได้เฉพาะผู้สร้างหรือผู้ดูแลระบบ','info');return;}const button=document.getElementById('deleteAnnBtn');if(button){button.disabled=true;button.textContent='กำลังลบ…';}if(CLOUD){try{const r=await SB.rpc('delete_announcement',{p_announcement:a.dbId});if(r.error)throw r.error;await cloudLoadAnnouncements();}catch(e){toast('ลบประกาศไม่สำเร็จ · '+(e.message||e),'info');if(button){button.disabled=false;button.textContent='ลบประกาศ';}return;}}else{const index=ANN.indexOf(a);if(index>=0)ANN.splice(index,1);}logFeed('🗑','#fff1f2',`<b>${shortName(me())}</b> ลบประกาศ: ${esc(a.title)}`);closeModal();toast('ลบประกาศแล้ว');go('ann');}

/* Export */
function downloadRows(rows,name){
  const esc=v=>{v=String(v==null?'':v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  const csv=rows.map(r=>r.map(esc).join(',')).join('\r\n');
  const blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8;'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();
  toast('ส่งออกไฟล์ '+name+' ('+(rows.length-1>0?rows.length-1:0)+' บรรทัด) แล้ว');}
function taskRows(list){const rows=[['รหัส','งาน','แผนก','ผู้รับผิดชอบ','ผู้สั่ง','สถานะ','ความสำคัญ','เริ่ม','กำหนดส่ง','เวลาที่ใช้(ชม.)','งานย่อย','แท็ก']];
  list.forEach(t=>rows.push([t.id,t.title,deptName(t.dept),assigneesOf(t).map(shortName).join(' | '),shortName(t.creator),STATUS[t.status].t,PRIO[t.prio].t,t.start,t.due,t.spent,(t.sub||[]).length,(t.tags||[]).join(' | ')]));return rows;}
function downloadCSV(list,name){downloadRows(taskRows(list),name);}
function reportDepts(){
  const allowed=visibleDepartmentCodes();
  if(REP_DEPT&&allowed.includes(REP_DEPT)){
    // มติที่ประชุม: Graphic Production ยังเป็นแผนกและ RLS แยกเหมือนเดิม
    // แต่เมื่อเลือกรายงาน Marketing ต้องรวมยอด Graphic ที่บัญชีนั้นมีสิทธิ์เห็นด้วย
    return REP_DEPT==='MKT'?['MKT','GRAPHIC'].filter(c=>allowed.includes(c)):[REP_DEPT];
  }
  if(REP_GROUP)return allowed.filter(c=>DEPT_GROUP[c]===REP_GROUP);
  return allowed;
}
function reportScope(){const d=reportDepts();return dashboardAllWork().filter(t=>d.includes(t.dept));}
function workOwner(t){return t._source==='graphic'?(t.assignee||'ยังไม่มอบหมาย'):assigneesOf(t).map(shortName).join(' | ');}
function reportActivityRows(depts=reportDepts()){return ACTIVITY_READY?ACTIVITY_ROWS.filter(r=>depts.includes(r.department_code)):[];}
function reportIssueRows(depts=reportDepts()){return PROBLEMS.filter(p=>p.dept&&depts.includes(p.dept));}
function reportActivityDone(row){return /เสร็จ|completed|done/i.test(String(row.status||''));}
function reportActivityNeedsFollowup(row){return !reportActivityDone(row)&&/รอ|ค้าง|เลื่อน|pending|waiting|block|ปัญหา/i.test(String(row.status||''));}
function reportIssueResolved(row){return /resolved|closed|ปิด|แก้แล้ว|เสร็จ/i.test(String(row.status||''));}
function reportDeptMetrics(code,scope=reportScope(),activities=reportActivityRows(),issues=reportIssueRows()){
  const work=scope.filter(t=>t.dept===code),activity=activities.filter(r=>r.department_code===code),problem=issues.filter(p=>p.dept===code);
  const workDone=work.filter(t=>t.status==='done'),activityDone=activity.filter(reportActivityDone),issueDone=problem.filter(reportIssueResolved);
  const workFollowup=work.filter(t=>t.status==='block'||dashboardIsOverdue(t)).length;
  const activityFollowup=activity.filter(reportActivityNeedsFollowup).length;
  const issueFollowup=problem.filter(p=>!reportIssueResolved(p)).length;
  const hours=activity.reduce((sum,row)=>sum+activityCountedDuration(row),0);
  return {code,work,activity,problem,total:work.length+activity.length+problem.length,completed:workDone.length+activityDone.length+issueDone.length,followup:workFollowup+activityFollowup+issueFollowup,hours,
    sources:[work.length&&`งาน ${nf(work.length)}`,activity.length&&`กิจกรรม ${nf(activity.length)}`,problem.length&&`ปัญหา ${nf(problem.length)}`].filter(Boolean)};
}
function openReportDepartment(code){
  if(code==='GRAPHIC'&&GRAPHIC_JOBS.length){GF.project='';GF.status='';go('graphic');return;}
  if(ACTIVITY_READY&&ACTIVITY_ROWS.some(r=>r.department_code===code)){ACTIVITY_FILTER.department=code;ACTIVITY_PAGE=1;go('activity');return;}
  if(PROBLEMS.some(p=>p.dept===code)){PF.project='';PF.cat='';PF.prio='';PF.status='';PF.q='';go('problems');return;}
  openDashboardDepartment(code);
}
function exportCurrent(){
  const base=VIEW==='myTasks'?myTasks():boardAllWork();
  const list=applyFilters(base);
  if(!list.length){toast('ไม่มีงานให้ส่งออก (ลองล้างตัวกรอง)','info');return;}
  downloadCSV(list,(VIEW==='myTasks'?'my-tasks':'tasks')+'-'+list.length+'.csv');}
function exportReportExcel(){
  const scope=reportScope(),activities=reportActivityRows(),issues=reportIssueRows();const rows=[];
  rows.push(['รายงานสรุป Company Hub']);rows.push(['ช่วง',{today:'วันนี้',week:'สัปดาห์นี้',month:'เดือนนี้',quarter:'ไตรมาสนี้'}[REP_PERIOD]]);rows.push(['จัดทำโดย',ACCESS_PROFILE?.display_name||ACCESS_PROFILE?.email||'']);rows.push([]);
  rows.push(['[ Scorecard รายแผนก ]']);
  rows.push(['แผนก','คะแนน KPI','รายการรวม','งาน Production','Daily Activity','ปัญหาหน้างาน','เสร็จ/ปิดแล้ว','ต้องติดตาม','ชั่วโมงที่นับได้','แหล่งข้อมูล']);
  reportDepts().forEach(c=>{const m=reportDeptMetrics(c,scope,activities,issues);
    rows.push([deptName(c),KPI[c]?deptScore(c)+'/100':'ยังไม่ตั้ง KPI',m.total,m.work.length,m.activity.length,m.problem.length,m.completed,m.followup,m.hours.toFixed(2),m.sources.join(' | ')||'ยังไม่มีข้อมูล']);});
  rows.push([]);rows.push(['[ รายการงานทั้งหมด รวม Graphic Production ]']);
  rows.push(['แหล่ง','รหัส','งาน','แผนก','ผู้รับผิดชอบ','สถานะ','ความสำคัญ','กำหนดส่ง']);
  scope.forEach(t=>rows.push([t._source==='graphic'?'Graphic Production':'Board',t._source==='graphic'?('G-'+t.jobNo):t.id,t.title,deptName(t.dept),workOwner(t),STATUS[t.status]?.t||t.status,PRIO[t.prio]?.t||t.prio,t.dueAt||t.due||'']));
  rows.push([]);rows.push(['[ Daily Activity ]']);rows.push(['วันที่','แผนก','พนักงาน','กิจกรรม','สถานะ','ชั่วโมง','ผลตรวจเวลา']);
  activities.forEach(a=>rows.push([a.activity_date,deptName(a.department_code),a.employee_name,a.activity,a.status,activityCountedDuration(a).toFixed(2),a.time_flag]));
  downloadRows(rows,'report-'+REP_PERIOD+'.csv');}
function printReport(){toast('เปิดหน้าต่างพิมพ์ / บันทึกเป็น PDF');setTimeout(()=>window.print(),200);}
function copyReportSummary(){const d=reportDepts(),work=reportScope(),activities=reportActivityRows(d),issues=reportIssueRows(d),graphic=work.filter(t=>t._source==='graphic');const text=`Company Hub: ${d.map(deptName).join(', ')} | งาน ${work.length} | Graphic ${graphic.length} | กิจกรรม ${activities.length} | ปัญหาหน้างาน ${issues.length}`;navigator.clipboard?.writeText(text).then(()=>toast('คัดลอกสรุปแล้ว')).catch(()=>toast('ไม่สามารถคัดลอกได้','info'));}

/* ===== Date filter helper ===== */
const d2=s=>s?(String(s).length===10?String(s):TODAY_ISO.slice(0,4)+'-'+s):'';

/* ===== Voice command (Web Speech API) ===== */
function speechOK(){return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;}
function makeRec(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;const r=new R();r.lang='th-TH';r.interimResults=false;r.maxAlternatives=1;return r;}
function voiceCommand(){
  if(!speechOK()){toast('เบราว์เซอร์นี้ไม่รองรับสั่งงานด้วยเสียง — แนะนำใช้ Google Chrome','info');return;}
  const r=makeRec(),btn=document.getElementById('micBtn');
  toast('🎤 กำลังฟัง... พูดคำสั่งได้เลย เช่น "สร้างงาน..." "ไปบอร์ด" "กรองแผนก" "ส่งออก"','info');
  btn.classList.add('listening');
  r.onresult=e=>interpretCommand(e.results[0][0].transcript);
  r.onerror=()=>toast('ไม่ได้ยินเสียง หรือยังไม่ได้อนุญาตไมโครโฟน','info');
  r.onend=()=>btn.classList.remove('listening');
  r.start();
}
function interpretCommand(txt){
  toast('🎙️ ได้ยิน: "'+txt+'"');const s=txt.toLowerCase();
  const dep=DEPTS.find(d=>s.includes(d.name.toLowerCase())||s.includes(d.code.toLowerCase()));
  if(/สร้างงาน|เพิ่มงาน|มอบงาน|สั่งงาน/.test(s)){openCompose();setTimeout(()=>{const el=document.getElementById('cmpIn');if(el){el.value=normSp(txt);aiCompose(isExecutiveRole()?'GRAPHIC':currentDept());}},150);return;}
  if(/ติดปัญหา|มีปัญหา|ค้าง/.test(s)){clearAllFilters();F.status='block';go('board');toast('กรองงานติดปัญหา');return;}
  if(/รอตรวจ|รออนุมัติ/.test(s)){clearAllFilters();F.status='review';go('board');toast('กรองงานรอตรวจ');return;}
  if(/รายงาน|สรุป/.test(s)){go('reports');return;}
  if(/ภาพรวม|แดชบอร์ด|หน้าแรก/.test(s)){go('dash');return;}
  if(/ไทม์ไลน์|ปฏิทิน|timeline/.test(s)){go('timeline');return;}
  if(/คลังความรู้|ความรู้|knowledge/.test(s)){go('kb');return;}
  if(/คู่มือ|sop|ขั้นตอน/.test(s)){go('sop');return;}
  if(/ประกาศ/.test(s)){go('ann');return;}
  if(/ถามข้อมูล|talk|วิเคราะห์/.test(s)){go('talk');return;}
  if(/ส่งออก|export|ดาวน์โหลด/.test(s)){go('board');setTimeout(exportCurrent,200);return;}
  if(dep&&/กรอง|แผนก|ดู/.test(s)){F.dept=dep.code;go('board');toast('กรองแผนก '+dep.name);return;}
  if(dep){F.dept=dep.code;go('board');toast('กรองแผนก '+dep.name);return;}
  F.q=txt;go('board');toast('ค้นหา: '+txt);
}
function voiceDictate(targetId){
  if(!speechOK()){toast('เบราว์เซอร์นี้ไม่รองรับเสียง — ใช้ Chrome','info');return;}
  const r=makeRec();toast('🎤 กำลังฟัง... พูดรายละเอียดงาน','info');
  r.onresult=e=>{const el=document.getElementById(targetId);if(el)el.value=(el.value?el.value+' ':'')+e.results[0][0].transcript;};
  r.start();
}

/* ===== ผู้รับผิดชอบหลายคน + กลุ่ม (People Picker) ===== */
const assigneesOf=t=>(t.assignees&&t.assignees.length)?t.assignees:[t.assignee];
function avStack(ids){return `<span style="display:inline-flex;vertical-align:middle">${ids.slice(0,4).map((id,i)=>`<span class="mini" style="background:${u(id).c};margin-left:${i?-8:0}px;border:2px solid #fff">${esc(u(id).s)}</span>`).join('')}${ids.length>4?`<span class="mini" style="background:#9aa7bd;margin-left:-8px;border:2px solid #fff">+${ids.length-4}</span>`:''}</span>`;}
let PICK=new Set();
let PICK_QUERY='';
let PICK_DEPT='';
let PICK_POSITION='';
let PICK_MULTI_DEPTS=[];
function assigneeProfile(id){return TASK_PROFILES.find(x=>x.id===id)||{};}
function assigneeDepartments(id){const p=assigneeProfile(id);return [...new Set((p.department_codes||[p.department_code]).filter(Boolean))];}
function assigneeInDepartmentScope(id){return !PICK_MULTI_DEPTS.length||assigneeDepartments(id).some(dept=>PICK_MULTI_DEPTS.includes(dept));}
function assigneePositionKey(id){
  const p=assigneeProfile(id);
  return typeof accessPersonLevel==='function'?accessPersonLevel(p):(['lead','exec','admin'].includes(p.role)?'lead':'staff');
}
function assigneePositionLabel(id){
  const type=assigneePositionKey(id);
  return type==='lead'?'หัวหน้า':'พนักงาน';
}
function assigneeDepartmentOptions(){
  const present=new Set(ASSIGNABLE.filter(assigneeInDepartmentScope).flatMap(assigneeDepartments));
  return DEPTS.filter(d=>present.has(d.code)).map(d=>`<option value="${esc(d.code)}" ${PICK_DEPT===d.code?'selected':''}>${esc(d.name)}</option>`).join('');
}
function assigneePositionOptions(){
  const seen=new Map();
  ASSIGNABLE.filter(id=>assigneeInDepartmentScope(id)&&(!PICK_DEPT||assigneeDepartments(id).includes(PICK_DEPT))).forEach(id=>seen.set(assigneePositionKey(id),assigneePositionLabel(id)));
  return [...seen.entries()].sort((a,b)=>a[1].localeCompare(b[1],'th')).map(([value,label])=>`<option value="${esc(value)}" ${PICK_POSITION===value?'selected':''}>${esc(label)}</option>`).join('');
}
function assigneeSearchText(id){
  const p=assigneeProfile(id),departments=assigneeDepartments(id);
  return [shortName(id),p.display_name,p.email,p.position_title,assigneePositionLabel(id),...departments,...departments.map(deptName)].filter(Boolean).join(' ').normalize('NFKC').toLowerCase();
}
function filterAssigneePicker(query=''){
  PICK_QUERY=String(query||'').normalize('NFKC').toLowerCase().trim();
  const rows=[...document.querySelectorAll('#pickerBox [data-assignee-search]')];let visible=0;
  rows.forEach(row=>{const departments=row.dataset.assigneeDepartments.split('|'),queryMatch=!PICK_QUERY||row.dataset.assigneeSearch.includes(PICK_QUERY),scopeMatch=!PICK_MULTI_DEPTS.length||departments.some(dept=>PICK_MULTI_DEPTS.includes(dept)),deptMatch=!PICK_DEPT||departments.includes(PICK_DEPT),positionMatch=!PICK_POSITION||row.dataset.assigneePosition===PICK_POSITION,show=scopeMatch&&queryMatch&&deptMatch&&positionMatch;row.hidden=!show;if(show)visible++;});
  const result=document.getElementById('pickerSearchResult');if(result)result.textContent=`แสดง ${visible} จาก ${rows.length} คน`;
  const empty=document.getElementById('pickerSearchEmpty');if(empty)empty.hidden=visible>0;
}
function setAssigneeDepartment(value){PICK_DEPT=value;PICK_POSITION='';renderPicker();}
function setAssigneePosition(value){PICK_POSITION=value;filterAssigneePicker(PICK_QUERY);}
function renderPicker(){
  const box=document.getElementById('pickerBox');if(!box)return;const sel=[...PICK];
  box.innerHTML=`
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
      <b style="font-weight:500;font-size:12.5px">เลือกแล้ว ${sel.length} คน</b>
      ${sel.length?avStack(sel):'<span class="muted" style="font-size:12px">ยังไม่เลือก</span>'}
      ${sel.length?`<button class="tbtn sm" style="margin-left:auto" onclick="PICK.clear();renderPicker()">ล้าง</button>`:''}</div>
    <div style="margin-bottom:6px">${GROUPS.map(g=>`<button class="chip" onclick="pickGroup('${g.id}')">＋ ${g.name} (${g.members.length})</button>`).join('')}<button class="chip" onclick="pickVisiblePeople()">＋ เลือกทั้งหมดตามตัวกรอง</button></div>
    <div style="display:flex;gap:6px;margin:6px 0 8px"><input class="fin" id="grpName" placeholder="ตั้งชื่อกลุ่มจากคนที่เลือก" style="flex:1;padding:6px 10px"><button class="tbtn sm" onclick="saveGroupFromPick()">${sic('i-save')} บันทึกกลุ่ม</button></div>
    <div class="assignee-filterbar">
      <label>1. แผนก<select class="fin" id="assigneeDepartment" onchange="setAssigneeDepartment(this.value)"><option value="">ทุกแผนก</option>${assigneeDepartmentOptions()}</select></label>
      <label>2. ประเภทผู้ใช้งาน<select class="fin" id="assigneePosition" onchange="setAssigneePosition(this.value)"><option value="">ทั้งหมด</option>${assigneePositionOptions()}</select></label>
    </div>
    <div class="assignee-search"><label for="assigneeSearch">3. ค้นหาชื่อหรืออีเมล</label><input class="fin" type="search" id="assigneeSearch" value="${esc(PICK_QUERY)}" placeholder="พิมพ์ชื่อหรืออีเมล" autocomplete="off" oninput="filterAssigneePicker(this.value)"><small id="pickerSearchResult"></small></div>
    <div class="assignee-person-grid">
      ${ASSIGNABLE.map(a=>{const departments=assigneeDepartments(a);return `<label class="checkbox assignee-person" data-assignee-id="${esc(a)}" data-assignee-search="${esc(assigneeSearchText(a))}" data-assignee-departments="${esc(departments.join('|'))}" data-assignee-position="${esc(assigneePositionKey(a))}" style="${PICK.has(a)?'background:var(--blue-50);border-color:var(--blue-400)':''}"><input type="checkbox" ${PICK.has(a)?'checked':''} onchange="pickToggle('${a}')"><span class="mini" style="background:${u(a).c}">${u(a).s}</span><span><b>${esc(shortName(a))}</b><small>${esc(assigneePositionLabel(a))} · ${esc(departments.map(deptName).join(', ')||'ยังไม่กำหนดแผนก')}</small></span></label>`;}).join('')}
    </div><div id="pickerSearchEmpty" class="muted" hidden style="padding:12px 0;text-align:center">ไม่พบรายชื่อตามคำค้น</div>`;
  filterAssigneePicker(PICK_QUERY);
}
function pickToggle(id){PICK.has(id)?PICK.delete(id):PICK.add(id);renderPicker();}
function pickGroup(gid){const g=groupById(gid),members=g.members.filter(id=>assigneeInDepartmentScope(id));members.forEach(m=>PICK.add(m));renderPicker();toast('เพิ่ม '+g.name+' ('+members.length+' คนตามแผนกที่เลือก)');}
function pickVisiblePeople(){const ids=[...document.querySelectorAll('#pickerBox [data-assignee-id]:not([hidden])')].map(row=>row.dataset.assigneeId);ids.forEach(id=>PICK.add(id));renderPicker();toast('เลือกเพิ่มตามตัวกรอง '+ids.length+' คน');}
function pickAllPeople(){pickVisiblePeople();}
function saveGroupFromPick(){if(PICK.size<2){toast('เลือกอย่างน้อย 2 คนเพื่อตั้งกลุ่ม','info');return;}const name=normSp(val('grpName'));if(!name){toast('กรุณาตั้งชื่อกลุ่ม','info');return;}GROUPS.push({id:'g'+GROUPS.length,name,dept:null,members:[...PICK]});saveState();renderPicker();toast('บันทึกกลุ่ม "'+name+'" ('+PICK.size+' คน) แล้ว');}
function openAssigneePicker(taskId){
  const t=TASKS.find(x=>x.id===taskId);PICK=new Set(assigneesOf(t));PICK_QUERY='';PICK_DEPT=t.dept||'';PICK_POSITION='';PICK_MULTI_DEPTS=t.dept?[t.dept]:[];
  showModal(`<div class="modal-h"><div><h3>เลือกผู้รับผิดชอบ</h3><div class="muted" style="font-size:11.5px">${t.id} · เลือกได้หลายคน หรือทั้งกลุ่ม</div></div><button class="x" onclick="openTask('${taskId}')">×</button></div>
    <div class="pad"><div id="pickerBox"></div><button class="tbtn primary" style="margin-top:12px" onclick="saveAssignees('${taskId}')">บันทึกผู้รับผิดชอบ</button></div>`);renderPicker();}
async function saveAssignees(id){const t=TASKS.find(x=>x.id===id);if(!PICK.size){toast('เลือกอย่างน้อย 1 คน','info');return;}
  const selected=[...PICK];if(CLOUD&&t.dbId){try{const current=new Set(assigneesOf(t)),toAdd=selected.filter(x=>!current.has(x)),toRemove=[...current].filter(x=>!selected.includes(x));if(toAdd.length){const added=await SB.from('task_assignees').insert(toAdd.map(user_id=>({task_id:t.dbId,user_id,assigned_by:ACCESS_PROFILE.id})));if(added.error)throw added.error;}if(toRemove.length){const removed=await SB.from('task_assignees').delete().eq('task_id',t.dbId).in('user_id',toRemove);if(removed.error)throw removed.error;}}catch(e){toast('บันทึกผู้รับผิดชอบไม่สำเร็จ · '+(e.message||e),'info');return;}}
  t.assignees=selected;t.assignee=t.assignees[0];
  logFeed('👥','#eef2ff',`<b>${shortName(me())}</b> ตั้งผู้รับผิดชอบ <b>${id}</b>: ${t.assignees.map(shortName).join(', ')}`);
  toast('บันทึกผู้รับผิดชอบ '+t.assignees.length+' คน');refresh();openTask(id);}

/* ===== AI วิเคราะห์คำสั่ง (เก่งขึ้น) ===== */
function addDays(n){const d=DFROM(TODAY_ISO);d.setDate(d.getDate()+n);return dateISO(d);}
function nextWeekday(target){const d=DFROM(TODAY_ISO);let diff=(target-d.getDay()+7)%7;if(diff===0)diff=7;d.setDate(d.getDate()+diff);return dateISO(d);}
function analyzeCommand(raw){
  const s=raw.toLowerCase();
  const dmap=[['GRAPHIC',/แบนเนอร์|ออกแบบ|กราฟิก|โลโก้|วิดีโอ|ภาพ|อาร์ต|โมชั่น/],['CRM',/โทร|ลูกค้า|retention|วินแบ็ก|win-?back|ดูแลลูกค้า|เติมเงิน/],['MKT',/คอนเทนต์|โพสต์|แคมเปญ|การตลาด|โฆษณา|engagement|โปรโมชั่น/],['FIN',/เบิก|โอน|การเงิน|สรุปเดือน|กระทบยอด|เงินสด/],['ADMIN',/แชท|ตอบลูกค้า|เคส|แอดมิน/],['QC',/ตรวจแชท|คุณภาพ|นายหน้า|บัญชีหน้าเว็บ|qc/]];
  let dept='GRAPHIC';for(const[c,re]of dmap){if(re.test(s)){dept=c;break;}}
  let prio='mid';if(/ด่วน|เร่ง|ทันที|วันนี้/.test(s))prio='high';else if(/ไม่เร่ง|เมื่อว่าง|ไม่รีบ/.test(s))prio='low';
  let due=addDays(5);const wd={'อาทิตย์':0,'จันทร์':1,'อังคาร':2,'พุธ':3,'พฤหัส':4,'ศุกร์':5,'เสาร์':6};const mIn=s.match(/ภายใน\s*(\d+)\s*วัน/);
  if(/วันนี้/.test(s))due=addDays(0);else if(/พรุ่งนี้/.test(s))due=addDays(1);else if(/มะรืน/.test(s))due=addDays(2);
  else if(/สัปดาห์หน้า/.test(s))due=addDays(7);else if(/สิ้นเดือน/.test(s)){const d=DFROM(TODAY_ISO);d.setMonth(d.getMonth()+1,0);due=dateISO(d);}else if(mIn)due=addDays(+mIn[1]);
  else{for(const k in wd){if(s.includes(k)){due=nextWeekday(wd[k]);break;}}}
  let title=normSp(raw.replace(/ส่ง\s*(วันนี้|พรุ่งนี้|มะรืน|สัปดาห์หน้า|สิ้นเดือน|ภายใน\s*\d+\s*วัน)/g,'').replace(/(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์)นี้?/g,'').replace(/ภายใน\s*\d+\s*วัน|ด่วนที่สุด|เร่งด่วน|ด่วน/g,''))||raw;
  const grp=GROUPS.find(g=>g.dept===dept);const members=CLOUD?TASK_PROFILES.filter(p=>(p.department_codes||[p.department_code]).includes(dept)).map(p=>p.id):(grp?grp.members:['a']);
  const load=id=>TASKS.filter(t=>assigneesOf(t).includes(id)&&t.status!=='done').length;
  const assignee=members.slice().sort((a,b)=>load(a)-load(b))[0]||ACCESS_PROFILE?.id||ASSIGNABLE[0]||'';
  const sop=SOPS.find(x=>x.dept===dept);const checklist=sop?sop.steps.slice(0,4):['ดำเนินการ','ตรวจสอบ','ส่งอนุมัติ'];
  const desc='ดำเนินการ "'+title+'" ตามมาตรฐานแผนก'+deptName(dept)+' พร้อมตรวจสอบความถูกต้องก่อนส่ง';
  const kb=KB.find(k=>k.dept===dept);
  const slaN=Math.max(1,Math.round((DFROM(due)-DFROM(TODAY_ISO))/86400000));
  return {title,dept,prio,due,assignee,checklist,desc,kb,sla:{n:slaN,unit:'day'}};
}


/* ============================================================
   SHELL
============================================================ */
function setRole(r){
  ROLE=r; F={q:'',source:'',dept:'',status:'',prio:'',assignee:'',period:'',dateFrom:'',dateTo:'',reportFrom:'',reportTo:'',group:'dept',sort:'due',dir:1};
  REP_GROUP='';REP_DEPT='';REP_MONTH='08';TRACK_GROUP='';TRACK_DEPT='';TRACK_LEVEL='';TRACK_MONTH='08';
  const m=ROLE_META[r], usr=u(m.u);
  sideAvatar.textContent=usr.s; topAvatar.textContent=usr.s;
  sideName.textContent=shortName(m.u); sideRole.textContent=m.label;
  buildNav(); go(m.home); updateBell();
  setTimeout(()=>showAckPopup(false),400);
}
/* ===== Navigation groups + Simple mode ===== */
const NAVGROUPS=[
 {label:'งาน', items:['dash','myTasks','board','graphic','timeline','problems','activity']},
 {label:'วัดผล & รายงาน', items:['kpi','reports','monthly']},
 {label:'องค์กร & ความรู้', items:['org','users','files','sop','kb','ann','talk']},
];
const ROLE_ALLOW={
 staff:['myTasks','board','graphic','problems','activity','org','files','sop','kb','ann','talk'],
 lead:['dash','myTasks','board','graphic','timeline','problems','activity','kpi','reports','monthly','org','files','sop','kb','ann','talk'],
 exec:['dash','myTasks','board','graphic','timeline','problems','activity','kpi','reports','monthly','org','users','files','sop','kb','ann','talk'],
};
const SIMPLE_ALLOW={
 staff:['myTasks','board','graphic','ann'],
 lead:['dash','myTasks','board','graphic','kpi','reports','ann'],
 exec:['dash','myTasks','board','graphic','kpi','reports','ann'],
};
let SIMPLE=false;
const MOBILE_NAV_QUERY='(max-width:960px)';
function isMobileNavigation(){return typeof window!=='undefined'&&window.matchMedia?.(MOBILE_NAV_QUERY).matches;}
function homeView(){
  const preferred=ROLE_META[ROLE]?.home||'dash',allow=(SIMPLE?SIMPLE_ALLOW:ROLE_ALLOW)[ROLE]||[];
  return allow.includes(preferred)?preferred:(allow.includes('dash')?'dash':(allow[0]||'board'));
}
function toggleSimple(){SIMPLE=!SIMPLE;try{localStorage.setItem('ch_simple',SIMPLE?'1':'0')}catch(e){}document.body.classList.toggle('simple',SIMPLE);
  go(homeView());
  toast(SIMPLE?'เปิดโหมดง่าย — แสดงเฉพาะเมนูหลัก':'แสดงทุกเมนูแล้ว');}
function buildNav(){
  const mobile=isMobileNavigation();
  // Mobile always exposes every view permitted for the signed-in role. A
  // remembered desktop "simple mode" must never make a required menu vanish.
  let allow=((SIMPLE&&!mobile)?SIMPLE_ALLOW:ROLE_ALLOW)[ROLE]||Object.keys(NAV);
  if(!canViewDept('GRAPHIC'))allow=allow.filter(k=>k!=='graphic');
  if(!CLOUD||!canAdminAccess())allow=allow.filter(k=>k!=='users');
  if(!['lead','admin'].includes(AUTH_DB_ROLE))allow=allow.filter(k=>k!=='devices');
  let html=mobile?'<div class="mobile-menu-note"><b>เมนูทั้งหมด</b><span>แสดงครบตามสิทธิ์บัญชีนี้</span></div>':`<button type="button" class="navitem simpletgl" onclick="toggleSimple()"><span class="ic">${sic(SIMPLE?'i-grid':'i-check')}</span>${SIMPLE?'โหมดครบ (ทุกเมนู)':'โหมดง่าย (เมนูหลัก)'}</button>`;
  if(SIMPLE&&!mobile)html+=`<button type="button" class="navitem ${VIEW===homeView()?'active':''}" onclick="navGo(homeView())"><span class="ic">${sic('i-dash')}</span>กลับหน้าแรก</button>`;
  NAVGROUPS.forEach(g=>{
    const its=g.items.filter(k=>allow.includes(k));
    if(!its.length)return;
    if(!SIMPLE||mobile) html+=`<div class="navgroup">${g.label}</div>`;
    html+=its.map(k=>{
      const badge=k==='myTasks'?`<span class="badge">${myTasks().filter(t=>t.status!=='done').length}</span>`:(k==='devices'&&typeof DEVICE_REQUESTS!=='undefined'&&DEVICE_REQUESTS.length?`<span class="badge">${DEVICE_REQUESTS.length}</span>`:'');
      return `<button type="button" class="navitem ${k===VIEW?'active':''}" data-view="${k}" onclick="navGo('${k}')"><span class="ic">${sic(NAV[k].ic)}</span>${NAV[k].t}${badge}</button>`;
    }).join('');
  });
  nav.innerHTML=html;
  const visibleCodes=new Set(visibleDepartmentCodes());
  const visibleDeptList=DEPTS.filter(d=>visibleCodes.has(d.code));
  deptLabel.style.display=visibleDeptList.length?'':'none';
  deptNav.innerHTML=visibleDeptList.map(d=>`<button type="button" class="navitem" style="padding:6px 12px" onclick="goBoardFiltered({dept:'${d.code}'})"><span class="ic" style="color:${d.color}">●</span>${d.name}</button>`).join('');
}
if(typeof window!=='undefined'&&window.matchMedia){
  const mobileNavMedia=window.matchMedia(MOBILE_NAV_QUERY);
  const rebuildMobileNavigation=()=>{if(document.getElementById('nav'))buildNav();};
  if(mobileNavMedia.addEventListener)mobileNavMedia.addEventListener('change',rebuildMobileNavigation);
  else if(mobileNavMedia.addListener)mobileNavMedia.addListener(rebuildMobileNavigation);
}
function go(v,arg){if(v==='tracker')v=homeView();main.classList.remove('graphic-board-view');VIEW=v;if(v==='board')BOARD_DEPT=arg||'';document.body.classList.remove('nav-open');buildNav();updateBell();window.scrollTo(0,0);RENDER[v](arg);if(typeof saveState==='function')saveState();}
function navGo(v){F={...F,q:'',source:v==='timeline'?'work':'',dept:'',status:'',prio:'',assignee:'',period:'',dateFrom:'',dateTo:'',reportFrom:'',reportTo:''};go(v);}
function myTasks(){const m=ROLE_META[ROLE].u;if(isExecutiveRole())return TASKS;return TASKS.filter(t=>assigneesOf(t).includes(m)||t.creator===m);}
function crumb(...parts){return `<div class="crumb">${parts.map((p,i)=>i===parts.length-1?`<b>${p}</b>`:p).join(' / ')}</div>`;}

/* ============================================================
   CHART HELPERS
============================================================ */
function donut(data,total,centerLabel){
  const R=54,C=2*Math.PI*R;let off=0;const segs=data.filter(d=>d.value>0).map(d=>{
    const frac=d.value/(total||1),len=frac*C,s=`<circle r="${R}" cx="70" cy="70" fill="none" stroke="${d.color}" stroke-width="20" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`;off+=len;return s;}).join('');
  return `<svg width="140" height="140" viewBox="0 0 140 140">${segs}
    <text x="70" y="66" text-anchor="middle" font-size="26" font-weight="600" fill="#182338">${total}</text>
    <text x="70" y="86" text-anchor="middle" font-size="11" fill="#67769a">${centerLabel}</text></svg>`;
}
function goBoardFiltered(o={}){F={...F,q:'',source:'',dept:'',status:'',prio:'',assignee:'',period:'',dateFrom:'',dateTo:'',reportFrom:'',reportTo:''};Object.assign(F,o);go('board');}
function hbars(rows,unit=''){const max=Math.max(...rows.map(r=>r.v),1);
  return rows.map(r=>`<div class="hbar${r.click?' hlink':''}" ${r.click?`onclick="${r.click}" title="ดูรายละเอียด"`:''}><span style="display:flex;align-items:center;gap:6px">${r.dot?`<span class="dot" style="background:${r.dot}"></span>`:''}${r.label}</span>
    <span class="track"><i style="width:${Math.max(r.v/max*100,2)}%;${r.color?`background:${r.color}`:''}"></i></span>
    <span class="num">${nf(r.v)}${unit}</span></div>`).join('');
}
function sparkline(pts,w=260,h=64){
  const max=Math.max(...pts),min=Math.min(...pts)-2,rng=(max-min)||1;
  const step=w/(pts.length-1);
  const xy=pts.map((p,i)=>[i*step,h-((p-min)/rng)*(h-10)-5]);
  const line=xy.map((c,i)=>(i?'L':'M')+c[0].toFixed(1)+' '+c[1].toFixed(1)).join(' ');
  const area=line+` L${w} ${h} L0 ${h} Z`;
  const dots=xy.map(c=>`<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="3.5" fill="#2158c8"/>`).join('');
  return `<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2158c8" stop-opacity=".18"/><stop offset="1" stop-color="#2158c8" stop-opacity="0"/></linearGradient></defs>
    <path d="${area}" fill="url(#g)"/><path d="${line}" fill="none" stroke="#2158c8" stroke-width="2"/>${dots}</svg>`;
}
function statusCounts(list){const c={todo:0,doing:0,review:0,block:0,done:0};list.forEach(t=>c[t.status]++);return c;}
function statusDonutBlock(list,dashboard=false){
  const c=statusCounts(list),total=list.length;
  const data=Object.keys(c).map(k=>({key:k,label:STATUS[k].t,value:c[k],color:STATUS[k].c}));
  return `<div class="donut-wrap">${donut(data,total,'งานทั้งหมด')}
    <div style="flex:1;min-width:150px">${data.map(d=>`<div class="legrow" onclick="${dashboard?`openDashboardStatus('${d.key}')`:`goBoardFiltered({status:'${d.key}'})`}" title="ดูงานสถานะนี้" style="display:flex;align-items:center;gap:8px;font-size:12.5px">
      <span class="dot" style="background:${d.color}"></span><span style="flex:1">${d.label}</span><b>${d.value}</b>
      <span class="muted" style="width:38px;text-align:right">${total?Math.round(d.value/total*100):0}%</span></div>`).join('')}</div></div>`;
}

/* ============================================================
   FILTER SYSTEM
============================================================ */
function boardLatestValue(t){
  const source=t?.sourceRow||{};
  const values=[t?.createdAt,t?.updatedAt,t?.startAt,source.created_at,source.updated_at,source.activity_date,source.date,t?.start,t?.due];
  for(const value of values){
    if(!value)continue;
    const raw=String(value).trim(),iso=/^\d{2}-\d{2}$/.test(raw)?String(TODAY_ISO).slice(0,4)+'-'+raw:raw;
    const time=Date.parse(iso);
    if(Number.isFinite(time))return time;
  }
  return 0;
}
function applyFilters(list){
  let r=list.filter(t=>{
    if(F.q){
      const q=F.q.toLowerCase();
      const hay=[t.title,t.id,t.sourceId,t.desc,t.creator,deptName(t.dept),...(t.tags||[]),...assigneesOf(t).map(shortName)].filter(Boolean).join(' ').toLowerCase();
      if(!hay.includes(q))return false;
    }
    if(F.source==='work'&&!['task','graphic'].includes(t._source))return false;
    if(F.source&&F.source!=='work'&&t._source!==F.source)return false;
    if(F.dept&&t.dept!==F.dept)return false;
    if(F.status&&t.status!==F.status)return false;
    if(F.prio&&t.prio!==F.prio)return false;
    if(F.assignee&&t.assignee!==F.assignee)return false;
    if(F.period==='today'&&d2(t.due)!==TODAY_ISO)return false;
    if(F.period==='overdue'&&!dashboardIsOverdue(t))return false;
    if(F.period==='active'&&t.status==='done')return false;
    if(F.period==='missingDue'&&(t._deadline===false||t.status==='done'||dashboardDueAt(t)))return false;
    if(F.reportFrom&&!integrityInRange(integrityWorkDate(t),{from:F.reportFrom,to:F.reportTo}))return false;
    if(F.dateFrom&&d2(t.due)<F.dateFrom)return false;
    if(F.dateTo&&d2(t.start)>F.dateTo)return false;
    return true;
  });
  const key=F.sort;
  r.sort((a,b)=>{let x,y;
    if(key==='latest'){x=boardLatestValue(a);y=boardLatestValue(b);}
    else if(key==='prio'){const o={high:0,mid:1,low:2};x=o[a.prio];y=o[b.prio];}
    else if(key==='status'){const o=Object.keys(STATUS);x=o.indexOf(a.status);y=o.indexOf(b.status);}
    else if(key==='spent'){x=a.spent;y=b.spent;}
    else {x=a[key];y=b[key];}
    const compared=(x>y?1:x<y?-1:0)*F.dir;
    if(compared)return compared;
    return String(a.sourceId||a.id||'').localeCompare(String(b.sourceId||b.id||''),undefined,{numeric:true})*F.dir;
  });
  return r;
}
function activeFilterChips(){
  const chips=[];
  const add=(k,label,val)=>chips.push(`<button class="fchip"><b>${label}:</b> ${val} <span class="rm" onclick="clearFilter('${k}')">✕</span></button>`);
  if(F.q)add('q','ค้นหา',F.q);
  if(F.source)add('source','ประเภท',F.source==='work'?'งานตามกำหนด':boardSourceLabel({_source:F.source}));
  if(F.dept)add('dept','แผนก',deptName(F.dept));
  if(F.status)add('status','สถานะ',STATUS[F.status].t);
  if(F.prio)add('prio','ความสำคัญ',PRIO[F.prio].t);
  if(F.assignee)add('assignee','ผู้รับผิดชอบ',shortName(F.assignee));
  if(F.period)add('period','ช่วง',{today:'วันนี้',overdue:'เกินกำหนด',active:'ที่ยังไม่เสร็จ'}[F.period]);
  if(F.dateFrom)add('dateFrom','ตั้งแต่',fmtDate(F.dateFrom));
  if(F.dateTo)add('dateTo','ถึง',fmtDate(F.dateTo));
  if(!chips.length)return '';
  return `<div class="chips">${chips.join('')}<button class="fchip" style="background:#fde7ea;color:#b01a30" onclick="clearAllFilters()">ล้างทั้งหมด</button></div>`;
}
function setF(k,v){F[k]=v;RENDER[VIEW](BOARD_DEPT);}
function setBoardSort(value){F.sort=value;F.dir=value==='latest'?-1:1;RENDER[VIEW](BOARD_DEPT);}
function clearFilter(k){F[k]='';RENDER[VIEW](BOARD_DEPT);}
function clearAllFilters(){F={...F,q:'',source:VIEW==='timeline'?'work':'',dept:'',status:'',prio:'',assignee:'',period:'',dateFrom:'',dateTo:'',reportFrom:'',reportTo:''};RENDER[VIEW](BOARD_DEPT);}
function toggleSort(k){if(F.sort===k)F.dir*=-1;else{F.sort=k;F.dir=1;}RENDER[VIEW](BOARD_DEPT);}
function filterBarLite(ph){
  const opt=(cur,v,txt)=>`<option value="${v}" ${cur===v?'selected':''}>${txt}</option>`;
  return `<div class="filterbar">
    <div class="fsearch"><input placeholder="${ph||'ค้นหา'}" value="${F.q}" oninput="F.q=this.value;clearTimeout(window._t);window._t=setTimeout(()=>RENDER[VIEW](),250)"></div>
    <div class="fsel"><label>แผนก</label><select onchange="setF('dept',this.value)">${opt(F.dept,'','ทั้งหมด')}${DEPTS.map(d=>opt(F.dept,d.code,d.name)).join('')}</select></div>
    ${(F.q||F.dept)?`<button class="tbtn sm" onclick="clearAllFilters()">ล้างตัวกรอง</button>`:''}
  </div>`;
}

function filterBar(lockDept){
  const assignees=[...new Set((VIEW==='myTasks'?myTasks():boardAllWork()).map(t=>t.assignee).filter(Boolean))];
  const opt=(cur,val,txt)=>`<option value="${esc(val)}" ${cur===val?'selected':''}>${esc(txt)}</option>`;
  return `<div class="filterbar">
    <div class="fsearch"><input placeholder="ค้นหางาน / รหัส / แท็ก" value="${F.q}" oninput="F.q=this.value;clearTimeout(window._t);window._t=setTimeout(()=>RENDER[VIEW](BOARD_DEPT),250)"></div>
    <div class="fsel"><label>ประเภทข้อมูล</label><select onchange="setF('source',this.value)">${opt(F.source,'','ทั้งหมด')}${opt(F.source,'work','งานตามกำหนด')}${opt(F.source,'graphic','Graphic Production')}${opt(F.source,'task','งานที่มอบหมาย')}${opt(F.source,'issue','ศูนย์ปัญหา')}${opt(F.source,'activity','บันทึกกิจกรรม')}</select></div>
    ${lockDept?'':`<div class="fsel"><label>แผนก</label><select onchange="setF('dept',this.value)">${opt(F.dept,'','ทั้งหมด')}${DEPTS.map(d=>opt(F.dept,d.code,d.name)).join('')}</select></div>`}
    <div class="fsel"><label>สถานะ</label><select onchange="setF('status',this.value)">${opt(F.status,'','ทั้งหมด')}${Object.keys(STATUS).map(s=>opt(F.status,s,STATUS[s].t)).join('')}</select></div>
    <div class="fsel"><label>ความสำคัญ</label><select onchange="setF('prio',this.value)">${opt(F.prio,'','ทั้งหมด')}${Object.keys(PRIO).map(p=>opt(F.prio,p,PRIO[p].t)).join('')}</select></div>
    <div class="fsel"><label>ผู้รับผิดชอบ</label><select onchange="setF('assignee',this.value)">${opt(F.assignee,'','ทุกคน')}${assignees.map(a=>opt(F.assignee,a,shortName(a))).join('')}</select></div>
    <div class="fsel"><label>ช่วง</label><select onchange="setF('period',this.value)">${opt(F.period,'','ทั้งหมด')}${opt(F.period,'today','วันนี้')}${opt(F.period,'active','ยังไม่เสร็จ')}${opt(F.period,'overdue','เกินกำหนด')}</select></div>
    <div class="fsel fsel-date"><label>วันที่เริ่ม</label><input type="date" class="fdate" value="${F.dateFrom}" onchange="F.dateFrom=this.value;RENDER[VIEW](BOARD_DEPT)"></div>
    <div class="fsel fsel-date"><label>วันที่สิ้นสุด</label><input type="date" class="fdate" value="${F.dateTo}" onchange="F.dateTo=this.value;RENDER[VIEW](BOARD_DEPT)"></div>
    <button class="tbtn sm" onclick="exportCurrent()">${sic('i-export')} ส่งออก</button>
    <div class="fdiv"></div>
    <div class="fsel"><label>จัดกลุ่ม</label><select onchange="setF('group',this.value)">${opt(F.group,'dept','ตามแผนก')}${opt(F.group,'status','ตามสถานะ')}${opt(F.group,'assignee','ตามผู้รับผิดชอบ')}${opt(F.group,'none','ไม่จัดกลุ่ม')}</select></div>
    <div class="fsel"><label>เรียง</label><select onchange="setBoardSort(this.value)">${opt(F.sort,'latest','งานล่าสุด')}${opt(F.sort,'due','กำหนดส่ง')}${opt(F.sort,'start','วันเริ่ม')}${opt(F.sort,'prio','ความสำคัญ')}${opt(F.sort,'status','สถานะ')}${opt(F.sort,'spent','เวลาที่ใช้')}</select></div>
    <button class="tbtn sm" onclick="F.dir*=-1;RENDER[VIEW](BOARD_DEPT)">${F.dir>0?'▲':'▼'}</button>
  </div>`;
}

function boardDateSummary(list){
  const iso=v=>{const s=String(v||'').slice(0,10),y=String(TODAY_ISO||'').slice(0,4)||String(new Date().getFullYear());return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:/^\d{2}-\d{2}$/.test(s)?`${y}-${s}`:'';};
  const dates=list.flatMap(t=>[iso(t.start),iso(t.due)]).filter(Boolean).sort();
  const from=F.dateFrom||dates[0]||'',to=F.dateTo||dates[dates.length-1]||'';
  const text=from||to?`${from?fmtDate(from,true):'วันแรก'} – ${to?fmtDate(to,true):'วันล่าสุด'}`:'ยังไม่มีวันที่ในรายการ';
  const mode=F.dateFrom||F.dateTo?'ช่วงวันที่ที่เลือก':'ช่วงวันที่ของรายการที่แสดง';
  return `<div class="board-date-summary" role="status"><span>${sic('i-calendar')} ${mode}</span><strong>${esc(text)}</strong><small>วันเริ่มและวันส่งแสดงแยกในตารางด้านล่าง</small></div>`;
}

