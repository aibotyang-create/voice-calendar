// Keep the live selection and IME composition intact until focus leaves the memo.
export function watchDailyMemo({editor,store,date,isDirty,onLoaded,onError}){
 let active=true,loaded=false,composing=false,deferred=null;
 const focused=()=>editor.contains(editor.ownerDocument.activeElement);
 function applyDeferred(){
  if(active&&!composing&&!focused()&&!isDirty()&&deferred!==null){
   editor.value=deferred;
   deferred=null;
  }
 }
 function edited(){deferred=null;}
 function startComposition(){composing=true;}
 function endComposition(){
  composing=false;
  if(isDirty())edited();
  queueMicrotask(applyDeferred);
 }
 function leave(){queueMicrotask(applyDeferred);}
 editor.addEventListener('input',edited);
 editor.addEventListener('change',edited);
 editor.addEventListener('compositionstart',startComposition);
 editor.addEventListener('compositionend',endComposition);
 editor.addEventListener('focusout',leave);
 const stop=store.watchNote(date,text=>{
  if(!active||isDirty())return;
  const next=text||'';
  if(!loaded){
   editor.value=next;
   editor.disabled=false;
   loaded=true;
  }else if(composing||focused()){
   deferred=next;
  }else{
   deferred=null;
   editor.value=next;
  }
  onLoaded();
 },error=>{if(active)onError(error);});
 return ()=>{
  active=false;
  stop();
  editor.removeEventListener('input',edited);
  editor.removeEventListener('change',edited);
  editor.removeEventListener('compositionstart',startComposition);
  editor.removeEventListener('compositionend',endComposition);
  editor.removeEventListener('focusout',leave);
 };
}
