import { splitSemiList } from "./utils.js";

export function ChipList({value,P,onItemClick})
{
  const items = splitSemiList(value);
  if(!items.length)
    return null;
  const clickable = typeof onItemClick==="function";
  return (
    <div style={{display:"flex",flexWrap:"wrap",gap:"6px",marginTop:"8px"}}>
      {items.map((it,i)=>(
        <span key={i}
          onClick={clickable?(e)=>{e.stopPropagation();onItemClick(it);}:undefined}
          style={{fontSize:"11px",color:clickable?P.header:P.text,background:P.surface,
            border:`1px solid ${clickable?P.header:P.border}`,borderRadius:"4px",padding:"4px 8px",
            cursor:clickable?"pointer":"default"}}>
          {it}
        </span>
      ))}
    </div>
  );
}
