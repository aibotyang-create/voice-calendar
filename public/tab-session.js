// Access tokens are shared only between live same-origin tabs, never stored on disk.
export function createTabSession({getSession,onSession=()=>{},onLogout=()=>{},Channel=globalThis.BroadcastChannel,timeout=1200}){
 if(!Channel)return {request:async()=>null,announce(){},logout(){},close(){}};
 const channel=new Channel('ai-calendar-session-v1'),self=crypto.randomUUID(),pending=new Map();let recovering=false;
 const valid=value=>value&&typeof value.token==='string'&&value.token.length>0&&value.token.length<5000&&Number.isFinite(value.expires)&&value.expires>Date.now()+30000;
 async function request(){const id=crypto.randomUUID();return new Promise(resolve=>{const timer=setTimeout(()=>{pending.delete(id);resolve(null);},timeout);pending.set(id,value=>{clearTimeout(timer);pending.delete(id);resolve(value);});channel.postMessage({type:'request',sender:self,id});});}
 channel.onmessage=async({data})=>{if(!data||data.sender===self)return;if(data.type==='request'&&typeof data.id==='string'){const session=getSession();if(valid(session))channel.postMessage({type:'response',sender:self,id:data.id,session});}else if(data.type==='response'&&valid(data.session)){pending.get(data.id)?.(data.session);}else if(data.type==='ready'&&!recovering){recovering=true;try{const session=await request();if(session)await onSession(session);}finally{recovering=false;}}else if(data.type==='logout'){for(const resolve of [...pending.values()])resolve(null);onLogout();}};
 return {request,announce:()=>channel.postMessage({type:'ready',sender:self}),logout:()=>channel.postMessage({type:'logout',sender:self}),close(){for(const resolve of pending.values())resolve(null);channel.close();}};
}
