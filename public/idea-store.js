export const IDEAS_EVENT='ai-calendar:idea-bank:v1';
const chunkSize=960;
async function encode(board){
  const bytes=new TextEncoder().encode(JSON.stringify(board));
  const gzip=typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
  const body=gzip?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()):bytes;
  let binary='';
  for(let i=0;i<body.length;i+=8192)binary+=String.fromCharCode(...body.subarray(i,i+8192));
  const parts=btoa(binary).match(/.{1,960}/g);
  if(parts.length>490)throw Error('too-large');
  return {parts,gzip};
}
async function decode(parts,gzip){
  const bytes=Uint8Array.from(atob(parts.join('')),c=>c.charCodeAt(0));
  const raw=gzip?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes;
  const board=JSON.parse(new TextDecoder().decode(raw));
  if(!Array.isArray(board.items)||!Array.isArray(board.domains)||!board.positions)throw Error('invalid-board');
  return board;
}
export function createIdeasStore(fs,db,root){
  let cached=null;
  const ref=id=>fs.doc(db,...root,'tasks','idea-board-'+id),head=ref('head');
  const row=label=>({eventId:IDEAS_EVENT,label,done:false,updatedAt:fs.serverTimestamp()});
  return {
    async readIdeas(){
      const snapshot=await fs.getDocsFromServer(fs.query(fs.collection(db,...root,'tasks'),fs.where('eventId','==',IDEAS_EVENT)));
      const labels=new Map(snapshot.docs.map(d=>[d.id,d.data().label]));
      if(!labels.size)return {revision:'',board:null};
      const {revision,count,gzip}=JSON.parse(labels.get(head.id));
      if(!revision||!Number.isInteger(count)||count<1||count>490)throw Error('invalid-header');
      const parts=Array.from({length:count},(_,i)=>labels.get(ref(i).id));
      if(parts.some(part=>!part||part.length>chunkSize))throw Error('incomplete');
      const board=await decode(parts,gzip);cached={revision,parts};return {revision,board};
    },
    watchIdeas(onChange,onError){
      return fs.onSnapshot(head,{includeMetadataChanges:true},snap=>{
        if(snap.metadata.hasPendingWrites||snap.metadata.fromCache||!snap.exists())return;
        onChange(JSON.parse(snap.data().label).revision);
      },onError);
    },
    async writeIdeas(board,expected,revision,previous=null){
      const {parts,gzip}=await encode(board);
      const wrote=await fs.runTransaction(db,async tx=>{
        const current=await tx.get(head);
        const old=current.exists()?JSON.parse(current.data().label):{revision:'',count:0};
        if(old.revision===revision)return false;
        if(old.revision!==expected&&(!previous||old.revision!==previous))throw Error('conflict');
        const prior=cached?.revision===old.revision?cached.parts:null;
        for(let i=0;i<Math.max(old.count,parts.length);i++){
          if(prior&&prior[i]===parts[i])continue;
          tx.set(ref(i),row(parts[i]||''));
        }
        tx.set(head,row(JSON.stringify({revision,count:parts.length,gzip})));
        return true;
      });
      cached=wrote?{revision,parts}:null;
    }
  };
}
