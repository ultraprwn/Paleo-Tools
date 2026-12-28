import { useCallback, useEffect, useRef, useState } from "react";
import { CAT_BRONZE, CAT_GOLD, CAT_SILVER } from "../data/images.js";
import {
  JWA_DNA,
  JWA_RARITIES,
  JWA_START,
  jwaCalc,
  jwaCoinCost,
  jwaMaxLevel,
  jwaReverseDual,
  OMEGA_COINS,
  SHARED_COINS,
  sumEnhancements,
  sumOmegaEnh
} from "./costs.js";
import { jwaStyles } from "./styles.js";

export function LevelCostTab({P,active})
{
  const C = jwaStyles(P);
  const [calcDir,setCalcDir] = useState("forward"); // forward (know target) | reverse (know resources)
  const [rarity,setRarity]   = useState("common");
  const [start,setStart]     = useState("0");
  const [target,setTarget]   = useState("35");
  const [preDNA,setPreDNA]   = useState("0");
  const [revDNA,setRevDNA]   = useState("0");
  const [revCoin,setRevCoin] = useState("");     // "" means infinity
  const [revCap,setRevCap]   = useState("");     // "" means no cap
  const [curET,setCurET]     = useState(0);       // 0..5
  const [tgtET,setTgtET]     = useState(0);
  const [curE,setCurE]       = useState(0);       // omega track 0..5
  const [tgtE,setTgtE]       = useState(0);
  const [result,setResult]   = useState(null);
  const [error,setError]     = useState(null);
  const [pending,setPending] = useState(false);
  const debounceRef = useRef(null);
  const minLvl=JWA_START[rarity], maxLvl=jwaMaxLevel(rarity);
  const showEnh = parseInt(start)>=30 && (rarity==="unique"||rarity==="apex");
  const showOmegaEnh = rarity==="omega";
  // --- Debounced live calculation ---
  const scheduleRun = useCallback(() => {
    setPending(true);
    if(debounceRef.current)
      clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      runCalc();
      setPending(false);
    }, 500);
  }, [calcDir,rarity,start,target,preDNA,revDNA,revCoin,revCap,curET,tgtET,curE,tgtE]);
  const runCalc = () => {
    calcDir==="forward" ? doCalc() : doReverse();
  };
  const doCalc = () => {
    const s=parseInt(start), t=parseInt(target), p=parseInt(preDNA)||0;
    if(isNaN(s)||isNaN(t))
    {
      setError("Enter valid start and target levels.");setResult(null);return;
    }
    if(s>t)
    {
      setError("Target level can't be lower than start level.");setResult(null);return;
    }
    if(s<0||s!==0&&s<minLvl||t>maxLvl)
    {
      setError(`Valid range for ${rarity}: level 0 (locked) to ${maxLvl}.`);setResult(null);return;
    }
    const total=jwaCalc(rarity,s,t);
    if(total===null)
    {
      setError("Invalid level selections.");setResult(null);return;
    }
    const coin=jwaCoinCost(rarity,s,t);
    let enh=null;
    if(showEnh)

      enh=sumEnhancements(rarity,curET,tgtET);

    let omegaEnh=null;
    if(showOmegaEnh)

      omegaEnh=sumOmegaEnh(curE,tgtE);

    const dnaTotal = total + (enh?enh.dna:0) + (omegaEnh||0);
    const coinTotal = coin.total + (enh?enh.coin:0);
    setError(null);
    setResult({type:"calc",data:{
      total:dnaTotal, base:total, enhDna:enh?enh.dna:0, omegaEnhDna:omegaEnh||0,
      needed:p>=dnaTotal?0:dnaTotal-p, extra:p>=dnaTotal?p-dnaTotal:0, sufficient:p>=dnaTotal,
      coin:coinTotal, enh, omegaEnh,
    }});
  };
  const doReverse = () => {
    const s=parseInt(start), d=parseInt(revDNA);
    const coinRaw = revCoin.trim();
    const coinAvail = coinRaw==="" ? Infinity : (parseInt(coinRaw)||0);
    const capRaw = revCap.trim();
    const cap = capRaw==="" ? null : parseInt(capRaw);
    if(isNaN(s))
    {
      setError("Enter a valid start level.");setResult(null);return;
    }
    if(isNaN(d)||d<0)
    {
      setError("Enter a valid DNA amount.");setResult(null);return;
    }
    if(s<0||(s!==0&&s<minLvl)||s>=maxLvl)
    {
      setError(`Valid start range for ${rarity}: level 0 (locked) to ${maxLvl-1}.`);setResult(null);return;
    }
    if(cap!=null && (cap<=s||cap<minLvl||cap>maxLvl))
    {
      setError(`Target cap must be between ${Math.max(s+1,minLvl)} and ${maxLvl}.`);setResult(null);return;
    }

    const r=jwaReverseDual(rarity,s,d,coinAvail,cap);
    if(!r)
    {
      setError("Invalid inputs.");setResult(null);return;
    }

    // Bottleneck: walk forward level-by-level from the stop point, accumulating how much
    // MORE of the blocking resource would be needed to keep going — until either the target
    // cap is reached or the other resource would itself run out (whichever comes first).
    let bottleneck=null;
    if(r.stoppedBy && r.stoppedBy!=="both")
    {
      const dnaArr=JWA_DNA[rarity], coinArr = rarity==="omega" ? OMEGA_COINS : SHARED_COINS;
      const base=JWA_START[rarity];
      let i=r.level===0 ? 0 : r.level-base;
      const stopIndex = cap!=null ? cap-base : dnaArr.length;
      let extraDna=r.level===0 ? jwaCalc(rarity,0,base) : 0, extraCoin=0;
      let simDna = r.dnaLeft;
      let simCoin = r.coinLeft; // other resource balance, only tracked if finite
      while(i<dnaArr.length && i<stopIndex)
      {
        const dCost=dnaArr[i];
        const coinIdx=(base+i)-1; // coin table is absolute-level indexed, NOT rarity-relative like DNA
        const cCost=coinArr[coinIdx] ?? coinArr[coinArr.length-1];
        if(r.stoppedBy==="dna")
        {
          // other resource is coin — stop early if coin would also be exhausted here
          if(simCoin!==Infinity && simCoin<cCost)
            break;
          extraDna += dCost;
          if(simCoin!==Infinity)
            simCoin -= cCost;
        }
        else
        {
          if(simDna<dCost)
            break;
          simDna -= dCost; extraCoin += cCost;
        }

        i++;
      }
      const amount = Math.max(0, r.stoppedBy==="dna" ? extraDna-r.dnaLeft : extraCoin-r.coinLeft);
      bottleneck = {resource:r.stoppedBy, amount};
    }

    // enhancement tracks not applied to reverse mode per spec scope
    setError(null);
    setResult({type:"reverse",data:{...r,start:s,coinAvailWasInfinite:coinAvail===Infinity,bottleneck,cap}});
  };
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
  }, [active,calcDir,rarity,start,target,preDNA,revDNA,revCoin,revCap,curET,tgtET,curE,tgtE]);

  const reset = () => {
    setStart("0");setTarget("35");setPreDNA("0");setRevDNA("0");setRevCoin("");setRevCap("");
    setCurET(0);setTgtET(0);setCurE(0);setTgtE(0);
    setResult(null);setError(null);
  };
  const dimIfPending = v => pending ? "..." : v;
  return (
    <div style={{display:active?"block":"none"}}>
      <style>{`
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type=number] {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      `}</style>
      <div style={C.card}>
        <label style={C.label}>RARITY</label>
        <div style={{display:"flex",flexWrap:"wrap",gap:"8px",marginTop:"4px"}}>
          {JWA_RARITIES.map(r=>(
            <button key={r} style={C.rarBtn(rarity===r)} onClick={()=>{setRarity(r);setResult(null);}}>
              {r.toUpperCase()}
            </button>
          ))}
        </div>
        <div style={{height:"14px"}}/>
        <div style={{display:"flex",gap:"0",marginBottom:"14px",border:`1px solid ${P.border}`,borderRadius:"6px",overflow:"hidden"}}>
          {[["forward","I KNOW MY TARGET"],["reverse","I KNOW MY RESOURCES"]].map(([d,label])=>(
            <button key={d} onClick={()=>setCalcDir(d)}
              style={{flex:1,padding:"9px",border:"none",fontFamily:"inherit",fontSize:"10px",letterSpacing:"0.5px",cursor:"pointer",
                background:calcDir===d?P.accent:"transparent",color:calcDir===d?P.bg:P.header,fontWeight:calcDir===d?"bold":"normal"}}>
              {label}
            </button>
          ))}
        </div>

        {calcDir==="forward" ? (
          <>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px"}}>
              <div>
                <label style={C.gridLabel}>START LEVEL <span style={{color:P.dim}}>(0=locked, {minLvl}-{maxLvl-1})</span></label>
                <input style={C.input} type="number" value={start} onChange={e=>setStart(e.target.value)}/>
              </div>
              <div>
                <label style={C.gridLabel}>TARGET LEVEL <span style={{color:P.dim}}>(max {maxLvl})</span></label>
                <input style={C.input} type="number" value={target} onChange={e=>setTarget(e.target.value)}/>
              </div>
            </div>
            <div style={{height:"12px"}}/>
            <label style={C.label}>CURRENT DNA <span style={{color:P.dim}}>-- optional</span></label>
            <input style={C.input} type="number" value={preDNA} onChange={e=>setPreDNA(e.target.value)}/>

            {showEnh && (
              <>
                <div style={{height:"16px"}}/>
                <label style={C.label}>ENHANCEMENT TRACK &mdash; CURRENT</label>
                <div style={{display:"flex",gap:"6px"}}>
                  {[0,1,2,3,4,5].map(n=>(
                    <button key={n} style={C.etBtn(curET===n,false)} onClick={()=>setCurET(n)}>{n===0?"NONE":`ET${n}`}</button>
                  ))}
                </div>
                <div style={{height:"10px"}}/>
                <label style={C.label}>ENHANCEMENT TRACK &mdash; TARGET</label>
                <div style={{display:"flex",gap:"6px"}}>
                  {[1,2,3,4,5].map(n=>(
                    <button key={n} style={C.etBtn(tgtET===n,n>curET&&n<=tgtET)} onClick={()=>setTgtET(t=>t===n?0:n)}>{`ET${n}`}</button>
                  ))}
                </div>
              </>
            )}

            {showOmegaEnh && (
              <>
                <div style={{height:"16px"}}/>
                <label style={C.label}>ENHANCEMENT TABLE &mdash; CURRENT</label>
                <div style={{display:"flex",gap:"6px"}}>
                  {[0,1,2,3,4,5].map(n=>(
                    <button key={n} style={C.etBtn(curE===n,false)} onClick={()=>setCurE(n)}>{n===0?"NONE":`E${n}`}</button>
                  ))}
                </div>
                <div style={{height:"10px"}}/>
                <label style={C.label}>ENHANCEMENT TABLE &mdash; TARGET</label>
                <div style={{display:"flex",gap:"6px"}}>
                  {[1,2,3,4,5].map(n=>(
                    <button key={n} style={C.etBtn(tgtE===n,n>curE&&n<=tgtE)} onClick={()=>setTgtE(t=>t===n?0:n)}>{`E${n}`}</button>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px"}}>
              <div>
                <label style={C.gridLabel}>START LEVEL <span style={{color:P.dim}}>(0=locked)</span></label>
                <input style={C.input} type="number" value={start} onChange={e=>setStart(e.target.value)}/>
              </div>
              <div>
                <label style={C.gridLabel}>TARGET CAP <span style={{color:P.dim}}>-- optional</span></label>
                <input style={C.input} type="number" value={revCap} onChange={e=>setRevCap(e.target.value)} placeholder="none"/>
              </div>
            </div>
            <div style={{height:"12px"}}/>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px"}}>
              <div>
                <label style={C.gridLabel}>DNA AVAILABLE</label>
                <input style={C.input} type="number" value={revDNA} onChange={e=>setRevDNA(e.target.value)}/>
              </div>
              <div>
                <label style={C.gridLabel}>COIN AVAILABLE <span style={{color:P.dim}}>(&#8734; if blank)</span></label>
                <input style={C.input} type="number" value={revCoin} onChange={e=>setRevCoin(e.target.value)} placeholder="&#8734;"/>
              </div>
            </div>
          </>
        )}

        <div style={C.btnRow}>
          <button style={C.btnS} onClick={reset}>RESET</button>
        </div>
      </div>

      {error&&<div style={C.eb}>&#9888; {error}</div>}

      {result&&result.type==="calc"&&(
        <div style={C.res}>
          <div style={{fontSize:"11px",color:P.dim,letterSpacing:"2px",marginBottom:"8px"}}>
            {rarity.toUpperCase()} &nbsp;|&nbsp; LVL {dimIfPending(start)} &#8594; {dimIfPending(target)}
          </div>
          {result.data.sufficient?(
            <>
              <div style={{fontSize:"28px",color:P.accent,fontWeight:"bold",letterSpacing:"2px",margin:"8px 0"}}>{dimIfPending("SUFFICIENT")}</div>
              <div style={{fontSize:"14px",color:P.text}}>Total needed: <strong>{dimIfPending(result.data.total.toLocaleString())}</strong> DNA</div>
              <div style={{fontSize:"13px",color:P.dim,marginTop:"6px"}}>You have <strong style={{color:P.accent}}>{dimIfPending(result.data.extra.toLocaleString())}</strong> extra DNA</div>
            </>
          ):(
            <>
              <div style={{fontSize:"38px",fontWeight:"bold",color:P.accent,letterSpacing:"2px",margin:"8px 0"}}>{dimIfPending(result.data.needed.toLocaleString())}</div>
              <div style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>DNA NEEDED</div>
              <div style={{fontSize:"12px",color:P.text,marginTop:"10px"}}>Total cost: <strong>{dimIfPending(result.data.total.toLocaleString())}</strong> &nbsp;|&nbsp; You have: <strong>{(parseInt(preDNA)||0).toLocaleString()}</strong></div>
            </>
          )}
          <div style={{fontSize:"12px",color:"#FFD700",marginTop:"10px",paddingTop:"10px",borderTop:`1px solid ${P.border}`}}>
            Coin cost: <strong>{dimIfPending(result.data.coin.toLocaleString())}</strong> coins
          </div>
          {result.data.enh && (
            <div style={{marginTop:"12px",paddingTop:"12px",borderTop:`1px solid ${P.border}`,textAlign:"left"}}>
              <div style={{fontSize:"10px",color:P.dim,letterSpacing:"1px",marginBottom:"8px"}}>ENHANCEMENT COST ({curET===0?"NONE":`ET${curET}`} &#8594; ET{tgtET})</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:"12px"}}>
                {result.data.enh.bronze>0&&<div style={C.catRow}>{result.data.enh.bronze}<img src={CAT_BRONZE} alt="bronze" style={{width:"18px",height:"18px",marginLeft:"3px"}}/></div>}
                {result.data.enh.silver>0&&<div style={C.catRow}>{result.data.enh.silver}<img src={CAT_SILVER} alt="silver" style={{width:"18px",height:"18px",marginLeft:"3px"}}/></div>}
                {result.data.enh.gold>0&&<div style={C.catRow}>{result.data.enh.gold}<img src={CAT_GOLD} alt="gold" style={{width:"18px",height:"18px",marginLeft:"3px"}}/></div>}
              </div>
            </div>
          )}
        </div>
      )}

      {result&&result.type==="reverse"&&(
        <div style={C.res}>
          <div style={{fontSize:"11px",color:P.dim,letterSpacing:"2px",marginBottom:"8px"}}>
            {rarity.toUpperCase()} &nbsp;|&nbsp; LVL {dimIfPending(start)} &#8594; {result.data.cap?`CAP ${result.data.cap}`:"NO CAP"}
          </div>
          <div style={{fontSize:"38px",fontWeight:"bold",color:P.accent,letterSpacing:"2px",margin:"8px 0"}}>
            {dimIfPending("LVL "+result.data.level)}
          </div>
          <div style={{fontSize:"12px",color:P.dim,letterSpacing:"1px"}}>MAX REACHABLE LEVEL</div>
          <div style={{fontSize:"12px",color:P.text,marginTop:"10px"}}>
            DNA spent: <strong>{result.data.dnaSpent.toLocaleString()}</strong> &nbsp;|&nbsp; DNA left: <strong style={{color:P.accent}}>{result.data.dnaLeft.toLocaleString()}</strong>
          </div>
          <div style={{fontSize:"12px",color:"#FFD700",marginTop:"6px"}}>
            Coin spent: <strong>{result.data.coinSpent.toLocaleString()}</strong>
            {!result.data.coinAvailWasInfinite && <> &nbsp;|&nbsp; Coin left: <strong>{result.data.coinLeft.toLocaleString()}</strong></>}
          </div>
          {result.data.bottleneck && (
            <div style={{marginTop:"12px",paddingTop:"12px",borderTop:`1px solid ${P.border}`}}>
              <div style={{fontSize:"12px",color:"#FF6B6B",fontWeight:"bold"}}>
                Out Of {result.data.bottleneck.resource==="dna"?"DNA":"Coins"}
              </div>
              <div style={{fontSize:"11px",color:P.dim,marginTop:"4px"}}>
                Need <strong style={{color:P.text}}>{result.data.bottleneck.amount.toLocaleString()}</strong> more {result.data.bottleneck.resource==="dna"?"DNA":"coins"} to continue.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
