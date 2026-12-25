export const MAX_FILE_BYTES=20*1024*1024;
export const fileTypes={mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',webm:'audio/webm',ogg:'audio/ogg',flac:'audio/flac',mp4:'audio/mp4',aac:'audio/aac',pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',txt:'text/plain',md:'text/markdown',csv:'text/csv',hwp:'application/x-hwp',hwpx:'application/vnd.hancom.hwpx',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
export function fileInfo(file){const filename=String(file.name||'').replace(/[\\/\u0000-\u001f]/g,'_').slice(0,180),extension=filename.split('.').at(-1).toLowerCase(),mime=fileTypes[extension];if(!mime)throw Error('문서·이미지 또는 MP3·M4A·WAV 등 녹음 파일을 선택해주세요.');const limit=mime.startsWith('audio/')?300*1024*1024:MAX_FILE_BYTES;if(!file.size||file.size>limit)throw Error(mime.startsWith('audio/')?'녹음은 0바이트 초과, 300MB 이하로 올려주세요.':'파일은 0바이트 초과, 20MB 이하로 올려주세요.');return {filename,mime,size:file.size};}
export function validDay(date){return /^\d{4}-\d\d-\d\d$/.test(date||'')&&!Number.isNaN(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;}
export function safeVaultPath(path,uid){return typeof path==='string'&&path.startsWith('users/'+uid+'/vault/')&&!path.includes('..')&&path.split('/').length===5;}
export function archiveItems(items,date){return items.filter(d=>!d.archived&&(!date||d.date===date)).sort((a,b)=>b.createdAt-a.createdAt);}
export function calendarDocumentsByDate(documents){
  const active=archiveItems(documents);
  const attachmentIds=new Set();
  for(const note of active){
    if(note.source==='note'||note.source==='generated'){
      for(const id of note.sourceIds||[])attachmentIds.add(id);
    }
  }
  const byDate=new Map();
  for(const entry of active){
    if(attachmentIds.has(entry.id)&&entry.mime?.startsWith('audio/'))continue;
    if(!byDate.has(entry.date))byDate.set(entry.date,[]);
    byDate.get(entry.date).push(entry);
  }
  return byDate;
}
export function validatePlan(value){if(!value||typeof value.summary!=='string'||typeof value.question!=='string'||!Array.isArray(value.actions)||value.actions.length>8)throw Error('AI 응답을 읽지 못했어요. 다시 요청해주세요.');if(value.question&&value.actions.length)throw Error('확인이 필요한 요청은 먼저 답변해주세요.');return {summary:value.summary.slice(0,1000),question:value.question.slice(0,600),actions:value.actions.map(a=>{if(!a||!['todo','contact','event','document'].includes(a.kind)||typeof a.title!=='string'||!a.title.trim()||typeof a.text!=='string'||!a.text.trim()||!validDay(a.date)||typeof a.contactId!=='string'||!Array.isArray(a.sourceIds))throw Error('작업 내용과 날짜를 확인해주세요.');return {...a,title:a.title.slice(0,180),text:a.text.slice(0,4000),contactId:a.contactId.slice(0,200),sourceIds:a.sourceIds.filter(x=>typeof x==='string').slice(0,6).map(x=>x.slice(0,200))};})};}
export function validateDocument(value){if(!value||typeof value.title!=='string'||!value.title.trim()||typeof value.content!=='string'||!value.content.trim()||value.content.length>80000||!validDay(value.date)||!Array.isArray(value.sourceIds))throw Error('문서 생성 결과를 읽지 못했어요.');return {title:value.title.slice(0,180),content:value.content,date:value.date,sourceIds:value.sourceIds.filter(x=>typeof x==='string').slice(0,6)};}
export function relevantDocuments(items,action){const terms=(action.text+' '+action.title).toLowerCase().split(/\s+/).filter(t=>t.length>1);return items.filter(d=>!d.archived).map(d=>({d,score:(action.sourceIds.includes(d.id)?100:0)+(action.contactId&&d.contactId===action.contactId?30:0)+(d.date===action.date?10:0)+terms.filter(t=>(d.title+' '+d.filename+' '+(d.content||'').slice(0,1000)).toLowerCase().includes(t)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.d.createdAt-a.d.createdAt).slice(0,6).map(x=>x.d);}
export function compactContext(context,max=180000){const copy=JSON.parse(JSON.stringify(context));let truncated=false;for(const source of copy.sources||[])if((source.content||'').length>18000){source.content=source.content.slice(0,18000);source.truncated=true;truncated=true;}while(JSON.stringify(copy).length>max){const key=['documents','todos','contacts','events','conversations','sources'].find(k=>Array.isArray(copy[k])&&copy[k].length>1);if(!key)throw Error('분석할 자료가 너무 커요. 내용을 줄여주세요.');copy[key].pop();truncated=true;}if(truncated)copy.contextTruncated=true;return copy;}
