import React,{useRef,useState,useEffect} from "react";
import {Download,Upload,RefreshCw,AudioLines,HardDrive,Mic,Sparkles} from "lucide-react";
import {Dialog} from "./ui";
import {enableAI,detectAI} from "./coach.mjs";
import {exportPractice,importPractice,sync,syncStatus,syncSettings,connectSync,disconnectSync} from "./storage.mjs";

function SyncControls({ctx,busy,run}) {
 const [expanded,setExpanded]=useState(false);
 const [endpoint,setEndpoint]=useState(()=>syncSettings().endpoint);
 const [key,setKey]=useState("");
 const state=syncSettings();
 async function connect() {
   if(ctx.isDirty())throw Error("Save your current attempt before switching sync workspaces.");
   const message=await connectSync(endpoint,key);
   setKey("");setExpanded(false);ctx.go("home");
   return message;
 }
 return <>
   <p className="muted">This browser saves your practice and recordings on this device. To move them elsewhere, export a backup or connect your own Cadence sync service.</p>
   <div className="actions">
    {state.connected&&<button className="btn small" disabled={busy} onClick={()=>run(async()=>{await sync();return syncStatus();})}><RefreshCw/>Sync now</button>}
    <button type="button" className="btn small" disabled={busy} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"Hide connection settings":state.connected?"Connection settings":"Set up optional sync"}</button>
   </div>
   {expanded&&<div className="model-choice"><strong>Private sync workspace</strong>
    <p>The first connection merges this device’s practice with that workspace. Each workspace has its own history. Use the same service and key on your other device.</p>
    <form onSubmit={e=>{e.preventDefault();void run(connect);}}>
     <label className="field"><span>Sync service address</span><input type="url" required placeholder="https://your-service.workers.dev" value={endpoint} onChange={e=>setEndpoint(e.target.value)}/></label>
     <label className="field"><span>Workspace key</span><input type="password" required autoComplete="off" spellCheck={false} minLength={64} maxLength={64} value={key} onChange={e=>setKey(e.target.value)}/></label>
     <div className="actions"><button className="btn primary small" disabled={busy||!endpoint.trim()||key.trim().length!==64}>Connect &amp; sync</button>
     {state.connected&&<button type="button" className="btn small" disabled={busy} onClick={()=>run(async()=>{await disconnectSync();setKey("");setExpanded(false);return "Sync paused. Your device copy is available.";})}>Disconnect</button>}</div>
    </form>
   </div>}
 </>;
}

export function Settings({ctx,close}){
 const [page,setPage]=useState("Voice & coach"),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[audio,setAudio]=useState(true),[caps,setCaps]=useState({});const file=useRef(null);
 useEffect(()=>{setCaps({record:!!navigator.mediaDevices?.getUserMedia&&!!globalThis.MediaRecorder,transcribe:!!(globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition),listen:!!globalThis.speechSynthesis});},[]);
 async function run(task){if(busy)return;setBusy(true);setMessage("");try{const line=await task();if(line)setMessage(line);}catch(e){setMessage(e.message||"This operation could not be completed. Your practice is still on this device.");}finally{setBusy(false);}}
 const activate=mode=>run(async()=>{setMessage("Preparing the device model…");await enableAI(mode,setMessage);ctx.setAI(await detectAI());return "Your device model is ready for feedback and conversation.";});
 return <Dialog title="Studio settings" close={close}><div className="tabbar" role="tablist" aria-label="Studio settings">{["Voice & coach","Data & backup"].map(t=><button key={t} role="tab" aria-selected={page===t} onClick={()=>{setPage(t);setMessage("");}}>{t}</button>)}</div>{page==="Voice & coach"?<>
 <h3>Voice on this device</h3><div className="cap-list">{[["Microphone recording",caps.record],["Browser transcription",caps.transcribe],["English speech playback",caps.listen]].map(([name,yes])=><div key={name}><span>{name}</span><strong>{yes?"API detected":"Unavailable"}</strong></div>)}</div><p className="subtle">A recording verifies microphone access. Device voices, permission, and your browser’s speech service determine actual playback and transcription. You can always enter a transcript or use the timer.</p>
 <h3>Conversation & feedback engine</h3><p>Current engine · <strong>{ctx.ai.active}</strong></p><p className="muted">Guided practice uses local wording checks and follow-ups based on your answer. An active device model can generate a new reply and sentence-level feedback.</p>
 {ctx.ai.native!=="unavailable"&&ctx.ai.native!=="available"&&<button className="btn" disabled={busy} onClick={()=>activate("native")}><Sparkles/>Enable browser’s built-in AI</button>}
 {ctx.ai.webgpu&&ctx.ai.active!=="Qwen on-device AI"&&<div className="model-choice"><strong>Downloadable English coach</strong><p>Qwen 2.5 runs on this device. The first download is about 880 MB and requires a compatible graphics adapter and access to the model host. Reopen the cached model here on your next visit.</p><button className="btn" disabled={busy} onClick={()=>activate("webgpu")}><Download/>Load Qwen on this device</button></div>}
 <p className="subtle">A ChatGPT coach brief is available on each feedback page. You decide when to copy a transcript into ChatGPT. Conversation turns also support a manually imported partner reply.</p></>:<>
 <h3>Practice storage</h3><div className="storage-status"><HardDrive/><strong>{ctx.status}</strong></div><SyncControls ctx={ctx} busy={busy} run={run}/>
 <h3>Export & restore</h3><p className="muted">Download a JSON backup of your sessions, feedback and expressions. Restoring a backup merges entries by their saved IDs.</p><label className="check"><input type="checkbox" checked={audio} onChange={e=>setAudio(e.target.checked)}/>Include recording files in export</label><div className="actions"><button className="btn primary" disabled={busy} onClick={()=>run(async()=>{const r=await exportPractice(audio);return "Exported "+r.events+" records and "+r.clips+" recordings.";})}><Download/>Export backup</button><button className="btn" disabled={busy} onClick={()=>file.current.click()}><Upload/>Restore backup</button><input type="file" accept="application/json,.json" hidden ref={file} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)run(async()=>{const r=await importPractice(f);return "Restored "+r.events+" new records and "+r.clips+" recordings.";});}}/></div></>}
 {message&&<p className="notice" role="status">{message}</p>}</Dialog>;
}
