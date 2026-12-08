import {openM4aClips} from './m4a-clips.js';
import {wavChunk,MAX_AUDIO_SECONDS} from './audio-data.js';
export async function openRecordingSource(file,{Audio=globalThis.AudioContext||globalThis.webkitAudioContext,openClips=openM4aClips}={}){
 if(!Audio)throw Error('이 브라우저는 녹음 분석을 지원하지 않아요. 최신 Chrome 또는 Edge에서 열어주세요.');
 const decode=async blob=>{const context=new Audio({sampleRate:16000});try{return await context.decodeAudioData(await blob.arrayBuffer());}finally{await context.close();}};
 const checkDuration=duration=>{if(!duration||duration>MAX_AUDIO_SECONDS)throw Error('한 번에 150분까지 분석할 수 있어요. 원본은 저장됐으며 긴 녹음은 나눠서 올려주세요.');};
 if(/\.(m4a|mp4)$/i.test(file.name||'')){
  let clips;try{clips=await openClips(file);}catch{if(file.size>32*1024*1024)throw Error('M4A의 구간 정보를 읽지 못했어요. 원본은 저장됐습니다. 다른 형식으로 변환하거나 파일을 나눠 다시 올려주세요.');}
  if(clips){checkDuration(clips.duration);return {duration:clips.duration,async chunk(start,seconds){const clip=await clips.clip(start,seconds);let buffer;try{buffer=await decode(clip.blob);}catch{throw Error('M4A 음성 구간을 읽지 못했어요. 원본은 저장됐습니다. 브라우저를 다시 열거나 MP3로 변환해 올려주세요.');}const duration=Math.min(buffer.duration,clip.duration);return {blob:wavChunk(buffer,0,duration),start:clip.start,duration};}};}
 }
 let buffer;try{buffer=await decode(file);}catch{throw Error('브라우저가 녹음을 풀어 읽지 못했어요. 긴 파일의 메모리 부족이나 코덱 문제일 수 있습니다. 원본은 저장됐으며, 파일을 나누거나 MP3로 변환해 올려주세요.');}checkDuration(buffer.duration);return {duration:buffer.duration,async chunk(start,seconds){const duration=Math.min(seconds,buffer.duration-start);return {blob:wavChunk(buffer,start,duration),start,duration};}};
}
