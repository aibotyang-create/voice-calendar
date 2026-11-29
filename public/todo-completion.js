import {updateStoredTodoGroup} from './todo-move.js';
import {dailyTodoItems} from './people-data.js';
import {todoSubtree} from './todo-subtree.js';
export function completionParents(items,date){const ordered=dailyTodoItems(items,date),covered=new Set(),ids=[];for(const item of ordered){if(!item.done||covered.has(item.id))continue;const group=todoSubtree(ordered,item.id);if(group.some(child=>!child.done))ids.push(item.id);for(const child of group.slice(1))covered.add(child.id);}return ids;}
export async function setStoredTodoDone(fs,db,root,id,done,{onlyIfDone=false}={}){if(typeof done!=='boolean')throw Error('완료 상태를 확인해주세요.');if(!done)return fs.updateDoc(fs.doc(db,...root,'todos',id),{done:false,updatedAt:fs.serverTimestamp()});return updateStoredTodoGroup(fs,db,root,id,group=>group.map(()=>({done:true})),{onlyIfDone});}
