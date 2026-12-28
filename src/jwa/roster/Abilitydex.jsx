import { useEffect, useMemo, useState } from "react";
import { getJwaAbilitydex } from "./rosterData.js";
import { HighlightedDescription } from "../../shared/HighlightedDescription.jsx";
import { evaluateSearchQuery, tokenizeSearchQuery } from "../../shared/utils.js";

export function Abilitydex({P,C,active,clearKey})
{
  const {abilities} = useMemo(()=>getJwaAbilitydex(), []);
  const [search,setSearch] = useState("");
  const [expandedAbility,setExpandedAbility] = useState(null);
  useEffect(()=>{ setSearch(""); },[clearKey]);
  const filteredAbilities = useMemo(()=>{
    const q = search.trim();
    if(!q)
      return abilities;
    const tokens = tokenizeSearchQuery(q, {});
    return abilities.filter(a=>{
      const target = `${a.name} ${a.trigger} ${a.description}`.toUpperCase();
      return evaluateSearchQuery(tokens, target);
    });
  }, [abilities, search]);
  const rowStyle = (i,total,extra)=>({
    padding:"10px 12px",cursor:"pointer",background:i%2===0?P.surface:"transparent",
    borderBottom:(!extra&&i<total-1)?`1px solid ${P.border}`:"none",
  });
  return (
    <div style={{display:active?"block":"none"}}>
      <input
        style={{...C.input,marginTop:"12px"}}
        value={search} onChange={e=>setSearch(e.target.value)}
        placeholder="e.g. secure && !threatened"
      />

      <div style={{fontSize:"10px",color:P.dim,margin:"8px 0 4px"}}>
        {filteredAbilities.length} abilit{filteredAbilities.length===1?"y":"ies"}
      </div>
      <div style={{border:`1px solid ${P.border}`,borderRadius:"6px",overflow:"hidden",background:P.surface}}>
        {filteredAbilities.length===0 ? (
          <div style={{padding:"24px",textAlign:"center",color:P.dim,fontSize:"12px"}}>No abilities matched.</div>
        ) : filteredAbilities.map((ab,i)=>{
          const isExp = expandedAbility===ab.name+i;
          return (
            <div key={ab.name+i}>
              <div onClick={()=>setExpandedAbility(isExp?null:ab.name+i)} style={rowStyle(i,filteredAbilities.length,isExp)}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div style={{fontSize:"12px",color:P.text,fontWeight:"bold"}}>{ab.name}</div>
                  <span style={{color:P.border,fontSize:"11px"}}>{isExp?"\u25be":"\u203a"}</span>
                </div>
              </div>
              {isExp && (
                <div style={{padding:"16px 14px 14px",background:P.bg,borderTop:`2px solid ${P.accent}`,borderBottom:`2px solid ${P.accent}`,boxShadow:"inset 0 4px 8px -6px rgba(0,0,0,0.4)"}}>
                  <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>TRIGGER</div>
                  <div style={{fontSize:"12px",color:P.accent,fontWeight:"bold",marginBottom:"10px"}}>{ab.trigger||"--"}</div>
                  <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>EFFECT</div>
                  <div style={{fontSize:"12px",color:P.text,lineHeight:"1.6",marginTop:"4px"}}><HighlightedDescription text={ab.description} P={P}/></div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
