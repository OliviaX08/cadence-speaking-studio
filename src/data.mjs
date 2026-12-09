export const categories = ["Everyday life", "Dating & relationships", "Friends & social life", "Academic discussions", "Interviews & work", "Finance & technology", "News & opinions", "System design", "Personal stories"];
const promptRows = [
  ["A small moment worth sharing","Tell a friend about a small moment that made your week better. What made it stick with you?",0],
  ["Make plans that work","You would like to make plans a day ahead. How would you bring this up with someone you’re dating?",1],
  ["Start a new conversation","You’re sitting next to someone new before class. Start a conversation and give them something easy to respond to.",2],
  ["Explain a change of mind","Tell a classmate about a project where feedback changed your thinking. Which detail made the difference?",3],
  ["Walk me through your work","An interviewer asks what you actually did on a busy day. Talk them through one real decision you made.",4],
  ["Make a number mean something","Explain to a colleague what you check before a fund’s daily value goes out. Use one concrete example.",5],
  ["Give your take","Choose a news story you have actually read. Explain what happened and what you still want to know.",6],
  ["Follow one request","Pick a system you use. Describe what happens from the moment someone sends a request until they see a result.",7],
  ["Tell the story behind it","Think of a time you felt more at home in a new place. Tell the story as you would over coffee.",8],
  ["A change of routine","Describe one everyday habit that changed when you moved. How does your day feel different now?",0],
  ["Say what you need","Someone suggests a plan you don’t feel comfortable with. State your boundary in your own words.",1],
  ["Pick up the thread","A friend mentions a hobby you know little about. Respond to what they said and ask a question you genuinely care about.",2],
  ["Defend a design choice","A professor asks why your team picked one prototype. Explain your reasoning and acknowledge one open question.",3],
  ["Explain a tricky handoff","Tell a new coworker how you spotted an issue before a handoff and what you said to the person who could help.",4],
  ["Explain a break in the numbers","Two systems show different balances. Explain to a colleague what you would look at first and why.",5],
  ["Disagree without losing the thread","Pick a public debate you follow. Give your view and describe one detail that might change it.",6],
  ["When a notification goes missing","Explain to a teammate how a user could notice a missing notification and how you would narrow down the cause.",7],
  ["A moment you spoke up","Tell someone about a time you finally asked for something you needed. What did you say?",8],
  ["Ask for a local recommendation","You have a free afternoon in a new neighbourhood. Start a conversation with someone who knows it well.",0],
  ["Talk about a good date","Someone asks what made an evening feel good. Describe a specific moment and explain what it meant to you.",1],
  ["Make the invitation yours","A classmate says the weekend looks quiet. Suggest doing something together and leave room for a different plan.",2],
  ["Explain it to a new student","A new student asks about a concept from your course. Use a familiar situation to explain how it works.",3],
  ["Handle a follow-up","A hiring manager asks what you personally contributed to a team result. Tell the story using full spoken sentences.",4],
  ["Make a trade-off clear","Explain how automating a manual check could help a finance team. Describe a case where someone should still look at it.",5],
  ["Ask what the headline leaves out","Describe a headline you remember. Explain what you would want to check before forming an opinion.",6],
  ["Talk through a diagram","Describe a system diagram to someone who cannot see it. Start with the user and follow one piece of information.",7],
  ["A small surprise","Tell a friend about something that turned out differently than you expected. What happened next?",8],
];
export const prompts = promptRows.map(([title, question, n],i)=>({id:"prompt-"+i,title,question,category:categories[n]}));
export const roles = {
  Friend:"We haven’t caught up in a while. What’s been on your mind recently?",
  Date:"It’s good to see you. What would make tonight feel like a good evening for you?",
  Classmate:"I missed part of the discussion. What stood out to you in class?",
  Professor:"Tell me about a decision your team had to make. How did you approach it?",
  Interviewer:"Could you walk me through a problem you solved at work?",
  Colleague:"I’m getting up to speed. What’s one thing I should understand about your project?",
  Stranger:"Hi, I think this is our first time meeting. What brings you here?"
};
export const roleCategories={Friend:2,Date:1,Classmate:3,Professor:3,Interviewer:4,Colleague:5,Stranger:0};
export const functionsList=["Tell a story","Explain an idea","Express a need","Set a boundary","Ask a question","Give an opinion","Keep talking"];
export const issueTypes=["Grammar","Spoken phrasing","Word choice","Organization","Retrieval","Tone","Style","Self-selected"];
let previousEventTime = 0;
export function eventOf(kind,props={}){previousEventTime=Math.max(Date.now(),previousEventTime+1);return {...props,kind,id:crypto.randomUUID(),at:new Date(previousEventTime).toISOString()};}
export function validEvent(e) {
  if(!e || typeof e!=="object" || !/^[a-zA-Z0-9_-]{8,80}$/.test(e.id||"") || typeof e.at!=="string" || !Number.isFinite(Date.parse(e.at)) || JSON.stringify(e).length>800000) return false;
  const str=(v,max=60000)=>typeof v==="string" && v.length<=max;
  const ref=v=>typeof v==="string" && /^[a-zA-Z0-9_-]{8,80}$/.test(v);
  if(e.kind==="session") return str(e.title,500) && str(e.question) && str(e.category,120) && str(e.mode,40);
  if(e.kind==="attempt") return ref(e.sessionId) && str(e.text) && str(e.stage,60) && typeof e.seconds==="number" && e.seconds>=0 && typeof e.audio==="boolean" && (!e.feedback || isFeedback(e.feedback));
  if(e.kind==="feedback") return ref(e.attemptId) && isFeedback(e.feedback);
  if(e.kind==="turn") return ref(e.sessionId) && str(e.text) && str(e.speaker,60) && (!e.replyTo || ref(e.replyTo));
  if(e.kind==="end") return ref(e.sessionId);
  if(e.kind==="expression") return str(e.original) && str(e.natural) && e.natural.trim().length>0 && str(e.category,120) && str(e.usage||"") && str(e.example||"") && Array.isArray(e.alternatives) && e.alternatives.every(x=>str(x,10000));
  if(e.kind==="review") return ref(e.expressionId) && ["Seen","Recognized","Independent"].includes(e.status) && str(e.answer||"") && str(e.context||"");
  return false;
}
export function isFeedback(f){return !!f && typeof f.source==="string" && Array.isArray(f.segments) && f.segments.length<=300 && f.segments.every(s=>s && ["original","natural","why"].every(k=>typeof s[k]==="string") && Array.isArray(s.reusable) && s.reusable.every(x=>typeof x==="string") && Array.isArray(s.alternatives) && s.alternatives.every(x=>typeof x==="string")) && Array.isArray(f.priorities) && f.priorities.every(x=>x&&typeof x.title==="string" && typeof x.detail==="string") && Array.isArray(f.tone) && f.tone.every(x=>x&&typeof x.quote==="string"&&typeof x.reading==="string"&&typeof x.alternative==="string");}
export function dateParts(date=new Date()){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(date));const get=t=>parts.find(p=>p.type===t)?.value;return [get("year"),get("month"),get("day")].join("-");}
export function dayNumber(date=new Date()){return Math.round(Date.parse(dateParts(date)+"T12:00:00Z")/86400000);}
export function weekDates(date=new Date()){const noon=Date.parse(dateParts(date)+"T12:00:00Z"); const day=(new Date(noon).getUTCDay()+6)%7;return Array.from({length:7},(_,i)=>new Date(noon+(i-day)*86400000));}
export function longDate(date=new Date()){return new Date(date).toLocaleDateString("en-CA",{timeZone:"America/Toronto",weekday:"long",month:"long",day:"numeric"});}
export function shortDate(date){return new Date(date).toLocaleDateString("en-CA",{timeZone:"America/Toronto",month:"short",day:"numeric"});}
export function duration(s){const n=Math.max(0,Math.round(s||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");}
export function words(s){return (s||"").match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)||[];}
export function segments(text){
  const lines=text.trim().split(/\n+/).flatMap(p=>{
    if(typeof Intl.Segmenter==="function")return Array.from(new Intl.Segmenter("en",{granularity:"sentence"}).segment(p),x=>x.segment.trim());
    return p.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)||[p];
  }).filter(Boolean);
  const split=lines.flatMap(s=>s.length>600?s.match(/[\s\S]{1,570}(?:\s|$)|\S+/g)?.map(x=>x.trim())||[s]:[s]);
  if(split.length<=280)return split;
  const stride=Math.ceil(split.length/280),groups=[];for(let i=0;i<split.length;i+=stride)groups.push(split.slice(i,i+stride).join(" "));return groups;
}
export function project(events){
  const ordered=[...events].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
  const attempts=ordered.filter(e=>e.kind==="attempt"),sess=ordered.filter(e=>e.kind==="session"),bySession=new Map();
  for(const a of attempts){if(!bySession.has(a.sessionId))bySession.set(a.sessionId,[]);bySession.get(a.sessionId).push(a);}
  const feedback=new Map(ordered.filter(e=>e.kind==="feedback").map(e=>[e.attemptId,e.feedback]));
  const reviews=ordered.filter(e=>e.kind==="review"),expressions=ordered.filter(e=>e.kind==="expression");
  return {events:ordered,attempts,sessions:sess.filter(s=>bySession.has(s.id)).reverse(),bySession,feedback,expressions,reviews,turns:ordered.filter(e=>e.kind==="turn"),ends:new Set(ordered.filter(e=>e.kind==="end").map(e=>e.sessionId))};
}
export function mastery(item,model){
  const history=model.reviews.filter(e=>e.expressionId===item.id),last=history.at(-1);
  const independent=new Set(history.filter(e=>e.status==="Independent"&&!e.hint).map(e=>e.context?.toLowerCase()));
  const status=last?.status==="Independent" && independent.size>=2?"Independent":last?.status==="Independent"||last?.status==="Recognized"?"Recognized":"Seen";
  const days=!last?0:last.status==="Seen"?1:status==="Independent"?7:last.status==="Independent"?3:1;
  const due=new Date((last?Date.parse(last.at):Date.parse(item.at))+days*86400000);
  return {status,history,due,ready:dateParts(due)<=dateParts(),independent:independent.size};
}
export function dailyPrompt(model,day=new Date()){
  const base=dayNumber(new Date("2026-12-07T17:00:00Z"));const delta=dayNumber(day)-base;
  return adaptPrompt(prompts[((delta%prompts.length)+prompts.length)%prompts.length],model);
}
export function adaptPrompt(p,model){
  const past=model.sessions.filter(s=>s.category===p.category);
  const retries=past.slice(0,4).filter(s=>(model.bySession.get(s.id)||[]).some(a=>a.stage==="Retry")).length;
  const independent=model.reviews.filter(r=>r.status==="Independent"&&!r.hint && model.expressions.some(e=>e.id===r.expressionId&&e.category===p.category)).length;
  const focus=independent>=2||past.length>=5?"Add a trade-off, then invite a follow-up.":retries>=2?"Start with one concrete detail. Explain what happened next.":past.length>=2?"Give one specific example and explain why it mattered.":"";
  return {...p,question:p.question+(focus?" "+focus:""),focus};
}
export function randomPrompt(model,category="All scenarios",exclude=""){
  const pool=prompts.filter(p=>(category==="All scenarios"||p.category===category)&&p.id!==exclude);
  return adaptPrompt(pool[Math.floor(Math.random()*pool.length)]||prompts[0],model);
}
export function metrics(model){
  const days=weekDates().map(dateParts),current=model.attempts.filter(a=>days.includes(dateParts(a.at)));
  const issues=new Map(),areas=new Map(),skills=new Map();
  for(const a of model.attempts){
    const f=model.feedback.get(a.id)||a.feedback;
    for(const p of f?.priorities||[]){if(p.type==="Style")continue;const key=p.title;issues.set(key,(issues.get(key)||0)+1);}
    if(a.stage==="Conversation" && a.text){if(/\?/.test(a.text))skills.set("Asked a question",(skills.get("Asked a question")||0)+1);if(/\b(because|for example|for instance)\b/i.test(a.text))skills.set("Gave a reason or example",(skills.get("Gave a reason or example")||0)+1);if(/\b(disagree|see it differently|another way|different view)\b/i.test(a.text))skills.set("Voiced a different view",(skills.get("Voiced a different view")||0)+1);}
  }
  for(const s of model.sessions)areas.set(s.category,(areas.get(s.category)||0)+1);
  return {current,days,issues:[...issues].sort((a,b)=>b[1]-a[1]),areas:[...areas].sort((a,b)=>b[1]-a[1]),skills:[...skills],audioSeconds:model.attempts.reduce((n,a)=>n+(a.audio?a.seconds:0),0),spoken:model.attempts.filter(a=>Number.isFinite(a.voiced)).reduce((n,a)=>n+a.voiced,0),daysActive:new Set(model.attempts.map(a=>dateParts(a.at))).size};
}
export function recommendation(m){
  const due=m.expressions.filter(e=>mastery(e,m).ready);
  if(due.length)return {title:"Recall an expression",body:due.length+" saved "+(due.length===1?"expression is":"expressions are")+" due. Try one in a different situation.",view:"review"};
  const issues=metrics(m).issues;
  if(issues[0]?.[1]>=2)return {title:"Revisit a recurring pattern",body:"Practise “"+issues[0][0]+"” in a fresh answer. You’ve seen it in "+issues[0][1]+" attempts.",view:"daily"};
  if(m.sessions.length)return {title:"Try a different setting",body:"Take an idea from your last session and explain it to someone new.",view:"daily"};
  return {title:"Make your first recording",body:"Your first independent answer gives you something to listen back to and compare.",view:"daily"};
}
