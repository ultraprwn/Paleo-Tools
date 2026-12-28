import { useState } from "react";
import { Abilitydex } from "./Abilitydex.jsx";
import { Dinodex } from "./Dinodex.jsx";

export function RosterTab({P,C})
{
  const [tab,setTab] = useState("creatures"); // creatures | abilities
  const [clearKey,setClearKey] = useState(0);  // bumped on every sub-tab click so both views clear their search box
  return (
    <div style={{padding:"0 16px 20px"}}>
      <div style={{display:"flex",gap:"8px",marginTop:"12px"}}>
        {[["creatures","CREATURES"],["abilities","ABILITYDEX"]].map(([t,label])=>(
          <button key={t} onClick={()=>{setTab(t);setClearKey(k=>k+1);}}
            style={{flex:1,padding:"10px",borderRadius:"4px",fontFamily:"inherit",fontSize:"11px",letterSpacing:"1px",cursor:"pointer",
              background:tab===t?P.accent:P.card,color:tab===t?P.bg:P.header,fontWeight:tab===t?"bold":"normal",border:`1px solid ${P.border}`}}>
            {label}
          </button>
        ))}
      </div>
      <Dinodex P={P} C={C} active={tab==="creatures"} clearKey={clearKey}/>
      <Abilitydex P={P} C={C} active={tab==="abilities"} clearKey={clearKey}/>
    </div>
  );
}
