import { useEffect, useState } from "react";
import { HOME_ICON_JWA, HOME_ICON_JWTG } from "./data/images.js";
import { PALETTES } from "./theme.js";

// --- Home Screen ---
export function HomeScreen({onNav,P,patchNotes})
{
  const [showPatch,setShowPatch]=useState(false);
  const [appVersion,setAppVersion]=useState("");
  const [updStatus,setUpdStatus]=useState(null); // { state, version, percent, message, url }

  useEffect(()=>{
    const api = window.paleoUpdater;
    if(!api)
      return;
    api.getAppVersion?.().then(v=>{ if(v) setAppVersion(v); }).catch(()=>{});
    const unsub = api.onStatus?.(payload=>{
      setUpdStatus(payload);
    });
    return ()=>{ unsub?.(); };
  },[]);

  const handleCheckUpdates = async () => {
    const api = window.paleoUpdater;
    if(api?.checkForUpdates)
    {
      setUpdStatus({state:"checking",message:"Checking GitHub for updates..."});
      await api.checkForUpdates();
      return;
    }
    setUpdStatus({state:"checking",message:"Checking GitHub Releases..."});
    try
    {
      const res = await fetch("https://api.github.com/repos/ultraprwn/Paleo-Tools/releases/latest");
      if(res.status===404)
      {
        setUpdStatus({state:"not-available",message:"No GitHub Releases published yet."});
        return;
      }
      if(!res.ok)
        throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const latest = String(data.tag_name||"").replace(/^v/i,"");
      setUpdStatus({state:"dev-available",version:latest,url:data.html_url,message:`Latest on GitHub: v${latest}`});
    }
    catch(err)
    {
      setUpdStatus({state:"error",message:`Update check failed: ${err.message}`});
    }
  };

  return (
    <div style={{minHeight:"100vh",background:P.bg,fontFamily:"Courier New,monospace",color:P.text,display:"flex",flexDirection:"column"}}>
      <div style={{background:`linear-gradient(135deg,${P.surface} 0%,${P.card} 100%)`,borderBottom:`1px solid ${P.border}`,padding:"24px 20px 20px",position:"relative"}}>
        <p style={{margin:0,fontSize:"20px",fontWeight:"bold",color:P.accent,letterSpacing:"4px"}}>&#x2B21; PALEO TOOLS</p>
        <p style={{margin:"4px 0 0",fontSize:"11px",color:P.dim,letterSpacing:"2px"}}>
          JW: THE GAME  &middot;  JW: ALIVE{appVersion ? `  ·  v${appVersion}` : ""}
        </p>
        <div style={{position:"absolute",top:"16px",right:"16px",display:"flex",alignItems:"center",gap:"8px"}}>
          <button onClick={handleCheckUpdates} disabled={updStatus?.state==="checking"} title="Check GitHub for updates"
            style={{height:"26px",padding:"0 10px",borderRadius:"13px",border:`1px solid ${P.border}`,background:P.surface,color:P.header,fontSize:"10px",fontWeight:"bold",fontFamily:"monospace",cursor:updStatus?.state==="checking"?"wait":"pointer",letterSpacing:"1px"}}>
            {updStatus?.state==="checking"?"CHECKING...":"UPDATE"}
          </button>
          <button onClick={()=>setShowPatch(true)} title="Database Activity Log" style={{width:"26px",height:"26px",borderRadius:"50%",border:"none",background:patchNotes.length>0?P.accent:P.surface,color:patchNotes.length>0?P.bg:P.header,fontSize:"10px",fontWeight:"bold",fontFamily:"monospace",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>DB</button>
        </div>
      </div>

      {updStatus && (
        <div style={{margin:"12px 16px 0",padding:"10px 14px",background:P.card,border:`1px solid ${updStatus.state==="downloaded"||updStatus.state==="available"?P.accent:updStatus.state==="error"?"#FF6B6B":P.border}`,borderRadius:"6px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:"10px",flexWrap:"wrap"}}>
          <div style={{fontSize:"11px",color:updStatus.state==="error"?"#FF6B6B":updStatus.state==="downloaded"?P.accent:P.text}}>
            {updStatus.message}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"8px"}}>
            {updStatus.state==="downloaded" && (
              <button onClick={()=>window.paleoUpdater?.installUpdate()}
                style={{background:P.accent,color:P.bg,border:"none",borderRadius:"4px",padding:"6px 12px",fontSize:"10px",fontWeight:"bold",fontFamily:"inherit",letterSpacing:"1px",cursor:"pointer"}}>
                RESTART &amp; INSTALL
              </button>
            )}
            {updStatus.state==="dev-available" && updStatus.url && (
              <a href={updStatus.url} target="_blank" rel="noreferrer"
                style={{background:P.accent,color:P.bg,textDecoration:"none",borderRadius:"4px",padding:"6px 12px",fontSize:"10px",fontWeight:"bold",letterSpacing:"1px"}}>
                OPEN RELEASE
              </a>
            )}
            <button onClick={()=>setUpdStatus(null)}
              style={{background:"none",border:`1px solid ${P.border}`,color:P.dim,borderRadius:"4px",padding:"5px 8px",fontSize:"10px",fontFamily:"inherit",cursor:"pointer"}}>
              &#x2715;
            </button>
          </div>
        </div>
      )}

      {showPatch&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:1000}} onClick={()=>setShowPatch(false)}>
          <div style={{background:P.card,border:`1px solid ${P.border}`,borderRadius:"12px 12px 0 0",width:"100%",maxWidth:"600px",maxHeight:"70vh",overflowY:"auto",padding:"20px 16px"}} onClick={e=>e.stopPropagation()}>
            <div style={{color:P.accent,fontSize:"13px",letterSpacing:"2px",fontWeight:"bold",marginBottom:"14px"}}>DATABASE ACTIVITY LOG</div>
            {patchNotes.length===0
              ?<p style={{color:P.dim,fontSize:"12px"}}>No activity recorded this session.</p>
              :patchNotes.map((n,i)=>(
                <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:`1px solid ${P.border}`,fontSize:"12px"}}>
                  <span style={{color:P.text}}>{n.name}</span>
                  <span style={{color:n.changed?P.accent:P.dim}}>{n.changed?"UPDATED":"UNCHANGED"} &nbsp;{n.time}</span>
                </div>
              ))
            }
            <button style={{width:"100%",background:P.surface,border:"none",color:P.text,padding:"13px",borderRadius:"4px",fontSize:"12px",letterSpacing:"1px",fontFamily:"inherit",cursor:"pointer",marginTop:"16px"}} onClick={()=>setShowPatch(false)}>CLOSE</button>
          </div>
        </div>
      )}
      <div style={{flex:1,padding:"20px 16px",display:"flex",flexDirection:"column",gap:"14px"}}>
        <p style={{margin:"0 0 4px",fontSize:"10px",color:P.dim,letterSpacing:"2px"}}>SELECT MODULE</p>
        {[
          {key:"jwtg",title:"JW: THE GAME",sub:"Creature ranking and ferocity calculator",icon:HOME_ICON_JWTG},
          {key:"jwa", title:"JW: ALIVE",   sub:"DNA cost calculator",                    icon:HOME_ICON_JWA},
        ].map(({key,title,sub,icon})=>(
          <div key={key} onClick={()=>onNav(key)}
            style={{background:P.card,border:`1px solid ${P.border}`,borderRadius:"10px",padding:"20px",cursor:"pointer",display:"flex",alignItems:"center",gap:"16px"}}
            onMouseEnter={e=>e.currentTarget.style.borderColor=P.accent}
            onMouseLeave={e=>e.currentTarget.style.borderColor=P.border}>
            <img src={icon} alt={title} style={{width:"52px",height:"52px",borderRadius:"10px",objectFit:"cover"}}/>
            <div>
              <div style={{fontSize:"14px",fontWeight:"bold",color:P.accent,letterSpacing:"2px"}}>{title}</div>
              <div style={{fontSize:"11px",color:P.dim,marginTop:"4px"}}>{sub}</div>
            </div>
            <div style={{marginLeft:"auto",color:P.border,fontSize:"18px"}}>&#9654;</div>
          </div>
        ))}

      </div>
      <div style={{padding:"12px 16px",borderTop:`1px solid ${P.border}`,background:P.card,display:"flex",alignItems:"center",gap:"10px",flexWrap:"wrap"}}>
        <span style={{fontSize:"10px",color:P.dim,letterSpacing:"1px"}}>PAINT ENGINE:</span>
        {Object.keys(PALETTES).map(name=>(
          <button key={name} onClick={()=>onNav("theme",name)}
            style={{background:PALETTES[name].accent,border:"none",borderRadius:"12px",padding:"5px 12px",fontSize:"10px",fontFamily:"inherit",cursor:"pointer",color:PALETTES[name].bg,fontWeight:"bold",letterSpacing:"1px"}}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
