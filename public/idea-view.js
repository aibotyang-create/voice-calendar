export function makeIdeaView(host,getAccount){
  let owner='',frame=null,request=0,pending=false;
  const note=document.createElement('p');
  note.className='card';
  function reset(){
    request++;
    pending=false;
    owner='';
    frame=null;
    host.replaceChildren();
  }
  function sync(){
    const account=getAccount();
    if(owner && owner!==account) reset();
    if(host.hidden || document.body.dataset.page!=='ideas')return;
    if(!account){
      note.textContent='로그인 후 앱 잠금을 해제하면 아이디어를 볼 수 있어요.';
      host.replaceChildren(note);
      return;
    }
    if(frame || pending)return;
    owner=account;
    pending=true;
    const seq=++request;
    note.textContent='아이디어를 불러오는 중…';
    host.replaceChildren(note);
    fetch('/idea-bank.txt').then(response=>{
      if(!response.ok)throw Error();
      return response.text();
    }).then(html=>{
      if(seq!==request)return;
      if(owner!==getAccount()){reset();return;}
      pending=false;
      if(host.hidden)return;
      if(!html.startsWith('<!doctype html>')||!html.includes('IDEA_SCOPE_HERE'))throw Error();
      frame=document.createElement('iframe');
      frame.title='Idea Archieve';
      frame.style.cssText='display:block;width:100%;height:calc(100dvh - 130px);min-height:570px;border:0;background:white;border-radius:14px';
      frame.srcdoc=html.replace('IDEA_SCOPE_HERE',encodeURIComponent(account).replaceAll("'","%27"));
      host.replaceChildren(frame);
    }).catch(()=>{
      if(seq!==request)return;
      reset();
      const retry=document.createElement('button');
      retry.textContent='아이디어 다시 불러오기';
      retry.onclick=sync;
      host.replaceChildren(retry);
    });
  }
  document.addEventListener('ai-calendar:workspace-expired',reset);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',sync);
  setInterval(()=>{if(owner&&!getAccount())sync()},10000);
  return sync;
}
