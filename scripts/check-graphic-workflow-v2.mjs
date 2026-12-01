import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {Window} from 'happy-dom';

const source=fs.readFileSync(new URL('../prototype/graphic-production-v2.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../prototype/index.html',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../supabase/migrations/202610230042_graphic_personal_workflow.sql',import.meta.url),'utf8');

new vm.Script(source,{filename:'graphic-production-v2.js'});
assert.match(source,/GF\.scope=GF\.scope\|\|''/,'graphic filter state includes personal scope');
assert.match(html,/graphic-production-v2\.js\?v=[^"']+/,'production page loads the workflow enhancement');
assert.match(html,/department-workflows\.css\?v=[^"']+/,'production page loads the compact Trello-style board');
assert.match(source,/gp-filter-drawer/,'advanced filters are tucked into a compact drawer');
assert.match(source,/main\.classList\.toggle\('graphic-board-view',GF\.tab==='board'\)/,'board mode activates compact board styles');
assert.match(source,/งานของฉัน/);
assert.match(source,/งานทั้งหมดในทีม/);
assert.match(source,/accept="image\/jpeg,image\/png,image\/webp,image\/gif"/);
assert.match(source,/deleteGraphicFile/);
assert.match(source,/saveGraphicFileEdit/);
assert.match(source,/deleteGraphicCheck/);
assert.match(source,/saveGraphicCheckEdit/);
assert.match(source,/confirmDeleteGraphicJob/,'graphic managers receive a guarded card deletion flow');
assert.match(source,/function canDeleteJob\(job\).*canEditJob\(job\)/s,'card deletion follows creator, assignee and manager edit scope');
assert.match(source,/gp-delete-job-button[^`]+ลบการ์ดงาน/,'card detail header has an explicit delete button distinct from close');
assert.match(source,/closeButton\.title='ปิดหน้าต่าง'/,'the X control is explicitly labelled as close only');
assert.match(source,/type='final'/,'new delivery links are always Final');
assert.match(source,/GF\.freshness=GF\.freshness\|\|'current'/,'current work is the default graphic view');
assert.match(source,/งานปัจจุบันและเพิ่งเสร็จ/,'the current-work filter explains that recent completions remain visible');
assert.match(source,/เสร็จเกิน 30 วัน/,'older completed work has a clear history filter');
assert.match(source,/jobFreshness\(job\)!=='stale'/,'stale open imports are excluded from dashboard totals');
assert.match(source,/updateGraphicAssignees/);
assert.match(source,/gpFilterAssigneeSelect/,'graphic assignment includes name/email search');
assert.match(source,/placeholder="พิมพ์ชื่อหรืออีเมล"/,'graphic assignment search is visible');
assert.match(source,/gpAssigneeMultiControl/,'graphic briefs use the shared multi-assignee pattern');
assert.match(source,/assignee_profile_ids/,'all selected graphic assignees are persisted with the job');
assert.match(source,/gpJobAssigneeIds\(job\)\.includes\(id\)/,'each selected assignee sees the card in personal scope');
assert.match(source,/graphicPreviewFallback/,'failed legacy previews remain visible with a source-file fallback');
assert.match(source,/brief=gpNormalizeBriefInput\(val\('gbBrief'\)\)/,'graphic brief save preserves entered line breaks');
assert.match(source,/function gpNormalizeBriefInput\(value\).*replace\(\/\\r\\n\?\/g,'\\n'\)/,'brief line endings are normalized without collapsing newlines');
assert.match(source,/briefValue\.innerHTML=gpBriefHtml\(job\.brief\)/,'graphic detail preserves line breaks while rendering safe links');
assert.match(source,/text\.replace\(\/\\s\+\(\?=\(\?:\\d\+\[\.\)\]\|\[-•\]\)/,'legacy numbered lists are restored conservatively for display');
assert.match(html,/graphic-production-v2\.js\?v=20261201-graphic-final-activity-1/,'graphic filter release is cache-busted');
assert.match(html,/core-app-views\.js\?v=20261201-graphic-final-activity-1/,'shared graphic filter is cache-busted');
assert.match(html,/department-workflows\.css\?v=20261122-graphic-font-desktop-1/,'desktop graphic typography release is cache-busted');
const shell=fs.readFileSync(new URL('../prototype/core-app-shell.js',import.meta.url),'utf8');
const entryWizard=fs.readFileSync(new URL('../prototype/entry-wizard.js',import.meta.url),'utf8');
assert.match(shell,/task_assignees'\)\.insert\(validAssignees\.map/,'general tasks persist multiple assignees for every department');
assert.match(entryWizard,/ผู้รับผิดชอบ \*/,'general task wizard exposes the shared multi-assignee picker');
const views=fs.readFileSync(new URL('../prototype/core-app-views.js',import.meta.url),'utf8');
assert.match(views,/remove=canManageGraphic\(\)\?`<button[^`]+gp-card-delete[^`]+confirmDeleteGraphicJob/s,'manager delete control is available on every rendered card regardless of status');
assert.match(views,/function gpMoveCardOrder/,'manual card movement is available');
assert.match(views,/วันที่สร้าง · ล่าสุดก่อน/,'created-date sorting is available');
assert.match(views,/วันที่แก้ไข · ล่าสุดก่อน/,'updated-date sorting is available');
assert.match(views,/function gpLate\(j\).*\['done','review'\]\.includes\(j\.status\)/,'submitted review cards are excluded from overdue calculations');
assert.match(views,/gp-card-due \$\{submitted\?'is-submitted':late\?'is-late':''\}/,'review and overdue cards use distinct highlighted states');
assert.match(views,/submitted\?'ส่งงานแล้ว'/,'review cards explain that work was submitted');
assert.match(views,/submitted\?'รอตรวจ'/,'review cards show the pending-review state instead of overdue');
const completionGuard=views.slice(views.indexOf('function graphicCompletionMissing'),views.indexOf('async function moveGraphicJob'));
assert.doesNotMatch(completionGuard,/แนบลิงก์ไฟล์ Final|file_type==='final'/,'moving legacy cards to done does not require a Final link');
assert.match(completionGuard,/ทำ Checklist ให้ครบ/,'checklist completion remains enforced');
assert.match(views,/สร้างการ์ด/,'created date has a distinct label');
assert.match(views,/แก้ไขล่าสุด/,'latest edited date has a distinct label');
const briefHelpers=source.slice(source.indexOf('function gpNormalizeBriefInput'),source.indexOf('function gpJobAssignedToProfile'));
const briefContext={};vm.createContext(briefContext);vm.runInContext(`${briefHelpers};result=[gpNormalizeBriefInput('1.\\r\\n2.\\r\\n3.'),gpBriefText('1. 2. 3.'),gpBriefText('Version 1. 2. stays')];`,briefContext);
assert.deepEqual(Array.from(briefContext.result),['1.\n2.\n3.','1.\n2.\n3.','Version 1. 2. stays'],'entered line breaks and conservative legacy list formatting behave as expected');
assert.match(source,/gpImageFile/,'uploaded Company Hub images can become board covers');
assert.match(source,/gpImageLike/,'legacy image attachments without preview_url can still become previews');
for(const token of ['openGraphicPreview','graphicPreviewStep','graphicPreviewGo','closeGraphicPreview','gp-lightbox-dialog','gpFileKind','gpGooglePreviewUrl','downloadGraphicFile','view.officeapps.live.com/op/embed.aspx'])assert.ok(source.includes(token),`missing in-page file preview behavior ${token}`);
for(const token of ['gpBriefHtml','gp-brief-link','target="_blank"','noopener noreferrer'])assert.ok(source.includes(token),`missing safe clickable brief link behavior ${token}`);
assert.match(source,/briefValue\.innerHTML=gpBriefHtml\(job\.brief\)/,'graphic brief renders sanitized clickable links');
assert.match(source,/signedFileUrl\(file,false\)/,'file preview must request an inline signed URL without forced download');
assert.match(source,/if\(gpPreviewable\(file\)\)return openGraphicPreview\(id\)/,'previewable file open action must use the in-page preview');
const workflowCss=fs.readFileSync(new URL('../prototype/department-workflows.css',import.meta.url),'utf8');
for(const token of ['.gp-lightbox','.gp-lightbox-stage','.gp-lightbox-nav','.gp-document-preview','.gp-lightbox-stage iframe','@media(max-width:700px)'])assert.ok(workflowCss.includes(token),`missing responsive file preview style ${token}`);
for(const token of ['.gp-card-due','.gp-card-due.is-late','.gp-card-due.is-submitted','.gp-card-dates>span','font-size:15px','minmax(300px,320px)'])assert.ok(workflowCss.includes(token),`missing desktop card readability style ${token}`);
for(const token of ['@media(min-width:901px)','font-size:18px','font-size:16px','minmax(340px,360px)'])assert.ok(workflowCss.includes(token),`missing enlarged desktop graphic typography ${token}`);
assert.match(source,/queueMicrotask\(hydratePrivatePreviews\)/,'private board images receive signed preview URLs after render');
assert.doesNotMatch(source,/catch\{img\.remove\(\);?\}/,'private preview errors are not silently removed');
assert.doesNotMatch(source,/<option value="working">/,'new links no longer offer unfinished working files');
assert.doesNotMatch(source,/id="geFileType"/,'editing a delivery link cannot change its type');
assert.match(fs.readFileSync(new URL('../prototype/core-app-shell.js',import.meta.url),'utf8'),/function homeView\(\)/,'simple mode has a stable role-aware home');
assert.match(fs.readFileSync(new URL('../prototype/core-app-shell.js',import.meta.url),'utf8'),/กลับหน้าแรก/,'simple navigation exposes an explicit home action');
assert.match(migration,/create or replace function public\.can_edit_graphic_job/);
assert.match(migration,/graphic_job_members/,'linked Trello members are valid editors');
assert.match(migration,/graphic-job-files/,'private image bucket is provisioned');
const deleteMigration=fs.readFileSync(new URL('../supabase/migrations/202611140061_graphic_job_editor_delete.sql',import.meta.url),'utf8');
assert.match(deleteMigration,/using \(public\.can_edit_graphic_job\(id\)\)/,'database deletion policy permits only card editors');
assert.match(migration,/not exists\(select 1 from public\.profiles p where p\.id=m\.linked_profile_id and p\.active\)/,'inactive profile links are cleared');

console.log('PASS Graphic Production personal scope, account ownership, checklist permissions, private brief images and editable delivery links');

const document=new Window().document;
document.body.innerHTML='<div id="files"><p>ไฟล์งาน</p>'+['Reference','A1','B1','A2','Old','Other department','Missing profile','C1'].map(name=>`<div class="gp-file-row"><a href="https://example.com/${name}">${name}</a></div>`).join('')+'<input id="add-link"></div>';
const rows=[...document.querySelectorAll('.gp-file-row')];
const files=[
  {file_type:'reference',created_by:'a'}, {file_type:'final',created_by:'a'},
  {file_type:'final',created_by:'b'}, {file_type:'final',created_by:'a'},
  {file_type:'final',created_by:null}, {file_type:'final',created_by:'other'},
  {file_type:'final',created_by:'missing'},
  {file_type:'final',created_by:'c'},
];
const groupHelper=source.slice(source.indexOf('  function groupGraphicFinalFiles('),source.indexOf('  function enhanceJobModal('));
const context=vm.createContext({document,rows,files,USERS:{other:{n:'Other User'}},gpProfileName:id=>({a:'Alex',b:'Bee',c:'Alex'})[id]||''});
vm.runInContext(groupHelper+';groupGraphicFinalFiles(rows,files);',context);
assert.deepEqual([...document.querySelectorAll('.gp-final-group')].map(group=>[
  group.querySelector('h5').textContent,[...group.querySelectorAll('a')].map(link=>link.textContent),
]),[['ส่งโดย Alex',['A1','A2']],['ส่งโดย Bee',['B1']],['ไม่ระบุผู้ส่ง',['Old']],['ส่งโดย Other User',['Other department']],['ไม่พบชื่อบัญชีผู้ส่ง',['Missing profile']],['ส่งโดย Alex',['C1']]]);
assert.equal(rows[0].parentElement.id,'files','references remain outside submission groups');
assert.equal(rows[3].querySelector('a').href,'https://example.com/A2','moving a row preserves its link');
assert.equal(document.querySelector('.gp-final-groups').nextElementSibling.id,'add-link','the form stays after the grouped rows');
assert.match(source,/groupGraphicFinalFiles\(rows,files\);/,'the card detail renders grouped final links');

const freshnessHelper=views.slice(views.indexOf('function gpFreshness('),views.indexOf('function gpJobPeople('));
const cutoffTestDate=Date.parse('2026-12-01T10:00:00Z');
const old='2026-10-31T17:21:47Z';
const recent='2026-12-01T02:00:00Z';
const staleCard={id:'aston4',source:'Trello',status:'doing',trello_last_activity_at:old};
const final={job_id:staleCard.id,file_type:'final',source_id:null,created_at:recent};
function freshness(job,files=[]){
  const clock=class extends Date{static now(){return cutoffTestDate;}};
  const sandbox=vm.createContext({Date:clock,GRAPHIC_FILES:files,job});
  return vm.runInContext(freshnessHelper+';gpFreshness(job);',sandbox);
}
assert.equal(freshness(staleCard),'stale');
assert.equal(freshness(staleCard,[final]),'current');
assert.equal(freshness(staleCard,[{...final,job_id:'other'}]),'stale');
assert.equal(freshness(staleCard,[{...final,file_type:'reference'}]),'stale');
assert.equal(freshness(staleCard,[{...final,source_id:'imported-attachment'}]),'stale');
assert.equal(freshness(staleCard,[{...final,created_at:old}]),'stale');
assert.equal(freshness({...staleCard,status:'done',completed_at:old},[final]),'history');
assert.equal(freshness({...staleCard,status:'done',completed_at:recent}),'current');
assert.equal(freshness({...staleCard,trello_last_activity_at:recent}),'current');
assert.match(source,/const jobFreshness=gpFreshness;/,'board and dashboard share the same classification');
