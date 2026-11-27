import {documentPayload,validateDocumentPayload} from '../public/vault-validation.js';
const fail=(status,message)=>Object.assign(Error(message),{status});
export async function writeAuthorizedDocument({auth,db,session,idToken,allowedEmail,id,data,timestamp,now=Date.now()}){
 if(!session||session.revoked||session.expiresAt<=now)throw fail(401,'PIN 잠금 시간이 만료됐어요. PIN을 다시 확인해주세요.');
 let user;try{user=await auth.verifyIdToken(idToken,true);}catch{throw fail(401,'Firebase 인증을 다시 확인해주세요. Google 로그인과 PIN 확인이 필요합니다.');}
 if(!allowedEmail||!user.uid||user.uid!==session.uid||user.email_verified!==true||user.email?.toLowerCase()!==allowedEmail.toLowerCase()||session.email!==allowedEmail.toLowerCase()||user.app_lock_sid!==session.id)throw fail(403,'현재 로그인 계정과 PIN 인증이 일치하지 않습니다. 다시 로그인해주세요.');
 if(typeof id!=='string'||!/^[-a-zA-Z0-9_]{1,200}$/.test(id)||!data||typeof data!=='object'||Array.isArray(data))throw fail(400,'문서 저장 형식을 확인해주세요.');
 let payload;try{payload=validateDocumentPayload(documentPayload(data),{drive:true});}catch(e){throw fail(400,e.message);}
 await db.doc('users/'+user.uid+'/documents/'+id).set({...payload,updatedAt:timestamp()});return {id,saved:true};
}
