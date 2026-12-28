import { useState } from "react";
import { BoostSpreadTab } from "./BoostSpreadTab.jsx";
import { LevelCostTab } from "./LevelCostTab.jsx";
import { RosterTab } from "./roster/RosterTab.jsx";
import { jwaStyles } from "./styles.js";

export function JWAScreen({onBack,P})
{
  const [mode,setMode] = useState("calc"); // calc | boost | roster
  const C = jwaStyles(P);
  return (
    <div style={C.wrap}>
      <div style={C.hdr}>
        <button style={C.backBtn} onClick={onBack}>&#9664; HOME</button>
        <div>
          <p style={{margin:0,fontSize:"13px",fontWeight:"bold",color:P.accent,letterSpacing:"2px"}}>JW: ALIVE</p>
          <p style={{margin:0,fontSize:"10px",color:P.dim}}>DNA &amp; Coin Cost Calculator</p>
        </div>
      </div>

      <div style={{display:"flex",margin:"12px 16px 0",gap:"0",border:`1px solid ${P.border}`,borderRadius:"6px",overflow:"hidden"}}>
        {[["calc","LEVEL COST"],["boost","BOOST SPREAD"],["roster","ROSTER"]].map(([m,label])=>(
          <button key={m} onClick={()=>setMode(m)}
            style={{flex:1,padding:"10px",border:"none",fontFamily:"inherit",fontSize:"11px",letterSpacing:"1px",cursor:"pointer",
              background:mode===m?P.accent:"transparent",color:mode===m?P.bg:P.header,fontWeight:mode===m?"bold":"normal"}}>
            {label}
          </button>
        ))}
      </div>

      <LevelCostTab P={P} active={mode==="calc"}/>
      <BoostSpreadTab P={P} active={mode==="boost"}/>
      {mode==="roster" && <RosterTab P={P} C={C}/>}
    </div>
  );
}
