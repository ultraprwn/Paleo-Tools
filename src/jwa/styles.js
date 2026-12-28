export function jwaStyles(P)
{
  return {
    wrap:{minHeight:"100vh",background:P.bg,fontFamily:"Courier New,monospace",color:P.text,paddingBottom:"40px"},
    hdr:{position:"sticky",top:0,zIndex:10,boxShadow:"0 4px 12px -6px rgba(0,0,0,0.5)",background:`linear-gradient(135deg,${P.surface} 0%,${P.card} 100%)`,borderBottom:`1px solid ${P.border}`,padding:"14px 16px",display:"flex",alignItems:"center",gap:"12px"},
    backBtn:{background:"none",border:`1px solid ${P.border}`,color:P.dim,padding:"6px 12px",borderRadius:"4px",fontFamily:"inherit",fontSize:"11px",cursor:"pointer"},
    card:{background:P.card,border:`1px solid ${P.border}`,borderRadius:"6px",margin:"12px 16px 0",padding:"16px"},
    label:{fontSize:"11px",color:P.header,letterSpacing:"1px",marginBottom:"6px",display:"block"},
    gridLabel:{fontSize:"11px",color:P.header,letterSpacing:"1px",marginBottom:"6px",display:"block",minHeight:"28px",lineHeight:"14px"},
    input:{width:"100%",background:P.surface,border:`1px solid ${P.border}`,color:P.text,padding:"11px 12px",borderRadius:"4px",fontSize:"15px",fontFamily:"inherit",outline:"none",boxSizing:"border-box"},
    rarBtn:(a)=>({padding:"8px 14px",borderRadius:"4px",border:`1px solid ${a?P.accent:P.border}`,background:a?P.accent:"transparent",color:a?P.bg:P.header,fontFamily:"inherit",fontSize:"11px",cursor:"pointer",letterSpacing:"1px",fontWeight:a?"bold":"normal"}),
    etBtn:(a,highlight)=>({padding:"8px 10px",borderRadius:"4px",border:`1px solid ${highlight?P.accent:(a?P.accent:P.border)}`,background:highlight?P.accent+"33":(a?P.accent:"transparent"),color:a?P.bg:(highlight?P.accent:P.header),fontFamily:"inherit",fontSize:"10px",cursor:"pointer",letterSpacing:"0.5px",fontWeight:a||highlight?"bold":"normal",flex:1}),
    btnRow:{display:"flex",gap:"8px",marginTop:"16px"},
    btnP:{flex:2,background:P.accent,color:P.bg,border:"none",padding:"14px",borderRadius:"4px",fontSize:"12px",fontWeight:"bold",letterSpacing:"2px",fontFamily:"inherit",cursor:"pointer"},
    btnS:{flex:1,background:"transparent",color:P.header,border:`1px solid ${P.border}`,padding:"14px",borderRadius:"4px",fontSize:"11px",letterSpacing:"1px",fontFamily:"inherit",cursor:"pointer"},
    eb:{margin:"12px 16px 0",padding:"10px 14px",background:"#1a0d0d",border:"1px solid #5a1a1a",borderRadius:"4px",fontSize:"12px",color:"#FF6B6B"},
    res:{background:P.card,border:`1px solid ${P.border}`,borderRadius:"6px",margin:"12px 16px 0",padding:"20px",textAlign:"center"},
    catRow:{display:"flex",alignItems:"center",gap:"4px",fontSize:"12px",color:P.text},
    modal:{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:1000},
    mbox:{background:P.card,border:`1px solid ${P.border}`,borderRadius:"12px 12px 0 0",width:"100%",maxWidth:"600px",maxHeight:"80vh",overflowY:"auto",padding:"20px 16px"},
    mtitle:{color:P.accent,fontSize:"13px",letterSpacing:"2px",fontWeight:"bold",marginBottom:"14px"},
    mclose:{width:"100%",background:P.surface,border:"none",color:P.text,padding:"13px",borderRadius:"4px",fontSize:"12px",letterSpacing:"1px",fontFamily:"inherit",cursor:"pointer",marginTop:"16px"},
  };
}
