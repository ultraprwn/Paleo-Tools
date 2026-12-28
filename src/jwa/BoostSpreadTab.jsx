import { useCallback, useEffect, useRef, useState } from "react";
import { jwaStyles } from "./styles.js";

export function BoostSpreadTab({P,active})
{
  const C = jwaStyles(P);
  const [curHP,setCurHP]     = useState("");
  const [curATK,setCurATK]   = useState("");
  const [curSPD,setCurSPD]   = useState("");
  const [curHPBoosts,setCurHPBoosts]   = useState("");
  const [curATKBoosts,setCurATKBoosts] = useState("");
  const [curSPDBoosts,setCurSPDBoosts] = useState("");
  const [boostLvl,setBoostLvl] = useState("");
  const [tgtHP,setTgtHP]     = useState("");
  const [tgtATK,setTgtATK]   = useState("");
  const [tgtSPD,setTgtSPD]   = useState("");
  const [exactSpeed,setExactSpeed] = useState(true);
  const [boostSessionPrompt,setBoostSessionPrompt] = useState(null);
  const [pasteMsg,setPasteMsg] = useState(null);
  const [result,setResult]   = useState(null);
  const [error,setError]     = useState(null);
  const [pending,setPending] = useState(false);
  const debounceRef = useRef(null);
  // --- Debounced live calculation ---
  const scheduleRun = useCallback(() => {
    setPending(true);
    if(debounceRef.current)
      clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      doBoost();
      setPending(false);
    }, 500);
  }, [curHP,curATK,curSPD,curHPBoosts,curATKBoosts,curSPDBoosts,boostLvl,tgtHP,tgtATK,tgtSPD,exactSpeed]);
  const doBoost = () => {
    const chp=parseFloat(curHP), catk=parseFloat(curATK), cspd=parseFloat(curSPD);
    const nHP=parseInt(curHPBoosts)||0, nATK=parseInt(curATKBoosts)||0, nSPD=parseInt(curSPDBoosts)||0;
    const lvl=parseInt(boostLvl);
    const thp=parseFloat(tgtHP), tatk=parseFloat(tgtATK), tspd=parseFloat(tgtSPD);
    if([chp,catk,cspd,lvl,thp,tatk,tspd].some(v=>isNaN(v)))
    {
      setError("Fill in all boost fields with valid numbers.");
      setResult(null);
      return;
    }
    if(lvl<1||lvl>35)
    {
      setError("Level must be between 1 and 35."); setResult(null); return;
    }
    if(nHP<0||nATK<0||nSPD<0||(nHP+nATK+nSPD)>(lvl===35?37:lvl))
    {
      setError(`Current boosts (${nHP+nATK+nSPD}) can't exceed the boost slots for level ${lvl}.`);
      setResult(null);
      return;
    }

    // Derive true unboosted base stats from current (possibly already-boosted) stats.
    const bhp  = unboostPct(Math.round(chp), nHP);
    const batk = unboostPct(Math.round(catk), nATK);
    const bspd = unboostSpd(Math.round(cspd), nSPD);
    if(bhp===null||batk===null)
    {
      setError("Couldn't reconcile current stats with the boosts applied — double check the numbers.");
      setResult(null);
      return;
    }

    const res = solveBoostSpread(bhp,batk,bspd,thp,tatk,tspd,lvl===35&&nHP+nATK+nSPD>35?37:lvl,exactSpeed);
    if(!res)
    {
      setError("Could not compute a valid boost spread."); setResult(null); return;
    }
    setError(null);
    setResult({type:"boost",data:{...res, derivedBaseHP:bhp, derivedBaseATK:batk, derivedBaseSPD:bspd}});
  };
  const BOOST_SESSION_KEY = "paleo_jwa_boost_session";
  const boostSessionFields = {curHP,curATK,curSPD,curHPBoosts,curATKBoosts,curSPDBoosts,boostLvl,tgtHP,tgtATK,tgtSPD};
  // Offer to restore the last Boost Spread session once per app load (not on every visit to
  // this tab - state here persists across tab switches within a session anyway since
  // JWAScreen itself doesn't unmount, only RosterPanel does).
  useEffect(()=>{
    if(boostSessionPrompted)
      return;
    boostSessionPrompted = true;
    try
    {
      const raw = localStorage.getItem(BOOST_SESSION_KEY);
      if(raw)
      {
        const saved = JSON.parse(raw);
        if(saved && Object.values(saved).some(v=>v))
          setBoostSessionPrompt(saved);
      }
    }
    catch
    {
      // ignore: storage unavailable (private mode or quota)
    }
  },[]);

  const loadBoostSession = () => {
    if(boostSessionPrompt)
    {
      const s = boostSessionPrompt;
      setCurHP(s.curHP||""); setCurATK(s.curATK||""); setCurSPD(s.curSPD||"");
      setCurHPBoosts(s.curHPBoosts||""); setCurATKBoosts(s.curATKBoosts||""); setCurSPDBoosts(s.curSPDBoosts||"");
      setBoostLvl(s.boostLvl||""); setTgtHP(s.tgtHP||""); setTgtATK(s.tgtATK||""); setTgtSPD(s.tgtSPD||"");
    }
    setBoostSessionPrompt(null);
  };
  const dismissBoostSession = () => setBoostSessionPrompt(null);
  useEffect(()=>{
    if(!Object.values(boostSessionFields).some(v=>v))
      return; // never overwrite a saved session with a blank one
    try
    {
      localStorage.setItem(BOOST_SESSION_KEY, JSON.stringify(boostSessionFields));
    }
    catch
    {
      // ignore: storage unavailable (private mode or quota)
    }
  },[curHP,curATK,curSPD,curHPBoosts,curATKBoosts,curSPDBoosts,boostLvl,tgtHP,tgtATK,tgtSPD]);
  // Calculates only while this tab is showing; hiding it clears the result (like switching tabs always did).
  useEffect(()=>{
    if(active)
    {
      scheduleRun();
      return;
    }
    clearTimeout(debounceRef.current);
    setPending(false);
    setResult(null);
    setError(null);
  }, [active,curHP,curATK,curSPD,curHPBoosts,curATKBoosts,curSPDBoosts,boostLvl,tgtHP,tgtATK,tgtSPD,exactSpeed]);

  const reset = () => {
    setCurHP("");setCurATK("");setCurSPD("");
    setCurHPBoosts("");setCurATKBoosts("");setCurSPDBoosts("");setBoostLvl("");
    setTgtHP("");setTgtATK("");setTgtSPD("");setExactSpeed(true);
    setResult(null);setError(null);
  };
  const dimIfPending = v => pending ? "..." : v;
  return (
    <div style={{display:active?"block":"none"}}>
      <div style={C.card}>
        {boostSessionPrompt && (
          <div style={C.modal} onClick={dismissBoostSession}>
            <div style={C.mbox} onClick={e=>e.stopPropagation()}>
              <div style={C.mtitle}>LOAD PREVIOUS SESSION?</div>
              <div style={{fontSize:"12px",color:P.text,lineHeight:"1.6",marginBottom:"4px"}}>
                Restore your last Boost Spread inputs (current stats, boosts, and target)?
              </div>
              <div style={{display:"flex",gap:"8px",marginTop:"16px"}}>
                <button style={{...C.mclose,marginTop:0,background:P.accent,color:P.bg,fontWeight:"bold"}} onClick={loadBoostSession}>YES, RESTORE</button>
                <button style={{...C.mclose,marginTop:0}} onClick={dismissBoostSession}>START FRESH</button>
              </div>
            </div>
          </div>
        )}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"10px",flexWrap:"wrap",gap:"8px"}}>
          <div style={{fontSize:"10px",color:P.accent,letterSpacing:"2px",fontWeight:"bold"}}>CURRENT STATS <span style={{color:P.dim,fontWeight:"normal"}}>(as shown in-game right now)</span></div>
          <button type="button" onClick={()=>{
            try
            {
              const raw = localStorage.getItem("paleo_jwa_copied_stats");
              if(!raw)
              {
                setPasteMsg("Nothing copied yet - use the copy button on a creature's Stat Simulator in Roster first."); setTimeout(()=>setPasteMsg(null),3000); return;
              }
              const s = JSON.parse(raw);
              setCurHP(String(s.hp??"")); setCurATK(String(s.dmg??"")); setCurSPD(String(s.spd??""));
              setCurHPBoosts(String(s.hpBoosts??0)); setCurATKBoosts(String(s.dmgBoosts??0)); setCurSPDBoosts(String(s.spdBoosts??0));
              setPasteMsg(`Pasted stats${s.name?" for "+s.name:""}.`); setTimeout(()=>setPasteMsg(null),2500);
            }
            catch
            {
              setPasteMsg("Couldn't read copied stats."); setTimeout(()=>setPasteMsg(null),2500);
            }
          }}
          style={{background:"none",border:`1px solid ${P.accent}`,color:P.accent,borderRadius:"4px",fontSize:"10px",letterSpacing:"1px",cursor:"pointer",padding:"6px 10px",fontFamily:"inherit"}}>
            &#128203; PASTE STATS
          </button>
        </div>
        {pasteMsg && <div style={{fontSize:"11px",color:P.dim,marginBottom:"10px",padding:"8px 12px",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px"}}>{pasteMsg}</div>}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
          <div>
            <label style={C.gridLabel}>HP</label>
            <input style={C.input} type="number" value={curHP} onChange={e=>setCurHP(e.target.value)}/>
          </div>
          <div>
            <label style={C.gridLabel}>ATTACK</label>
            <input style={C.input} type="number" value={curATK} onChange={e=>setCurATK(e.target.value)}/>
          </div>
          <div>
            <label style={C.gridLabel}>SPEED</label>
            <input style={C.input} type="number" value={curSPD} onChange={e=>setCurSPD(e.target.value)}/>
          </div>
        </div>
        <div style={{height:"12px"}}/>
        <div style={{fontSize:"10px",color:P.accent,letterSpacing:"2px",fontWeight:"bold",marginBottom:"10px"}}>CURRENT BOOSTS ALREADY APPLIED</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
          <div>
            <label style={C.gridLabel}>HP</label>
            <input style={C.input} type="number" value={curHPBoosts} onChange={e=>setCurHPBoosts(e.target.value)}/>
          </div>
          <div>
            <label style={C.gridLabel}>ATTACK</label>
            <input style={C.input} type="number" value={curATKBoosts} onChange={e=>setCurATKBoosts(e.target.value)}/>
          </div>
          <div>
            <label style={C.gridLabel}>SPEED</label>
            <input style={C.input} type="number" value={curSPDBoosts} onChange={e=>setCurSPDBoosts(e.target.value)}/>
          </div>
        </div>
        <div style={{height:"12px"}}/>
        <label style={C.label}>CREATURE LEVEL <span style={{color:P.dim}}>(= max boost slots)</span></label>
        <input style={C.input} type="number" value={boostLvl} onChange={e=>setBoostLvl(e.target.value)}/>

        <div style={{fontSize:"10px",color:P.accent,letterSpacing:"2px",fontWeight:"bold",margin:"18px 0 10px"}}>TARGET STATS</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
          <div>
            <label style={C.gridLabel}>HP</label>
            <input style={C.input} type="number" value={tgtHP} onChange={e=>setTgtHP(e.target.value)}/>
          </div>
          <div>
            <label style={C.gridLabel}>ATTACK</label>
            <input style={C.input} type="number" value={tgtATK} onChange={e=>setTgtATK(e.target.value)}/>
          </div>
          <div>
            <label style={C.gridLabel}>SPEED</label>
            <input style={C.input} type="number" value={tgtSPD} onChange={e=>setTgtSPD(e.target.value)}/>
          </div>
        </div>

        <div style={{display:"flex",alignItems:"center",gap:"8px",marginTop:"16px",cursor:"pointer"}} onClick={()=>setExactSpeed(v=>!v)}>
          <div style={{width:"20px",height:"20px",borderRadius:"4px",border:`1px solid ${P.border}`,background:exactSpeed?P.accent:"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            {exactSpeed && <span style={{color:P.bg,fontSize:"13px",fontWeight:"bold"}}>&#10003;</span>}
          </div>
          <span style={{fontSize:"12px",color:P.text}}>Hit speed target exactly <span style={{color:P.dim}}>(speed is flat +2/boost)</span></span>
        </div>

        <div style={C.btnRow}>
          <button style={C.btnS} onClick={reset}>RESET</button>
        </div>
      </div>

      {error&&<div style={C.eb}>&#9888; {error}</div>}

      {result&&result.type==="boost"&&(
        <div style={C.res}>
          <div style={{fontSize:"11px",color:P.dim,letterSpacing:"2px",marginBottom:"14px",textAlign:"center"}}>
            {dimIfPending(`${result.data.totalUsed} / ${boostLvl} BOOST SLOTS USED`)}
          </div>

          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${P.border}`}}>
            <span style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>HP BOOSTS</span>
            <span style={{fontSize:"15px",fontWeight:"bold",color:P.accent}}>{dimIfPending(result.data.hpBoosts)}</span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${P.border}`}}>
            <span style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>ATTACK BOOSTS</span>
            <span style={{fontSize:"15px",fontWeight:"bold",color:P.accent}}>{dimIfPending(result.data.atkBoosts)}</span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${P.border}`}}>
            <span style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>SPEED BOOSTS</span>
            <span style={{fontSize:"15px",fontWeight:"bold",color:P.accent}}>{dimIfPending(result.data.spdBoosts)}</span>
          </div>

          <div style={{height:"16px"}}/>
          <div style={{fontSize:"10px",color:P.dim,letterSpacing:"1px",marginBottom:"8px"}}>RESULTING STATS</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${P.border}`}}>
            <span style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>HP</span>
            <span style={{fontSize:"15px",fontWeight:"bold",color:result.data.hpHit?P.accent:"#FF6B6B"}}>{dimIfPending(result.data.hp.toFixed(1))} <span style={{color:P.dim,fontWeight:"normal",fontSize:"11px"}}>/ {tgtHP}</span></span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${P.border}`}}>
            <span style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>ATTACK</span>
            <span style={{fontSize:"15px",fontWeight:"bold",color:result.data.atkHit?P.accent:"#FF6B6B"}}>{dimIfPending(result.data.atk.toFixed(1))} <span style={{color:P.dim,fontWeight:"normal",fontSize:"11px"}}>/ {tgtATK}</span></span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0"}}>
            <span style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>SPEED</span>
            <span style={{fontSize:"15px",fontWeight:"bold",color:result.data.spdHit?P.accent:"#FF6B6B"}}>{dimIfPending(result.data.spd)} <span style={{color:P.dim,fontWeight:"normal",fontSize:"11px"}}>/ {tgtSPD}</span></span>
          </div>

          {result.data.allHit ? (
            <div style={{marginTop:"16px",padding:"10px",background:P.accent+"22",border:`1px solid ${P.accent}`,borderRadius:"4px",textAlign:"center"}}>
              <span style={{color:P.accent,fontSize:"12px",fontWeight:"bold"}}>ALL TARGETS REACHED</span>
            </div>
          ) : (
            <div style={{marginTop:"16px",padding:"10px",background:"#1a0d0d",border:"1px solid #5a1a1a",borderRadius:"4px"}}>
              <div style={{color:"#FF6B6B",fontSize:"12px",fontWeight:"bold",textAlign:"center"}}>
                TARGETS NOT FULLY REACHABLE AT THIS LEVEL
              </div>
              <div style={{color:P.dim,fontSize:"11px",marginTop:"6px",textAlign:"center"}}>
                HP/ATK boosted to closest match of target ratio.{" "}
                {result.data.levelsNeeded!=null
                  ? <>Level up <strong style={{color:P.text}}>{result.data.levelsNeeded}</strong> more time{result.data.levelsNeeded===1?"":"s"} to reach all targets.</>
                  : <>Targets may be unreachable even with significant leveling.</>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

let boostSessionPrompted = false; // resets only on a full page/artifact reload
// --- JWA Screen ---
// --- Boost Spread Calculator Logic ---
function boostedPct(base, n)
{
  return Math.floor(base * (1 + 0.025*n));
}
function boostedSpd(base, n)
{
  return base + 2*n;
}

// Inverse of boostedSpd: given the current (boosted) speed and boosts applied, recover base.
function unboostSpd(current, n)
{
  return current - 2*n;
}

// Inverse of boostedPct: given the current (boosted) HP/ATK and boosts applied, recover the
// unboosted base. Floor() makes simple division unsafe, so we search a small window around
// the estimate for the exact integer base that floors to the given current value.
function unboostPct(current, n)
{
  if(n===0)
    return current;
  const mult = 1 + 0.025*n;
  const approx = Math.round(current / mult);
  for(let delta=-3; delta<=3; delta++)
  {
    const cand = approx + delta;
    if(cand<=0)
      continue;
    if(boostedPct(cand, n) === current)
      return cand;
  }
  return null;
}

function minBoostsSpd(base, target)
{
  if(target<=base)
    return 0;
  let n=0;
  while(boostedSpd(base,n) < target)
  {
    n++; if(n>400)
      return null;
  }
  return n;
}

// Core solver: given bases, targets, max boost slots, and whether speed is locked exact.
function solveBoostSpread(baseHP, baseATK, baseSPD, targetHP, targetATK, targetSPD, maxBoosts, exactSpeed)
{
  let spdBoosts = 0;
  let remaining = maxBoosts;
  if(exactSpeed)
  {
    const n = minBoostsSpd(baseSPD, targetSPD);
    if(n===null)
      return null;
    spdBoosts = Math.min(n, maxBoosts);
    remaining = maxBoosts - spdBoosts;
  }

  const targetRatio = targetATK>0 ? targetHP/targetATK : Infinity;
  // Search all HP/ATK splits of `remaining` boosts, pick the one whose resulting
  // HP:ATK ratio is closest to the target's HP:ATK ratio.
  let best=null;
  for(let h=0; h<=remaining; h++)
  {
    const a = remaining-h;
    const hp = boostedPct(baseHP,h);
    const atk = boostedPct(baseATK,a);
    if(atk<=0)
      continue;
    const ratio = hp/atk;
    const dev = Math.abs(ratio-targetRatio) - (hp>=targetHP && atk>=targetATK ? 1e9 : 0);
    if(best===null || dev<best.dev)
      best = {dev,h,a,hp,atk,ratio};
  }
  if(!best)
    return null;

  const finalSpd = boostedSpd(baseSPD, spdBoosts);
  const hpHit  = best.hp  >= targetHP;
  const atkHit = best.atk >= targetATK;
  const spdHit = !exactSpeed || finalSpd >= targetSPD;
  const allHit = hpHit && atkHit && spdHit;
  // If targets are NOT all reachable at this level, estimate levels needed.
  // Leveling adds 5% compounding to HP/ATK (not speed) AND adds +1 max boost slot per level.
  let levelsNeeded = null;
  if(!allHit)
  {
    let simHP=baseHP, simATK=baseATK, simSlots=maxBoosts, lvl=0;
    const spdNeeded = exactSpeed ? minBoostsSpd(baseSPD, targetSPD) : 0;
    while(maxBoosts + lvl <= 35)
    {
      // recompute best split at this sim level
      let simBest=null;
      const simRemaining = exactSpeed ? Math.max(simSlots - spdNeeded, 0) : simSlots;
      for(let h=0; h<=simRemaining; h++)
      {
        const a=simRemaining-h;
        const hp=boostedPct(simHP,h), atk=boostedPct(simATK,a);
        if(atk<=0)
          continue;
        const ratio=hp/atk, dev=Math.abs(ratio-targetRatio) - (hp>=targetHP && atk>=targetATK ? 1e9 : 0);
        if(simBest===null||dev<simBest.dev)
          simBest={hp,atk,dev};
      }
      const spdOK = simSlots >= spdNeeded;
      if(simBest && simBest.hp>=targetHP && simBest.atk>=targetATK && spdOK)
      {
        levelsNeeded = lvl;
        break;
      }
      lvl++;
      simHP = Math.floor(simHP*1.05); simATK = Math.floor(simATK*1.05); simSlots += 1;
    }
  }

  return {
    hpBoosts:best.h, atkBoosts:best.a, spdBoosts,
    hp:best.hp, atk:best.atk, spd:finalSpd,
    hpHit, atkHit, spdHit, allHit,
    totalUsed: best.h+best.a+spdBoosts,
    levelsNeeded,
  };
}
