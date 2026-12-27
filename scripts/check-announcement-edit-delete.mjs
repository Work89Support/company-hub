import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const shell=fs.readFileSync(new URL('../prototype/core-app-shell.js',import.meta.url),'utf8');
const admin=fs.readFileSync(new URL('../prototype/core-app-admin.js',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../supabase/migrations/202611170056_announcement_edit_delete.sql',import.meta.url),'utf8');

assert.match(shell,/const canManageAnnouncement=a=>!!a&&\(a\.who===me\(\)\|\|canAdminAccess\(\)\)/);
assert.match(shell,/function openAnnForm\(id=''\)/);
assert.match(shell,/SB\.rpc\('update_announcement'/);
assert.match(shell,/function confirmDeleteAnn\(id\)/);
assert.match(shell,/SB\.rpc\('delete_announcement'/);
assert.match(admin,/event\.stopPropagation\(\);openAnnForm/);
assert.match(admin,/event\.stopPropagation\(\);confirmDeleteAnn/);
assert.match(migration,/create or replace function public\.can_manage_announcement/);
assert.match(migration,/a\.creator_id=actor\.id or actor\.role in \('exec','admin'\)/);
assert.match(migration,/Preserve acknowledgement timestamps/);
assert.match(migration,/create or replace function public\.delete_announcement/);
const ids=Array.from({length:114},(_,i)=>'00000000-0000-4000-8000-'+String(i+100).padStart(12,'0'));
const reader=ids[0];
const author='00000000-0000-4000-9000-000000000001';
const announcement={
  id:'example',dbId:'example',who:author,pin:true,title:'ประกาศตัวอย่าง',body:'เนื้อหาประกาศที่ต้องอ่าน',
  time:'10:00',audience:ids.join(', '),audienceIds:ids,acks:[ids[1],ids[2]],comments:[],
};
let html='';
const context=vm.createContext({
  ANN:[announcement],ACCESS_PROFILE:{id:reader},AUTH_DB_ROLE:'staff',CLOUD:true,
  annStatus:()=>({c:'green',t:'กำลังใช้'}),canAdminAccess:()=>false,isExecutiveRole:()=>false,
  shortName:id=>id===ids[1]?'พนักงานตัวอย่าง':id,
  avStack:()=>'<span>พนักงานตัวอย่าง</span>',
  esc:value=>String(value??''),showModal:value=>{html=value;},
});
vm.runInContext(shell.slice(0,shell.indexOf('async function addAnnComment(')),context);
vm.runInContext("openAnn('example')",context);
assert.match(html,/ผู้รับ 114 คน/,'large audiences must be summarized in the header');
assert.match(html,/เนื้อหาประกาศที่ต้องอ่าน/);
assert.match(html,/กดรับทราบ/);
assert.match(html,/สถานะการรับทราบ — 2\/114 คน/);
assert.doesNotMatch(html,/ดูรายชื่อและสถานะรับทราบ/);
assert(ids.every(id=>!html.includes(id))&&!html.includes(author));

context.AUTH_DB_ROLE='lead';
vm.runInContext("openAnn('example')",context);
assert.match(html,/<details[^>]*><summary[^>]*>ดูรายชื่อและสถานะรับทราบ/);
assert.match(html,/พนักงานตัวอย่าง, ไม่พบชื่อ 1 คน/);
assert.match(html,/ไม่พบชื่อ 112 คน/);
assert(ids.every(id=>!html.includes(id))&&!html.includes(author));
assert.match(admin,/esc\(annAudienceLabel\(a\)\)/,'announcement list must also show the recipient count');
assert.equal(vm.runInContext("annAudienceIds({dbId:'no-recipients',audienceIds:[]}).length",context),0);
const cloud=fs.readFileSync(new URL('../prototype/core-app-cloud.js',import.meta.url),'utf8');
const popupMigration=fs.readFileSync(new URL('../supabase/migrations/202612270079_announcement_ack_popup.sql',import.meta.url),'utf8');
assert.match(cloud,/SB\.channel\('announcement-ack:'\+profileId,\{config:\{private:true\}\}\)/);
assert.match(cloud,/startAnnouncementNotifications\(\);/);
assert.match(popupMigration,/for select to authenticated[\s\S]*topic = \(select realtime\.topic\(\)\)[\s\S]*topic = 'announcement-ack:' \|\| \(select auth\.uid\(\)\)/);
assert.match(popupMigration,/realtime\.send\('\{\}'::jsonb, 'refresh', 'announcement-ack:' \|\| recipient::text, true\)/);

let modalOpen=false, renders=0;
context.AUTH_DB_ROLE='staff';
context.document={
 hidden:false,
 getElementById:id=>id==='bell'?{innerHTML:''}:id==='ackpop'&&modalOpen?{}:null,
};
context.overlay={classList:{contains:()=>modalOpen}};
context.sic=()=>'';context.u=()=>({s:'ท',c:'blue'});
context.showModal=value=>{modalOpen=true;renders++;html=value;return true;};
context.closeModal=()=>{modalOpen=false;};
vm.runInContext("enableAnnouncementPopups(ACCESS_PROFILE.id)",context);
assert.equal(renders,1,'pending announcement must appear on login');
modalOpen=false;
vm.runInContext("showNewAnnouncementPopup()",context);
assert.equal(renders,1,'closing it does not cause a loop on every refresh');
vm.runInContext("ANN_POPUP_CONFIRMED.add(annReceiptKey(ANN[0])); showNewAnnouncementPopup()",context);
assert.equal(renders,1,'an acknowledged revision must stay hidden even after an older read');
announcement.revision=2;
vm.runInContext("showNewAnnouncementPopup()",context);
assert.equal(renders,2,'a changed revision is presented as new still-pending content');

console.log('PASS large announcements show counts without identifiers and retain acknowledgement controls');
console.log('PASS announcement edit/delete is limited to creators and executive administrators');
