import React,{useCallback,useEffect,useMemo,useRef,useState} from "react";
import { X } from "lucide-react";
import {Sidebar,Topbar,Home,viewNames} from "./ui";
import {Practice,Conversation} from "./practice";
import {Bank,ExpressionEditor,Review,Shadow} from "./learning";
import {History,Detail,Progress} from "./history";
import {Settings} from "./settings";
import {project,dailyPrompt,randomPrompt,eventOf} from "./data.mjs";
import {commit,subscribe,readEvents,sync,syncStatus,workspaceSlot} from "./storage.mjs";
import {detectAI,modelFeedback} from "./coach.mjs";
import {haltSpeech} from "./voice";
function readRoute(){const bits=location.hash.slice(1).split("/");const view=Object.hasOwn(viewNames,bits[0])?bits[0]:"home";let opts={};try{opts=history.state?.cadence?.[location.hash]||{};}catch{}if(bits[1])opts={...opts,id:decodeURIComponent(bits[1])};return {view,opts,key:location.hash+(history.state?.tick||"")};}
export default function Studio(){
 const [events,setEvents]=useState([]),[status,setStatus]=useState("Checking storage…"),[ready,setReady]=useState(false),[route,setRoute]=useState({view:"home",opts:{},key:"home"}),[mobile,setMobile]=useState(false),[settings,setSettings]=useState(false),[editing,setEditing]=useState(null),[toast,setToast]=useState(""),[ai,setAI]=useState({native:"unavailable",webgpu:false,active:"Guided practice"}),[picked,setPicked]=useState(null);
 const dirtyRef=useRef(false),toastTimer=useRef(null),enrichments=useRef(new Map()),lastRoute=useRef(null);const model=useMemo(()=>project(events),[events]);
 const notify=useCallback(msg=>{setToast(msg);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),5800);},[]);
 useEffect(()=>{let alive=true;const refresh=async()=>{try{const records=await readEvents();if(alive){setEvents(records);setStatus(syncStatus());setReady(true);}}catch(e){if(alive){setReady(true);setStatus("Local storage unavailable");notify(e.message);}}};
 const off=subscribe(refresh);void refresh();void sync();detectAI().then(v=>{if(alive)setAI(v);});
 const navigate=()=>{const r=readRoute();lastRoute.current=r;haltSpeech();dirtyRef.current=false;setRoute(r);setMobile(false);setSettings(false);setEditing(null);window.scrollTo(0,0);};
 navigate();const check=()=>{if(document.visibilityState==="visible")void sync();};const before=e=>{if(dirtyRef.current){e.preventDefault();e.returnValue="";}};
 window.addEventListener("popstate",navigate);window.addEventListener("hashchange",navigate);window.addEventListener("online",sync);window.addEventListener("beforeunload",before);document.addEventListener("visibilitychange",check);const timer=setInterval(check,60000);
 return()=>{alive=false;off();window.removeEventListener("popstate",navigate);window.removeEventListener("hashchange",navigate);window.removeEventListener("online",sync);window.removeEventListener("beforeunload",before);document.removeEventListener("visibilitychange",check);clearInterval(timer);clearTimeout(toastTimer.current);};},[]);
 function go(view,opts={}){
  if(dirtyRef.current&&!window.confirm("Leave this attempt? Unsaved audio will be discarded. Your saved attempts will stay in history."))return;
  dirtyRef.current=false;haltSpeech();const hash="#"+view+(opts.id?"/"+encodeURIComponent(opts.id):""),tick=Date.now();
  history.pushState({cadence:{[hash]:opts},tick},"",hash);const r={view,opts,key:hash+tick};lastRoute.current=r;setRoute(r);setMobile(false);window.scrollTo(0,0);
 }
 async function save(list,clips=[]){await commit(list,clips);setEvents(await readEvents());}
 async function enhance(a,s){const originalSlot=workspaceSlot();const lock=enrichments.current;if(lock.has(a.id))return lock.get(a.id);
  const job=(async()=>{try{const f=await modelFeedback(a.text,s.category+" · "+s.question);if(workspaceSlot()!==originalSlot)return;await save([eventOf("feedback",{attemptId:a.id,feedback:f})]);}catch(e){throw Error("AI feedback could not be attached. "+(e.message||"Guided feedback and your original remain available."));}finally{lock.delete(a.id);}})();lock.set(a.id,job);return job;
 }
 const ctx={model,go,save,enhance,ai,setAI,status,ready,isDirty:()=>dirtyRef.current,addExpression:setEditing,settings:()=>setSettings(true),notify,dirty:v=>{dirtyRef.current=v;}};
 const prompt=picked||dailyPrompt(model),view=route.view;
 let page;if(view==="home")page=<Home ctx={ctx} prompt={prompt} onShuffle={()=>setPicked(randomPrompt(model,"All scenarios",prompt.id))}/>;else if(["daily","practice","improve"].includes(view))page=<Practice ctx={ctx} options={route.opts} mode={view}/>;else if(view==="conversation")page=<Conversation ctx={ctx} options={route.opts}/>;else if(view==="bank")page=<Bank ctx={ctx}/>;else if(view==="review")page=<Review ctx={ctx} options={route.opts}/>;else if(view==="shadow")page=<Shadow ctx={ctx}/>;else if(view==="history")page=<History ctx={ctx}/>;else if(view==="detail")page=<Detail ctx={ctx} id={route.opts.id}/>;else if(view==="progress")page=<Progress ctx={ctx}/>;
 return <div className="app-shell"><a className="skip" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById("main-content")?.focus();}}>Skip to content</a><Sidebar view={view} go={go} settings={ctx.settings} open={mobile} close={()=>setMobile(false)}/><div className="main-wrap"><Topbar view={view} menu={()=>setMobile(true)} settings={ctx.settings}/><main id="main-content" tabIndex="-1" className={"main-content "+(view==="home"?"dashboard":"inner-page")}><React.Fragment key={route.key}>{!ready&&["detail","review","shadow"].includes(view)||!ready&&view==="conversation"&&route.opts.id?<div className="panel">Loading your practice…</div>:page}</React.Fragment></main></div>{settings&&<Settings ctx={ctx} close={()=>setSettings(false)}/>} {editing&&<ExpressionEditor seed={editing} ctx={ctx} close={()=>setEditing(null)}/>} {toast&&<div className="toast" role="status">{toast}<button className="icon-button" onClick={()=>setToast("")} aria-label="Dismiss notification"><X/></button></div>}</div>;
}
