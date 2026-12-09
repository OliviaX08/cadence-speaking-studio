import React,{useEffect,useRef,useState} from "react";
import { Mic, Square, Timer, AudioLines, Play, Repeat2, Volume2, Keyboard, Headphones, RotateCcw } from "lucide-react";
import {duration,words} from "./data.mjs";
import {audioBlob,draftStorageKey} from "./storage.mjs";
export const limits=[[30,"30 sec"],[60,"1 min"],[120,"2 min"],[180,"3 min"],[0,"Unlimited"]];
export function haltSpeech(){try{globalThis.speechSynthesis?.cancel();}catch{}}
export function Speaker({lines,label="Listen",compact=false}){
 const [rate,setRate]=useState(1),[repeat,setRepeat]=useState(false),[active,setActive]=useState(false),[message,setMessage]=useState(""),[support,setSupport]=useState(null);
 const token=useRef(0),live=useRef(null);
 useEffect(()=>{setSupport(!!globalThis.speechSynthesis&&typeof SpeechSynthesisUtterance!=="undefined");return()=>{token.current++;haltSpeech();};},[]);
 const stop=()=>{token.current++;haltSpeech();setActive(false);};
 function play(i,key){
  if(key!==token.current)return;
  const speech=globalThis.speechSynthesis,utter=new SpeechSynthesisUtterance(lines[i]);
  const voices=speech.getVoices();const voice=voices.find(v=>v.lang==="en-CA")||voices.find(v=>v.lang==="en-US")||voices.find(v=>/^en/i.test(v.lang));if(voice)utter.voice=voice;
  utter.lang=voice?.lang||"en-CA";utter.rate=rate;live.current=utter;
  utter.onend=()=>{if(key!==token.current)return;if(i+1<lines.length)play(i+1,key);else if(repeat)play(0,key);else setActive(false);};
  utter.onerror=e=>{if(key!==token.current)return;setActive(false);if(!["canceled","interrupted"].includes(e.error))setMessage("Playback is unavailable. Read the segment aloud at your own pace.");};speech.speak(utter);
 }
 if(!lines?.filter(Boolean).length)return null;
 return <div className={'speaker '+(compact?'compact':'')}><button type="button" className="btn small" disabled={support===false} onClick={()=>{if(active){stop();return;}haltSpeech();setMessage("");setActive(true);play(0,++token.current);}}>{active?<Square/>:<Volume2/>}{active?"Stop":label}</button><select aria-label="Playback speed" value={rate} onChange={e=>{stop();setRate(Number(e.target.value));}}>{[.7,.85,1,1.15,1.3].map(n=><option key={n} value={n}>{n}×</option>)}</select><button type="button" className={'icon-button '+(repeat?'selected':'')} title="Repeat playback" aria-label="Repeat playback" aria-pressed={repeat} onClick={()=>{stop();setRepeat(!repeat);}}><Repeat2/></button>{(message||support===false)&&<small className="inline-note">{message||"Read aloud at your own pace. Device speech playback is unavailable."}</small>}</div>;
}
export function Clip({id,blob}){
 const [url,setUrl]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false),[start,setStart]=useState(!!blob);
 useEffect(()=>{if(!start&&!blob)return;let owned="",alive=true;setLoading(true);setError("");(blob?Promise.resolve(blob):audioBlob(id)).then(b=>{if(alive){owned=URL.createObjectURL(b);setUrl(owned);}}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;if(owned)URL.revokeObjectURL(owned);};},[id,blob,start]);
 if(url)return <audio className="clip" controls src={url} aria-label="Play your recording"/>;
 return <div><button type="button" className="btn small" disabled={loading} onClick={()=>{setStart(n=>typeof n==="number"?n+1:1);}}><Headphones/>{loading?"Loading recording…":"Load recording"}</button>{error&&<p className="notice">{error}</p>}</div>;
}
function recognitionType(){return globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;}
function makeMeter(stream){
 try{const ctx=new (window.AudioContext||window.webkitAudioContext)(),src=ctx.createMediaStreamSource(stream),an=ctx.createAnalyser();an.fftSize=512;src.connect(an);const data=new Uint8Array(an.fftSize);void ctx.resume().catch(()=>{});return {level(){if(ctx.state!=="running")return null;an.getByteTimeDomainData(data);let sum=0;for(const v of data)sum+=((v-128)/128)**2;return Math.sqrt(sum/data.length);},close(){src.disconnect();void ctx.close().catch(()=>{});}};}catch{return null;}
}
export function Composer({onSave,submitText="Save & get feedback",initialLimit=60,draftKey="",autoStart=false,onlyText=false,defaultText="",onDirty}){
 const [text,setText]=useState(defaultText),[limit,setLimit]=useState(initialLimit),[run,setRun]=useState(""),[elapsed,setElapsed]=useState(0),[level,setLevel]=useState(0),[clip,setClip]=useState(null),[measured,setMeasured]=useState(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[getting,setGetting]=useState(false),[dictate,setDictate]=useState(true),[caps,setCaps]=useState({mic:false,dict:false,loaded:false}),[interim,setInterim]=useState("");
 const control=useRef(null),mounted=useRef(true),boot=useRef(false),textRef=useRef(text),pendingStart=useRef(false),draftLoaded=useRef(false);
 textRef.current=text;
 useEffect(()=>{mounted.current=true;setCaps({mic:!!navigator.mediaDevices?.getUserMedia&&!!globalThis.MediaRecorder,dict:!!recognitionType(),loaded:true});try{if(draftKey)setText(sessionStorage.getItem(draftStorageKey(draftKey))||defaultText);}catch{}draftLoaded.current=true;
 return()=>{mounted.current=false;const c=control.current;if(c){c.stopping=true;clearInterval(c.tick);try{c.sr?.abort();if(c.rec?.state==="recording")c.rec.stop();}catch{}c.stream?.getTracks().forEach(t=>t.stop());c.meter?.close();}onDirty?.(false);};},[]);
 useEffect(()=>{if(draftKey&&draftLoaded.current){try{if(text)sessionStorage.setItem(draftStorageKey(draftKey),text);}catch{}}onDirty?.(!!(text.trim()||run||clip));},[text,run,clip]);
 useEffect(()=>{if(autoStart&&caps.loaded&&!boot.current){boot.current=true;void start(false);}},[caps.loaded]);
 function stop(){
  const c=control.current;if(!c||c.stopping)return;c.stopping=true;clearInterval(c.tick);c.end??=performance.now();const seconds=(c.end-c.start)/1000;
  try{c.sr?.stop();}catch{}if(!mounted.current)return;
  setElapsed(seconds);setRun("");setLevel(0);setInterim("");
  if(c.rec?.state==="recording"){setGetting(true);c.rec.stop();}
  else {setMeasured({seconds:0,timedSeconds:seconds,voiced:null,pauses:null,raw:"",aligned:false});control.current=null;}
 }
 async function start(timerOnly){
  if(pendingStart.current||run||busy||control.current)return;
  if(!timerOnly&&(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)){setMessage("Recording is unavailable in this browser. Use Timer only and enter the words you said.");return;}
  pendingStart.current=true;setGetting(true);setMessage("");haltSpeech();
  let stream,rec,meter;
  try{
   if(!timerOnly){stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!mounted.current){stream.getTracks().forEach(t=>t.stop());return;}const formats=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"];const mime=formats.find(m=>MediaRecorder.isTypeSupported?.(m));rec=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);meter=makeMeter(stream);}
   const c={rec,stream,meter,start:performance.now(),prev:performance.now(),heard:false,silent:0,pauses:0,voiced:0,validSamples:0,chunks:[],raw:"",base:textRef.current,stopping:false,sr:null,startSR:0};control.current=c;
   if(rec){
    rec.ondataavailable=e=>{if(e.data.size)c.chunks.push(e.data);};
    rec.onstop=()=>{const seconds=((c.end||performance.now())-c.start)/1000;c.stopping=true;clearInterval(c.tick);try{c.sr?.stop();}catch{}c.stream.getTracks().forEach(t=>t.stop());c.meter?.close();const blob=new Blob(c.chunks,{type:rec.mimeType||c.chunks[0]?.type||"audio/webm"});
     if(mounted.current){setClip(blob.size?blob:null);setMeasured({seconds:blob.size?seconds:0,timedSeconds:seconds,voiced:c.validSamples?Math.min(c.voiced,seconds):null,pauses:c.validSamples?c.pauses:null,raw:c.raw.trim(),aligned:!c.base.trim()&&!!c.raw.trim()&&!c.dictFailed});setElapsed(seconds);setRun("");setGetting(false);setLevel(0);if(!blob.size)setMessage("The microphone produced no audio. Your transcript is still available.");}
     if(control.current===c)control.current=null;
    };
    rec.onerror=()=>{if(mounted.current)setMessage("The recorder was interrupted. You can still save the available audio or enter your words.");if(!c.stopping)stop();};
    rec.start(1000);const SR=recognitionType();
    if(dictate&&SR){
     try{const sr=new SR();c.sr=sr;sr.lang="en-CA";sr.continuous=true;sr.interimResults=true;
      sr.onresult=e=>{if(!mounted.current||control.current!==c&&control.current!==null)return;let temp="";for(let i=e.resultIndex;i<e.results.length;i++){const phrase=e.results[i][0].transcript.trim();if(e.results[i].isFinal){c.raw+=" "+phrase;if(mounted.current)setText((c.base+" "+c.raw.trim()).trim());}else temp+=" "+phrase;}if(mounted.current)setInterim(temp.trim());};
      sr.onerror=e=>{if(!["aborted","no-speech"].includes(e.error)){c.dictFailed=true;if(mounted.current)setMessage("Live transcription is unavailable. Recording continues. Enter or paste your words after you stop.");}};
      sr.onend=()=>{if(!c.stopping&&!c.dictFailed&&control.current===c&&mounted.current&&c.startSR<3){c.startSR++;try{sr.start();}catch{c.dictFailed=true;}}};sr.start();
     }catch{c.dictFailed=true;setMessage("Live transcription could not start. Recording is still available.");}
    }else if(!SR)setMessage("This browser can record audio. Enter or paste a transcript for language feedback.");
   }
   setClip(null);setMeasured(null);setElapsed(0);setRun(timerOnly?"timer":"mic");setInterim("");
   c.tick=setInterval(()=>{if(!mounted.current)return;const now=performance.now(),delta=Math.min((now-c.prev)/1000,.5);c.prev=now;const seconds=(now-c.start)/1000;setElapsed(seconds);const energy=c.meter?.level();if(typeof energy==="number"){c.validSamples++;setLevel(energy);if(energy>.022){if(c.heard&&c.silent>=1)c.pauses++;c.heard=true;c.silent=0;c.voiced+=delta;}else if(c.heard)c.silent+=delta;}
    if(limit&&seconds>=limit){c.end=now;stop();}},120);
  }catch(e){stream?.getTracks().forEach(t=>t.stop());meter?.close();control.current=null;if(mounted.current)setMessage(e.name==="NotAllowedError"?"Microphone access was blocked. Allow it in your browser, or use Timer only and enter your words.":"No working microphone was found. Use Timer only and enter or paste the words you said.");}
  finally{pendingStart.current=false;if(mounted.current)setGetting(false);}
 }
 async function save(){
  if(busy||run||(!text.trim()&&!clip))return;setBusy(true);setMessage("");
  try{const clean=text.trim(),m=measured||{};onDirty?.(false);await onSave({text:clean,blob:clip,seconds:clip?m.seconds||0:0,timedSeconds:m.timedSeconds||0,voiced:clip?m.voiced??null:null,pauses:clip?m.pauses??null:null,recognizedText:m.raw||"",source:clip?(m.aligned&&clean===m.raw?"Live transcript":clean?"Recording with entered transcript":"Audio only"):"Entered text",wpm:clip&&m.aligned&&clean===m.raw&&m.seconds>=5?Math.round(words(clean).length*60/m.seconds):null,limit});
   try{if(draftKey)sessionStorage.removeItem(draftStorageKey(draftKey));}catch{}
  }catch(e){if(mounted.current){setMessage(e.message||"Your answer could not be saved. Try again.");onDirty?.(true);}}
  finally{if(mounted.current)setBusy(false);}
 }
 const clock=limit&&run?Math.max(0,limit-elapsed):elapsed;
 return <section className="panel compose"><div className="section-label"><Mic/> YOUR ATTEMPT</div>
 {!onlyText&&<><div className="control-label">Practice time</div><div className="segments" aria-label="Practice time">{limits.map(([n,label])=><button key={n} type="button" disabled={!!run||getting||busy} aria-pressed={limit===n} className={limit===n?"on":""} onClick={()=>setLimit(n)}>{label}</button>)}</div>
 <div className={'recorder '+(run?'running':'')}><span className="record-icon"><AudioLines/></span><div className="timer-read"><strong>{duration(run?clock:measured?elapsed:limit)}</strong><small>{run==="mic"?"Recording":run==="timer"?"Timer running":clip?"Recording ready":measured?"Timed attempt":"Ready to speak"}</small></div><div className="level-meter" aria-hidden="true">{[.3,.6,.42,.85,.55,1,.68,.44,.78,.5,.29].map((v,i)=><i key={i} style={{height:Math.max(3,run==="mic"?v*Math.min(level*300,48):3)+"px"}}/>)}</div>
 <div className="actions">{run?<button className="btn primary" onClick={()=>{if(control.current)control.current.end=performance.now();stop();}}><Square/>Stop {run==="mic"?"recording":"timer"}</button>:<><button type="button" className="btn primary" disabled={getting||busy||!!clip} onClick={()=>start(false)}><Mic/>{getting?"Opening microphone…":"Start recording"}</button>{!clip&&<button className="btn quiet" disabled={getting||busy} onClick={()=>start(true)}><Timer/>Timer only</button>}</>}</div></div>
 {caps.dict&&!run&&!clip&&<label className="check"><input type="checkbox" checked={dictate} onChange={e=>setDictate(e.target.checked)}/>Live transcript <span>Uses your browser’s speech service.</span></label>}
 {clip&&<div className="audio-row"><Clip blob={clip}/><button className="btn small" type="button" onClick={()=>{setClip(null);setMeasured(null);setElapsed(0);setMessage("Recording cleared. Your words are still in the text box.");}}><RotateCcw/>Discard clip</button></div>}
 </>}
 <label className="field"><span><Keyboard/> {onlyText?"Your original words":"Your transcript"}</span><textarea maxLength={24000} value={text} readOnly={run==="mic"&&dictate&&caps.dict} placeholder={onlyText?"Paste a message or write the words you want to say…":"Speak first, then enter or edit the words you actually said…"} onChange={e=>{setText(e.target.value);try{if(!e.target.value&&draftKey)sessionStorage.removeItem(draftStorageKey(draftKey));}catch{}}}/></label>
 {interim&&<p className="inline-note" aria-live="polite">{interim}</p>}{message&&<p className="notice" role="status">{message}</p>}
 <div className="compose-foot"><span>{text.trim()?words(text).length+" words":clip?"Audio-only answers can be saved.":"Your reference stays hidden."}</span><button type="button" className="btn primary" disabled={busy||!!run||getting||(!text.trim()&&!clip)} onClick={save}>{busy?"Saving…":submitText}</button></div>
 </section>;
}
