let grant=null;
export function isMobileMode(){try{return new URLSearchParams(location.search).get('mobile')==='1';}catch{return false;}}
export function rememberMobileMode(){if(isMobileMode()&&globalThis.document)document.documentElement.dataset.mobileApp='true';}
export const setMobileGrant=value=>{grant=value?.trusted&&value.customToken&&value.expiresAt>Date.now()?value:null;};
export const getMobileGrant=()=>grant?.expiresAt>Date.now()?grant:null;
export async function mobileCall(action){const response=await fetch('/api/mobile',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action}),signal:AbortSignal.timeout(55000)}),data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'자동 로그인에 실패했어요.'),{status:response.status});return data;}
