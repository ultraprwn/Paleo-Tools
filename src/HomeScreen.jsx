import { useState } from "react";
import { HOME_ICON_JWA, HOME_ICON_JWTG } from "./data/images.js";
import { PALETTES } from "./theme.js";

// --- Home Screen ---
export function HomeScreen({onNav,P,patchNotes})
{
  const [showPatch,setShowPatch]=useState(false);
  return (
    <div style={{minHeight:"100vh",background:P.bg,fontFamily:"Courier New,monospace",color:P.text,display:"flex",flexDirection:"column"}}>
      <div style={{background:`linear-gradient(135deg,${P.surface} 0%,${P.card} 100%)`,borderBottom:`1px solid ${P.border}`,padding:"24px 20px 20px",position:"relative"}}>
        <p style={{margin:0,fontSize:"20px",fontWeight:"bold",color:P.accent,letterSpacing:"4px"}}>&#x2B21; PALEO TOOLS</p>
        <p style={{margin:"4px 0 0",fontSize:"11px",color:P.dim,letterSpacing:"2px"}}>JW: THE GAME  &middot;  JW: ALIVE</p>
        <button onClick={()=>setShowPatch(true)} title="Database Activity Log" style={{position:"absolute",top:"16px",right:"16px",width:"26px",height:"26px",borderRadius:"50%",border:"none",background:patchNotes.length>0?P.accent:P.surface,color:patchNotes.length>0?P.bg:P.header,fontSize:"10px",fontWeight:"bold",fontFamily:"monospace",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>DB</button>
      </div>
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
