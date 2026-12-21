import {createKoinStore,KOIN_EVENT} from './koin-store.js';
import {createGratitudeStore,GRATITUDE_EVENT} from './daily-gratitude.js';
import {createIdeasStore,IDEAS_EVENT} from './idea-store.js';
import {createGoalsStore,GOALS_EVENT} from './goals-store.js';
import {createTodoPriorities,TODO_PRIORITY_EVENT} from './todo-priority.js';
import {setStoredTodoDone,completionParents} from './todo-completion.js';
import {expenseEntry,expenseEventId} from './daily-expenses.js';
import {MISSED_DISMISSAL_EVENT,saveMissedDismissal} from './missed-dismissals.js';
import {BACKLOG_TODO_ORDER,isBacklogTodo,backlogTodo,SAVED_TODO_ORDER,isSavedTodo,savedTodoPatch,dismissedTodoPatch} from './todo-storage.js';
import {moveStoredTodo,updateStoredTodoGroup} from './todo-move.js';
import {applyContactEdits} from './contact-edits.js';
import {saveContactImports} from './contact-import.js';
import {createVaultStore} from './vault-store.js';
import {authenticateStore} from './google-session.js';
export async function prepareStore(config){
  if(!config) throw Error('Firebase 설정 전이에요. 설정 안내에 따라 FIREBASE_WEB_CONFIG를 추가해주세요.');
  const [app,auth,fs]=await Promise.all([
    import('https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js')
  ]);
  const firebase=app.getApps().length?app.getApp():app.initializeApp(config);
  const session=auth.getAuth(firebase);await auth.setPersistence(session,auth.inMemoryPersistence);
  return {signOut:()=>auth.signOut(session),connect:async(onData,onError,accessToken)=>{
  const user=await authenticateStore(auth,session,accessToken);
  const db=fs.getFirestore(firebase),root=['users',user.uid];let contacts=[],tasks=[],categories=[],todos=[],contactsLoaded=false;
  const report=()=>onData(contacts,tasks,categories,todos,{contactsLoaded});
  const priorities=createTodoPriorities(fs,db,root,{onChange:report,onError});
  const offContacts=fs.onSnapshot(fs.query(fs.collection(db,...root,'contacts'),fs.limit(500)),snapshot=>{contactsLoaded=true;contacts=snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));report();},onError);
  const offTasks=fs.onSnapshot(fs.query(fs.collection(db,...root,'tasks'),fs.where('eventId','not-in',[TODO_PRIORITY_EVENT,GOALS_EVENT,IDEAS_EVENT,GRATITUDE_EVENT,KOIN_EVENT]),fs.limit(1000)),snapshot=>{tasks=snapshot.docs.map(doc=>({...doc.data(),id:doc.id})).filter(task=>task.eventId!==TODO_PRIORITY_EVENT);report();},onError);
  const offCategories=fs.onSnapshot(fs.query(fs.collection(db,...root,'categories'),fs.limit(50)),snapshot=>{categories=snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));report();},onError);
  const pendingCompletion=new Set();let activeDay='',offTodos=()=>{};function insertLocalTodo(todo,ids){if(activeDay!==todo.date)return;const order=new Map(ids.map((id,i)=>[id,i]));todos=[...todos.filter(item=>item.id!==todo.id),todo].map(item=>order.has(item.id)?{...item,order:order.get(item.id)}:item);report();}
  return {
    ideaUserId:user.uid,
    ...createIdeasStore(fs,db,root),
    ...createGratitudeStore(fs,db,root),
    ...createKoinStore(fs,db,root),
    ...createGoalsStore(fs,db,root),
    ...createVaultStore(fs,db,root,accessToken,{getIdToken:()=>session.currentUser.getIdToken(true)}),
    save:async contact=>{const {id,...data}=contact;if(!data.tags?.length)delete data.tags;if(!data.intro)delete data.intro;if(!data.birthday)delete data.birthday;await fs.setDoc(fs.doc(db,...root,'contacts',id),{...data,updatedAt:fs.serverTimestamp()});},
    applyContactEdits:plan=>applyContactEdits(fs,db,root,plan),
    watchContactDocuments:(id,onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'documents'),fs.where('contactId','==',id)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))),onError),
    readContactConversations:async ids=>{if(!ids.length)return [];if(ids.length>20)throw Error('한 번에 20명까지 선택해주세요.');const result=await fs.getDocs(fs.query(fs.collection(db,...root,'conversations'),fs.where('contactId','in',ids),fs.limit(400)));return result.docs.map(doc=>({...doc.data(),id:doc.id}));},
    saveContactImport:entries=>saveContactImports(fs,db,root,entries),
    patchContact:async(id,changes)=>{const data={...changes};if('tags' in data&&!data.tags?.length)data.tags=fs.deleteField();if('intro' in data&&!data.intro)data.intro=fs.deleteField();if('birthday' in data&&!data.birthday)data.birthday=fs.deleteField();await fs.updateDoc(fs.doc(db,...root,'contacts',id),{...data,updatedAt:fs.serverTimestamp()});},
    task:async(id,eventId,label,done)=>fs.setDoc(fs.doc(db,...root,'tasks',id),{eventId,label,done,updatedAt:fs.serverTimestamp()}),
    category:async(category,previousName,people=[])=>{const changed=people.filter(p=>previousName&&previousName!==category.name&&p.category===previousName);if(changed.length>499)throw Error('한 번에 변경할 수 있는 인맥 수를 초과했어요.');const batch=fs.writeBatch(db);const {id,...data}=category;batch.set(fs.doc(db,...root,'categories',id),{...data,updatedAt:fs.serverTimestamp()});for(const p of changed)batch.update(fs.doc(db,...root,'contacts',p.id),{category:category.name,updatedAt:fs.serverTimestamp()});await batch.commit();},
    watchDay:day=>{if(day===activeDay)return;activeDay=day;offTodos();todos=[];report();offTodos=fs.onSnapshot(fs.query(fs.collection(db,...root,'todos'),fs.where('date','==',day),fs.limit(300)),snapshot=>{if(day!==activeDay)return;todos=snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));report();for(const id of completionParents(todos,day)){if(pendingCompletion.has(id))continue;pendingCompletion.add(id);setStoredTodoDone(fs,db,root,id,true,{onlyIfDone:true}).catch(onError).finally(()=>pendingCompletion.delete(id));}},onError);},
    todo:async todo=>{const {id,...data}=todo;await fs.setDoc(fs.doc(db,...root,'todos',id),{...data,updatedAt:fs.serverTimestamp()});},
    watchExpenses:(date,onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'tasks'),fs.where('eventId','==',expenseEventId(date))),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))),onError),
    saveExpense:async({id,date,title,amount})=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('지출 날짜를 확인해주세요.');const entry=expenseEntry(title,amount);await fs.setDoc(fs.doc(db,...root,'tasks',id.startsWith('expense-')?id:'expense-'+id),{eventId:expenseEventId(date),label:JSON.stringify(entry),done:false,updatedAt:fs.serverTimestamp()});},
    removeExpense:id=>{if(!id.startsWith('expense-'))throw Error('지출 항목을 확인해주세요.');return fs.updateDoc(fs.doc(db,...root,'tasks',id),{done:true,updatedAt:fs.serverTimestamp()});},
    saveBacklogTodo:async item=>{const {id,...data}=backlogTodo(item);await fs.setDoc(fs.doc(db,...root,'todos',id),{...data,updatedAt:fs.serverTimestamp()});},
    watchBacklogTodos:(onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'todos'),fs.where('order','==',BACKLOG_TODO_ORDER)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id})).filter(isBacklogTodo)),onError),
    hideMissedTodo:id=>saveMissedDismissal(fs,db,root,id),
    watchMissedDismissals:(onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'tasks'),fs.where('eventId','==',MISSED_DISMISSAL_EVENT)),snapshot=>onData(snapshot.docs.map(doc=>doc.data()).filter(row=>row.done).map(row=>row.label)),onError),
    watchArchivedTodos:(onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'todos'),fs.where('order','==',SAVED_TODO_ORDER),fs.limit(300)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id})).filter(isSavedTodo)),onError),
    archiveTodo:id=>updateStoredTodoGroup(fs,db,root,id,group=>group.map(()=>savedTodoPatch())),
    dismissTodo:id=>fs.updateDoc(fs.doc(db,...root,'todos',id),{...dismissedTodoPatch(),updatedAt:fs.serverTimestamp()}),
    restoreTodo:(id,date)=>moveStoredTodo(fs,db,root,id,date,true),
    todoPriority:id=>priorities.get(id),
    patchTodoPriority:(id,value)=>priorities.set(id,value),
    patchTodoDone:(id,done)=>setStoredTodoDone(fs,db,root,id,done),
    patchTodoText:(id,text)=>fs.updateDoc(fs.doc(db,...root,'todos',id),{text,updatedAt:fs.serverTimestamp()}),
    moveTodo:(id,date)=>moveStoredTodo(fs,db,root,id,date),
    todosBatch:async entries=>{if(entries.length>300)throw Error('한 번에 최대 300개까지 기록할 수 있어요.');const batch=fs.writeBatch(db);for(const {id,...data} of entries)batch.set(fs.doc(db,...root,'todos',id),{...data,updatedAt:fs.serverTimestamp()});await batch.commit();},
    addExtractedTodos:async entries=>{if(entries.length>30)throw Error('한 번에 최대 30개까지 등록할 수 있어요.');return fs.runTransaction(db,async transaction=>{const refs=entries.map(entry=>fs.doc(db,...root,'todos',entry.id)),snapshots=await Promise.all(refs.map(ref=>transaction.get(ref)));let added=0;entries.forEach(({id,...data},i)=>{if(snapshots[i].exists())return;transaction.set(refs[i],{...data,updatedAt:fs.serverTimestamp()});added++;});return {added,skipped:entries.length-added};});},
    reorderTodos:async ids=>{if(ids.length>300||new Set(ids).size!==ids.length)throw Error('할 일 순서를 확인해주세요.');const batch=fs.writeBatch(db);ids.forEach((id,order)=>batch.update(fs.doc(db,...root,'todos',id),{order,updatedAt:fs.serverTimestamp()}));await batch.commit();},
    insertTodo:async(todo,ids)=>{if(ids.length>300||new Set(ids).size!==ids.length)throw Error('하루 할 일은 최대 300개까지 저장할 수 있어요.');const {id,...data}=todo,batch=fs.writeBatch(db);batch.set(fs.doc(db,...root,'todos',id),{...data,order:ids.indexOf(id),updatedAt:fs.serverTimestamp()});ids.filter(other=>other!==id).forEach(other=>batch.update(fs.doc(db,...root,'todos',other),{order:ids.indexOf(other),updatedAt:fs.serverTimestamp()}));await batch.commit();insertLocalTodo(todo,ids);},
    watchTodos:(date,onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'todos'),fs.where('date','==',date),fs.limit(300)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))),onError),
    watchNote:(date,onData,onError)=>fs.onSnapshot(fs.doc(db,...root,'dailyNotes',date),snapshot=>onData(snapshot.exists()?snapshot.data().text:''),onError),
    note:async(date,text)=>fs.setDoc(fs.doc(db,...root,'dailyNotes',date),{text,updatedAt:fs.serverTimestamp()}),
    watchPlanning:(from,to,onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'todos'),fs.where('date','>=',from),fs.where('date','<=',to),fs.limit(1000)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))),onError),
    watchMemories:(onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'conversations'),fs.orderBy('date','desc'),fs.limit(200)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))),onError),
    deleteConversation:id=>fs.deleteDoc(fs.doc(db,...root,'conversations',id)),
    deleteContact:async(id)=>{await fs.updateDoc(fs.doc(db,...root,'contacts',id),{archived:true,updatedAt:fs.serverTimestamp()});},
    watchConversations:(contactId,onData,onError)=>fs.onSnapshot(fs.query(fs.collection(db,...root,'conversations'),fs.where('contactId','==',contactId),fs.limit(300)),snapshot=>onData(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))),onError),
    conversation:async(entry,lastContact)=>{const {id,...data}=entry,batch=fs.writeBatch(db);batch.set(fs.doc(db,...root,'conversations',id),{...data,updatedAt:fs.serverTimestamp()});batch.update(fs.doc(db,...root,'contacts',entry.contactId),{lastContact,updatedAt:fs.serverTimestamp()});await batch.commit();},
    close:(signOut=false)=>{offContacts();offTasks();offCategories();offTodos();priorities.close();if(signOut)auth.signOut(session).catch(()=>{});}
  };
  }};
}
