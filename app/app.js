import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app-check.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-ai.js";
import { firebaseConfig, recaptchaSiteKey } from "./firebase-config.js";

const $=id=>document.getElementById(id), chatEl=$("chat"), input=$("prompt");
let chatSession=null,modelInstance=null,appCheckInstance=null,attachedText="",attachedName="",speechEnabled=true,recognition=null;

function configured(){return firebaseConfig.apiKey&&firebaseConfig.appId&&firebaseConfig.projectId&&!Object.values(firebaseConfig).some(v=>String(v).includes("REPLACE_WITH"))&&recaptchaSiteKey&&!recaptchaSiteKey.includes("REPLACE_WITH")}
function addMessage(role,text){$("welcome").style.display="none";const node=document.createElement("article");node.className="msg "+(role==="user"?"user":"ai");const who=document.createElement("div");who.className="who";who.textContent=role==="user"?"YOU":"NOVA";const body=document.createElement("div");body.textContent=text;node.append(who,body);chatEl.append(node);node.scrollIntoView({behavior:"smooth",block:"end"});return body}
function speak(text){if(!speechEnabled||!("speechSynthesis"in window))return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=navigator.language||"en-US";speechSynthesis.speak(u)}
async function connectAI(){
 if(!configured()){$("setupNotice").style.display="block";$("setupNotice").textContent="NOVA's Firebase Web settings or App Check site key are missing. The browser interface is ready, but AI is not connected yet.";return}
 try{
  const app=initializeApp(firebaseConfig);
  appCheckInstance=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(recaptchaSiteKey),isTokenAutoRefreshEnabled:true});
  const ai=getAI(app,{backend:new GoogleAIBackend()});
  modelInstance=getGenerativeModel(ai,{model:"gemini-2.5-flash"});
  chatSession=modelInstance.startChat({history:[]});
  $("setupNotice").style.display="none";
 }catch(e){
  $("setupNotice").style.display="block";
  $("setupNotice").textContent="NOVA could not initialize Firebase AI or App Check. Check the Firebase configuration and registered reCAPTCHA Enterprise key.";
  console.error("NOVA Firebase initialization failed:",e);
 }
}
async function sendMessage(){
 const message=input.value.trim();if(!message&&!attachedText)return;
 const full=attachedText?message+"\\n\\nAttached file ("+attachedName+"):\\n"+attachedText:message;
 addMessage("user",full);input.value="";input.style.height="auto";attachedText="";attachedName="";$("fileName").textContent="";
 if(!chatSession){addMessage("ai","NOVA's secure AI connection is not ready yet. Please refresh the page in a moment. If this continues, check the Firebase AI Logic and App Check setup.");return}
 $("send").disabled=true;$("typing").hidden=false;const reply=addMessage("ai","");
 try{const result=await chatSession.sendMessage(full);const answer=result.response.text()||"I couldn't generate a text response.";reply.textContent=answer;speak(answer)}
 catch(e){console.error("NOVA AI request failed:",e);reply.textContent="I couldn't reach the AI service. Check your internet connection and Firebase AI Logic / App Check settings, then try again."}
 finally{$("send").disabled=false;$("typing").hidden=true}
}
$("send").addEventListener("click",sendMessage);input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage()}});input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,150)+"px"});
$("newChat").addEventListener("click",()=>{chatEl.replaceChildren();$("welcome").style.display="";if(modelInstance)chatSession=modelInstance.startChat({history:[]});else connectAI()});
$("speakToggle").addEventListener("click",()=>{speechEnabled=!speechEnabled;$("speakToggle").textContent=speechEnabled?"🔊 Voice":"🔇 Voice";if(!speechEnabled&&"speechSynthesis"in window)speechSynthesis.cancel()});
$("attach").addEventListener("click",()=>$("fileInput").click());$("fileInput").addEventListener("change",async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>500000){addMessage("ai","Please choose a text file smaller than 500 KB.");e.target.value="";return}attachedText=await f.text();attachedName=f.name;$("fileName").textContent=f.name});
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.prompt;input.focus()}));
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(SR){recognition=new SR();recognition.continuous=false;recognition.interimResults=false;recognition.lang=navigator.language||"en-US";recognition.onresult=e=>{input.value=(input.value+" "+e.results[0][0].transcript).trim();input.dispatchEvent(new Event("input"));input.focus()};recognition.onerror=()=>addMessage("ai","Speech recognition is unavailable. You can type your message instead.");$("mic").addEventListener("click",()=>{try{recognition.start()}catch(_){}})}else $("mic").addEventListener("click",()=>addMessage("ai","Speech recognition is not supported by this browser. Try Chrome or type your message."));
connectAI();
