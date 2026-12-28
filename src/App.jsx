import { useCallback, useState } from "react";
import { HomeScreen } from "./HomeScreen.jsx";
import { JWAScreen } from "./jwa/JWAScreen.jsx";
import { JWTGScreen } from "./jwtg/JWTG.jsx";
import { PALETTES } from "./theme.js";

// --- Root ---
export default function App()
{
  const [screen,setScreen]     = useState("home");
  const [palette,setPalette]   = useState("Dark Jungle");
  const [patchNotes,setPatch]  = useState([]);
  const P = PALETTES[palette];
  const handleNav=(dest,arg)=>{
    if(dest==="theme")
    {
      setPalette(arg);return;
    }
    setScreen(dest);
  };
  const handleDbEvent=useCallback((label,positive)=>{
    const now=new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
    setPatch(p=>[{name:label,changed:positive!==false,time:now},...p].slice(0,10));
  },[]);
  return screen==="home"
    ?<HomeScreen onNav={handleNav} P={P} patchNotes={patchNotes}/>
    :screen==="jwtg"
      ?<JWTGScreen onBack={()=>setScreen("home")} P={P} onDbEvent={handleDbEvent}/>
      :<JWAScreen  onBack={()=>setScreen("home")} P={P}/>;
}
