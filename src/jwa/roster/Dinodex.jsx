import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ICON_ARMOR,
  ICON_CRIT,
  ICON_CRITDMG,
  ICON_DAMAGE,
  ICON_HP,
  ICON_RES_AFFLICTION,
  ICON_RES_CRIT_REDUCTION,
  ICON_RES_DAZE,
  ICON_RES_DOT,
  ICON_RES_HEAL_REDUCTION,
  ICON_RES_REDUCED_ARMOR,
  ICON_RES_REDUCED_DAMAGE,
  ICON_RES_REND,
  ICON_RES_SPEED_DECREASE,
  ICON_RES_STUN,
  ICON_RES_SWAP_PREVENTION,
  ICON_RES_TAUNT,
  ICON_RES_VULNERABLE,
  ICON_RES100_AFFLICTION,
  ICON_RES100_CRIT_REDUCTION,
  ICON_RES100_DAZE,
  ICON_RES100_DOT,
  ICON_RES100_HEAL_REDUCTION,
  ICON_RES100_REDUCED_ARMOR,
  ICON_RES100_REDUCED_DAMAGE,
  ICON_RES100_REND,
  ICON_RES100_SPEED_DECREASE,
  ICON_RES100_STUN,
  ICON_RES100_SWAP_PREVENTION,
  ICON_RES100_TAUNT,
  ICON_RES100_VULNERABLE,
  ICON_SPEED
} from "../../data/images.js";
import {
  fuseDnaFloorToMax,
  JWA_START,
  jwaCalc,
  jwaCoinCost,
  jwaMaxLevel,
  RARITY_KEY,
  sumEnhancements,
  sumOmegaEnh
} from "../costs.js";
import {
  evaluateJwaCriteria,
  getJwaAbilityMap,
  getJwaRoster,
  getOmegaTraining,
  parseJwaFormula
} from "./rosterData.js";
import { ChipList } from "../../shared/ChipList.jsx";
import { getHighlightedDescriptionText, HighlightedDescription } from "../../shared/HighlightedDescription.jsx";
import {
  evaluateSearchQuery,
  findCreatureByName,
  jwaRowId,
  splitSemiList,
  stripDnaSuffix,
  tokenizeSearchQuery
} from "../../shared/utils.js";

export function Dinodex({P,C,active,clearKey})
{
  const {header, creatures} = useMemo(()=>getJwaRoster(), []);
  const rosterByName = useMemo(()=>{
    const m = {};
    for(const c of creatures)
      m[c.name.trim().toUpperCase()] = c.row;
    return m;
  },[creatures]);
  const omegaTrainingMap = useMemo(()=>getOmegaTraining(), []);
  const abilityMap = useMemo(()=>getJwaAbilityMap(), []);
  const jwaNC = useMemo(()=>{
    const colIdx = {}; header.forEach((h,i)=>{ colIdx[h]=i; });
    const m = {};
    for(const c of creatures)

      m[c.name] = {
        HP: +c.row[colIdx["HP"]]||0, DMG: +c.row[colIdx["Damage"]]||0, SPD: +c.row[colIdx["Speed"]]||0,
        ARM: +c.row[colIdx["Armor"]]||0, CRIT: +c.row[colIdx["Crit %"]]||0, CDMG: +c.row[colIdx["Crit Dmg %"]]||0,
      };

    return m;
  },[creatures,header]);
  const [search,setSearch] = useState("");
  const [jwaFormula,setJwaFormula] = useState("");
  const [jwaCriteria,setJwaCriteria] = useState("");
  const [expandedCreature,setExpandedCreature] = useState(null);
  const [scrollTarget,setScrollTarget] = useState(null);
  const [navMsg,setNavMsg] = useState(null);
  // Jump to a creature named in a Fuses Into/Ingredients chip: clear any search filter so it's
  // visible, auto-expand it, and scroll it into view.
  const navigateToCreature = useCallback((rawName)=>{
    const target = findCreatureByName(creatures, rawName, c=>c.name);
    if(!target)
    {
      setNavMsg(`"${stripDnaSuffix(rawName)||rawName.trim()}" isn't in the roster.`);
      setTimeout(()=>setNavMsg(null),3000);
      return;
    }
    setSearch(""); setJwaCriteria("");
    setExpandedCreature(target.name);
    setScrollTarget(target.name);
  },[creatures]);
  useEffect(()=>{
    if(!scrollTarget)
      return;
    const el = document.getElementById(jwaRowId(scrollTarget));
    if(el)
      el.scrollIntoView({behavior:"smooth",block:"center"});
    setScrollTarget(null);
  },[scrollTarget]);
  useEffect(()=>{ setSearch(""); },[clearKey]);
  const jwaScorer = useMemo(()=> jwaFormula.trim() ? parseJwaFormula(jwaFormula) : null, [jwaFormula]);
  const jwaCritTokens = useMemo(()=> jwaCriteria.trim() ? tokenizeSearchQuery(jwaCriteria.replace(/\s*([><=]=?)\s*/g,"$1"), {nonPairs:["HYBRID"]}) : [], [jwaCriteria]);
  const filteredCreatures = useMemo(()=>{
    const q = search.trim();
    const searchTokens = q ? tokenizeSearchQuery(q, {nonPairs:["HYBRID"]}) : null;
    let out = creatures.filter(c=>{
      const target = `${c.name} ${c.class} ${c.rarity} ${c.hybrid}`.toUpperCase();
      if(searchTokens && !evaluateSearchQuery(searchTokens, target))
        return false;
      if(jwaCritTokens.length && !evaluateJwaCriteria(jwaCritTokens, jwaNC[c.name], target))
        return false;
      return true;
    });
    if(jwaScorer)
    {
      out = out.map(c=>({...c, score: jwaScorer(jwaNC[c.name])}));
      out.sort((a,b)=>b.score-a.score);
    }
    return out;
  }, [creatures, search, jwaCritTokens, jwaScorer, jwaNC]);
  const rowStyle = (i,total,extra)=>({
    padding:"10px 12px",cursor:"pointer",background:i%2===0?P.surface:"transparent",
    borderBottom:(!extra&&i<total-1)?`1px solid ${P.border}`:"none",
  });
  return (
    <div style={{display:active?"block":"none"}}>
      <div style={{...C.card,marginTop:"12px",marginLeft:0,marginRight:0}}>
        <label style={C.label}>SCORE FORMULA <span style={{color:P.border}}>-- optional</span></label>
        <input style={{...C.input,width:"100%",boxSizing:"border-box"}} value={jwaFormula} onChange={e=>setJwaFormula(e.target.value)}
          placeholder="e.g. HP + 3.2*DMG"/>
        <div style={{height:"10px"}}/>
        <label style={C.label}>CRITERIA / FILTERS <span style={{color:P.border}}>-- optional</span></label>
        <input style={{...C.input,width:"100%",boxSizing:"border-box"}} value={jwaCriteria} onChange={e=>setJwaCriteria(e.target.value)}
          placeholder="e.g. ARM>=30 && !hybrid"/>
        {(jwaFormula.trim()||jwaCriteria.trim()) && (
          <button style={{...C.btnS,marginTop:"10px"}} onClick={()=>{setJwaFormula("");setJwaCriteria("");}}>RESET</button>
        )}
      </div>

      <input
        style={{...C.input,marginTop:"12px"}}
        value={search} onChange={e=>setSearch(e.target.value)}
        placeholder="e.g. epic !flock not hybrid"
      />

      {navMsg && (
        <div style={{marginTop:"8px",padding:"8px 12px",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",fontSize:"11px",color:P.dim}}>{navMsg}</div>
      )}

      <div style={{fontSize:"10px",color:P.dim,margin:"8px 0 4px"}}>
        {filteredCreatures.length} creature{filteredCreatures.length===1?"":"s"}
      </div>
      <div style={{border:`1px solid ${P.border}`,borderRadius:"6px",overflow:"hidden",background:P.surface}}>
        {filteredCreatures.length===0 ? (
          <div style={{padding:"24px",textAlign:"center",color:P.dim,fontSize:"12px"}}>No creatures matched.</div>
        ) : filteredCreatures.map((cr,i)=>{
          const isExp = expandedCreature===cr.name;
          return (
            <div key={cr.name+i}>
              <div id={jwaRowId(cr.name)} onClick={()=>setExpandedCreature(isExp?null:cr.name)} style={rowStyle(i,filteredCreatures.length,isExp)}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div>
                    <div style={{fontSize:"12px",color:P.text,fontWeight:"bold"}}>
                      {jwaScorer && <span style={{color:P.accent}}>#{i+1} </span>}{cr.name}
                    </div>
                    <div style={{fontSize:"10px",color:P.dim,marginTop:"2px"}}>
                      {cr.rarity} &middot; {cr.class} &middot; {cr.hybrid}
                      {jwaScorer && <span style={{color:P.accent,fontWeight:"bold"}}> &middot; SCORE {cr.score.toLocaleString(undefined,{maximumFractionDigits:2})}</span>}
                    </div>
                  </div>
                  <span style={{color:P.border,fontSize:"11px"}}>{isExp?"▾":"›"}</span>
                </div>
              </div>
              {isExp && (
                <CreatureExpandedCard cr={cr} header={header} omegaTrainingMap={omegaTrainingMap} abilityMap={abilityMap} rosterByName={rosterByName} onNavigate={navigateToCreature} P={P}/>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Arrow clicks: plain = 1 step, Shift = up to 5, Ctrl/Cmd = straight to the limit (max for up, 0 for down).
function arrowStep(e, available)
{
  return (e?.ctrlKey||e?.metaKey) ? available : Math.min(e?.shiftKey ? 5 : 1, available);
}

function StatBadge({label,val,color,glyph,icon,shield,P,muted})
{
  const hasVal = val!==undefined && val!==null && val!=="";
  const display = hasVal ? val : "0%";
  const dimmed = muted && (display==="0%" || display==="0");
  const [copied,setCopied] = useState(false);
  const copy = () => {
    if(!hasVal)
      return;
    navigator.clipboard?.writeText(String(display));
    setCopied(true); setTimeout(()=>setCopied(false),1000);
  };
  return (
    <div onClick={copy} title={hasVal?`Tap to copy ${label}`:undefined} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"6px",minWidth:"64px",cursor:hasVal?"pointer":"default"}}>
      {icon ? (
        <img src={icon} alt={label} style={shield
          ? {width:"46px",height:"58px",flexShrink:0,filter:dimmed?"grayscale(1) opacity(0.55)":"none"}
          : {width:"46px",height:"46px",borderRadius:"50%",flexShrink:0,opacity:dimmed?0.4:1}
        }/>
      ) : (
        <div style={{
          width:"46px",height:"46px",borderRadius:"50%",
          background:dimmed?P.surface:color,
          border:dimmed?`1px solid ${P.border}`:"none",
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:"18px",color:dimmed?P.border:"#fff",fontWeight:"bold",
          flexShrink:0,
        }}>
          {glyph}
        </div>
      )}
      <div style={{fontSize:"12px",fontWeight:"bold",color:copied?P.accent:(dimmed?P.dim:P.text)}}>{copied?"COPIED":display}</div>
    </div>
  );
}

function StatBadgeSection({title,items,P,muted})
{
  return (
    <div style={{marginBottom:"16px"}}>
      <div style={{fontSize:"10px",color:P.dim,letterSpacing:"1px",marginBottom:"10px"}}>{title}</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"12px"}}>
        {items.map((it,i)=>(
          <StatBadge key={i} {...it} P={P} muted={muted}/>
        ))}
      </div>
    </div>
  );
}

// Only HP and Damage scale with level in JWA (5% compounding per level). The bundled Dinodex
// stats are recorded at each creature's rarity FLOOR level (JWA_START), not at any max level -
// e.g. an Apex creature's listed HP/Damage is its level-26 (freshly-fused) stat - so leveling
// scales UP from that floor rather than down from a cap.
function leveledStat(baseAtFloorLevel, floorLevel, currentLevel)
{
  return baseAtFloorLevel * Math.pow(1.05, currentLevel - floorLevel);
}

function CreatureStatsSimulator({P,baseHP,baseDMG,baseSPD,baseArmor,baseCrit,baseCritDmg,rarity,creatureName,omegaTraining,onStatsChange,onProgressChange})
{
  const isOmega = rarity==="Omega";
  const key = RARITY_KEY[rarity] || "common";
  const floorLevel = JWA_START[key];
  const maxLevel = jwaMaxLevel(key);
  const canEnhance = key==="unique" || key==="apex"; // ETs are a Unique/Apex-only mechanic
  const [level,setLevel] = useState(floorLevel);
  const [toLevel,setToLevel] = useState(maxLevel);
  const [fromET,setFromET] = useState(0); // current enhancement tier (Unique/Apex), 0-5
  const [toET,setToET] = useState(0);     // target enhancement tier, for the cost calc below
  const [fromOmegaE,setFromOmegaE] = useState(0); // Omega's own separate DNA-only enhancement track, 0-5
  const [toOmegaE,setToOmegaE] = useState(0);
  const [hpBoosts,setHpBoosts] = useState(0);
  const [dmgBoosts,setDmgBoosts] = useState(0);
  const [spdBoosts,setSpdBoosts] = useState(0);
  const [copied,setCopied] = useState(false);
  const [trainPts,setTrainPts] = useState({health:0,damage:0,speed:0,armor:0,crit:0,critDamage:0});
  const hasTraining = isOmega && !!omegaTraining; // the bar-column training UI is Omega-only, full stop
  // Boosts are level-gated for every creature, not just Omegas: total boosts across HP+DMG+SPD
  // combined can't exceed the creature's level. The one exception is a level-35 Unique/Apex at
  // enhancement tier 3+, which gets +2 (37) - this does NOT apply to Omega or any other rarity,
  // since Omega's own "enhancement" track is an unrelated DNA-cost progression, not a boost buff.
  const e3BoostBonus = canEnhance && fromET>=3;
  const maxBoostTotal = e3BoostBonus && level===maxLevel ? level+2 : level;
  const boostTotal = hpBoosts+dmgBoosts+spdBoosts;
  // Omega training points are ALSO a shared pool: total across all 6 stats can't exceed 7*level,
  // on top of each stat's own individual cap from the training data.
  const maxTrainTotal = hasTraining ? 7*level : 0;
  const trainTotal = trainPts.health+trainPts.damage+trainPts.speed+trainPts.armor+trainPts.crit+trainPts.critDamage;
  // If the level (or enhancement tier) drops and current boosts no longer fit the new budget,
  // trim back down rather than silently exceeding it.
  useEffect(()=>{
    const cap = (canEnhance && level===maxLevel && fromET>=3) ? level+2 : level;
    if(level<30 && fromET)
      setFromET(0);
    let hp=hpBoosts, dmg=dmgBoosts, spd=spdBoosts, total=hp+dmg+spd;
    if(total>cap)
    {
      const trimSpd=Math.min(spd,total-cap); spd-=trimSpd; total-=trimSpd;
      const trimDmg=Math.min(dmg,total-cap); dmg-=trimDmg; total-=trimDmg;
      const trimHp=Math.min(hp,total-cap); hp-=trimHp;
      if(spd!==spdBoosts)
        setSpdBoosts(spd);
      if(dmg!==dmgBoosts)
        setDmgBoosts(dmg);
      if(hp!==hpBoosts)
        setHpBoosts(hp);
    }
  },[level,fromET]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(()=>{
    if(!hasTraining)
      return;
    const cap = 7*level;
    const order = ["critDamage","crit","armor","speed","damage","health"];
    let pts={...trainPts}, total=order.reduce((s,k)=>s+pts[k],0);
    if(total>cap)
    {
      for(const k of order)
      {
        if(total<=cap)
          break;
        const trim=Math.min(pts[k],total-cap);
        pts[k]-=trim; total-=trim;
      }
      setTrainPts(pts);
    }
  },[level]); // eslint-disable-line react-hooks/exhaustive-deps

  const hpNum=Number(baseHP)||0, dmgNum=Number(baseDMG)||0, spdNum=Number(baseSPD)||0;
  const armorNum=Number(baseArmor)||0, critNum=Number(baseCrit)||0, critDmgNum=Number(baseCritDmg)||0;
  const trainedHP = hasTraining ? hpNum+omegaTraining.increments.health*trainPts.health : hpNum;
  const trainedDMG = hasTraining ? dmgNum+omegaTraining.increments.damage*trainPts.damage : dmgNum;
  const trainedSPD = hasTraining ? spdNum+omegaTraining.increments.speed*trainPts.speed : spdNum;
  const trainedArmor = hasTraining ? armorNum+omegaTraining.increments.armor*trainPts.armor : armorNum;
  const trainedCrit = hasTraining ? critNum+omegaTraining.increments.crit*trainPts.crit : critNum;
  const trainedCritDmg = hasTraining ? critDmgNum+omegaTraining.increments.critDamage*trainPts.critDamage : critDmgNum;
  const leveledHP = isOmega ? trainedHP : leveledStat(hpNum, floorLevel, level);
  const leveledDMG = isOmega ? trainedDMG : leveledStat(dmgNum, floorLevel, level);
  const finalHP = Math.round(leveledHP * (fromET>=2 ? 1.1 : 1) * (1 + 0.025*hpBoosts));
  const finalDMG = Math.round(leveledDMG * (fromET>=4 ? 1.1 : 1) * (1 + 0.025*dmgBoosts));
  const finalSPD = Math.round((isOmega?trainedSPD:spdNum) + 2*spdBoosts + (fromET>=1 ? 2 : 0));
  const finalArmor = Math.round(trainedArmor);
  const finalCrit = Math.round(trainedCrit);
  const finalCritDmg = Math.round(trainedCritDmg);
  useEffect(()=>{
    onStatsChange?.({
      finalHP,finalDMG,finalSPD,finalArmor,finalCrit,finalCritDmg,
      level,enhancementTier:fromET,toLevel,toEnhancementTier:toET,
      fromOmegaEnhancement:fromOmegaE,toOmegaEnhancement:toOmegaE,
      hpBoosts,dmgBoosts,spdBoosts,boostTotal,maxBoostTotal,
      trainPts:{...trainPts},trainTotal,maxTrainTotal,hasTraining,
    });
  },[finalHP,finalDMG,finalSPD,finalArmor,finalCrit,finalCritDmg,level,fromET,toLevel,toET,fromOmegaE,toOmegaE,hpBoosts,dmgBoosts,spdBoosts,boostTotal,maxBoostTotal,trainPts,trainTotal,maxTrainTotal,hasTraining]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{
    onProgressChange?.({level,enhancementTier:fromET});
  },[level,fromET]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setLevel(floorLevel); setToLevel(maxLevel); setFromET(0); setToET(0); setFromOmegaE(0); setToOmegaE(0); setHpBoosts(0); setDmgBoosts(0); setSpdBoosts(0); setTrainPts({health:0,damage:0,speed:0,armor:0,crit:0,critDamage:0}); };
  const copyAll = () => {
    const text = `${creatureName||"Creature"} — LV ${level} | HP ${finalHP} | DMG ${finalDMG} | SPD ${finalSPD}`;
    navigator.clipboard?.writeText(text);
    try
    {
      localStorage.setItem("paleo_jwa_copied_stats", JSON.stringify({name:creatureName,level,hp:finalHP,dmg:finalDMG,spd:finalSPD,hpBoosts,dmgBoosts,spdBoosts,time:Date.now()}));
    }
    catch
    {
      // ignore: storage unavailable (private mode or quota)
    }
    setCopied(true); setTimeout(()=>setCopied(false),1500);
  };
  // Bigger tap targets throughout - the old 2px-padding/11px-font arrows were too small to hit
  // reliably. 32px minimum square hit area now, per standard mobile touch-target guidance.
  const arrowStyle = disabled => ({background:"none",border:"none",color:disabled?P.border:P.header,cursor:disabled?"default":"pointer",padding:"8px",margin:"-6px",lineHeight:1,fontSize:"14px",minWidth:"32px",minHeight:"32px",display:"flex",alignItems:"center",justifyContent:"center"});
  const PER_STAT_BOOST_CAP = 20; // independent of the shared level-based total budget
  const boostRoom = n => Math.max(0,Math.min(PER_STAT_BOOST_CAP-n, maxBoostTotal-boostTotal));
  const incBoost = (n,setN) => (e) => {
    const step = arrowStep(e, boostRoom(n));
    if(step>0)
      setN(b=>b+step);
  };
  const decBoost = (n,setN) => (e) => {
    const step = arrowStep(e, n);
    if(step>0)
      setN(b=>Math.max(0,b-step));
  };
  const incHpBoost = incBoost(hpBoosts,setHpBoosts);
  const incDmgBoost = incBoost(dmgBoosts,setDmgBoosts);
  const incSpdBoost = incBoost(spdBoosts,setSpdBoosts);
  const decHpBoost = decBoost(hpBoosts,setHpBoosts);
  const decDmgBoost = decBoost(dmgBoosts,setDmgBoosts);
  const decSpdBoost = decBoost(spdBoosts,setSpdBoosts);
  const incLevel = (e) => {
    const step = e?.ctrlKey||e?.metaKey ? maxLevel-level : Math.min(e?.shiftKey ? 5 : 1, maxLevel-level);
    setLevel(l=>Math.min(maxLevel,l+step));
  };
  const decLevel = (e) => {
    const step = e?.ctrlKey||e?.metaKey ? level : Math.min(e?.shiftKey ? 5 : 1, level);
    setLevel(l=>Math.max(floorLevel,l-step));
  };
  const incFromET = (e) => {
    const step = e?.ctrlKey||e?.metaKey ? 5-fromET : Math.min(e?.shiftKey ? 5 : 1, 5-fromET);
    setFromET(t=>Math.min(5,t+step));
  };
  const decFromET = (e) => {
    const step = e?.ctrlKey||e?.metaKey ? fromET : Math.min(e?.shiftKey ? 5 : 1, fromET);
    setFromET(t=>Math.max(0,t-step));
  };
  const ReadoutIcon = ({icon,value,onDec,onInc,interactive,incDisabled, decDisabled}) => (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"3px",minWidth:"56px"}}>
      {interactive && <button type="button" disabled={incDisabled} onClick={onInc} style={arrowStyle(incDisabled)}>&#9650;</button>}
      <img src={icon} alt="" style={{width:"42px",height:"42px",borderRadius:"50%",flexShrink:0}}/>
      <div style={{fontSize:"12px",fontWeight:"bold",color:P.text}}>{value}</div>
      {interactive && <button type="button" disabled={decDisabled} onClick={onDec} style={arrowStyle(decDisabled)}>&#9660;</button>}
    </div>
  );
  // Training bar column, matching the game's own training menu: up arrow, a bar whose fill
  // shows progress toward this stat's cap, the stat's icon, and a plain stat label underneath
  // (not a live number - the live result lives up in Basic Stats instead).
  const TrainBar = ({icon,statLabel,statKey}) => {
    const pts = trainPts[statKey], maxPts = omegaTraining.points[statKey];
    const pct = maxPts>0 ? Math.round((pts/maxPts)*100) : 0;
    const atStatCap = pts>=maxPts, atTotalCap = trainTotal>=maxTrainTotal;
    const incDisabled = atStatCap||atTotalCap;
    const decDisabled = pts<=0;
    const incTrain = (e) => {
      const step = arrowStep(e, Math.max(0,Math.min(maxPts-pts, maxTrainTotal-trainTotal)));
      if(step>0)
        setTrainPts(t=>({...t,[statKey]:t[statKey]+step}));
    };
    const decTrain = (e) => {
      const step = arrowStep(e, pts);
      if(step>0)
        setTrainPts(t=>({...t,[statKey]:Math.max(0,t[statKey]-step)}));
    };
    return (
      <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"4px",minWidth:"44px"}}>
        <button type="button" disabled={incDisabled} onClick={incTrain} style={arrowStyle(incDisabled)}>&#9650;</button>
        <div style={{width:"18px",height:"64px",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"3px",display:"flex",alignItems:"flex-end",overflow:"hidden"}}>
          <div style={{width:"100%",height:`${pct}%`,background:P.accent,transition:"height 0.15s"}}/>
        </div>
        <img src={icon} alt={statLabel} style={{width:"26px",height:"26px",borderRadius:"50%",flexShrink:0}}/>
        <button type="button" disabled={decDisabled} onClick={decTrain} style={arrowStyle(decDisabled)}>&#9660;</button>
      </div>
    );
  };
  const BoostIcon = ({icon,value,onDec,onInc,incDisabled, decDisabled}) => (
    <div style={{display:"flex",alignItems:"center",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",overflow:"hidden"}}>
      <button type="button" disabled={decDisabled} onClick={onDec} style={{...arrowStyle(decDisabled),width:"36px",margin:0}}>&#9660;</button>
      <img src={icon} alt="" style={{width:"22px",height:"22px",borderRadius:"50%",margin:"0 4px"}}/>
      <span style={{fontSize:"11px",color:P.text,fontWeight:"bold",minWidth:"16px",textAlign:"center"}}>{value}</span>
      <button type="button" disabled={incDisabled} onClick={onInc} style={{...arrowStyle(incDisabled),width:"36px",margin:0}}>&#9650;</button>
    </div>
  );
  return (
    <div style={{marginBottom:"16px"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"8px",marginBottom:"10px"}}>
        <div style={{fontSize:"10px",color:P.dim,letterSpacing:"1px"}}>
          BASIC STATS{hasTraining?"":isOmega?" — NO TRAINING DATA, TAP ARROWS FOR BOOSTS":" — TAP ARROWS TO SIMULATE"}
        </div>
        <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"6px"}}>
          <div style={{display:"flex",alignItems:"center",gap:"0",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",padding:"2px 2px"}}>
            <button type="button" onClick={decLevel} style={arrowStyle(false)}>&#9660;</button>
            <span style={{fontSize:"10px",color:P.header,fontWeight:"bold",padding:"0 4px"}}>LV {level}</span>
            <button type="button" onClick={incLevel} style={arrowStyle(false)}>&#9650;</button>
          </div>
          {canEnhance && level>=30 && (
            <div style={{display:"flex",alignItems:"center",gap:"0",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",padding:"2px 2px"}}>
              <button type="button" onClick={decFromET} style={arrowStyle(false)}>&#9660;</button>
              <span style={{fontSize:"10px",color:P.header,fontWeight:"bold",padding:"0 4px",whiteSpace:"nowrap"}}>ET{fromET}{e3BoostBonus&&level===maxLevel?" (+2 boosts)":""}</span>
              <button type="button" onClick={incFromET} style={arrowStyle(false)}>&#9650;</button>
            </div>
          )}
          <button type="button" onClick={reset} style={{background:"none",border:`1px solid ${P.border}`,color:P.dim,borderRadius:"4px",fontSize:"9px",letterSpacing:"1px",cursor:"pointer",padding:"9px 10px"}}>RESET</button>
          <button type="button" onClick={copyAll} title="Copy simulated stats"
            style={{background:"none",border:`1px solid ${copied?P.accent:P.border}`,color:copied?P.accent:P.header,borderRadius:"4px",fontSize:"9px",letterSpacing:"1px",cursor:"pointer",padding:"9px 10px",display:"flex",alignItems:"center",gap:"5px"}}>
            &#128203; {copied?"COPIED":"COPY"}
          </button>
        </div>
      </div>

      <div style={{display:"flex",flexWrap:"wrap",gap:"10px",marginBottom:hasTraining?"14px":0}}>
        <ReadoutIcon icon={ICON_HP} value={finalHP} interactive={!hasTraining} incDisabled={boostTotal>=maxBoostTotal||hpBoosts>=PER_STAT_BOOST_CAP} decDisabled={hpBoosts<=0}
          onDec={decHpBoost} onInc={incHpBoost}/>
        <ReadoutIcon icon={ICON_DAMAGE} value={finalDMG} interactive={!hasTraining} incDisabled={boostTotal>=maxBoostTotal||dmgBoosts>=PER_STAT_BOOST_CAP} decDisabled={dmgBoosts<=0}
          onDec={decDmgBoost} onInc={incDmgBoost}/>
        <ReadoutIcon icon={ICON_SPEED} value={finalSPD} interactive={!hasTraining} incDisabled={boostTotal>=maxBoostTotal||spdBoosts>=PER_STAT_BOOST_CAP} decDisabled={spdBoosts<=0}
          onDec={decSpdBoost} onInc={incSpdBoost}/>
        <ReadoutIcon icon={ICON_ARMOR} value={finalArmor} interactive={false}/>
        <ReadoutIcon icon={ICON_CRIT} value={finalCrit+"%"} interactive={false}/>
        <ReadoutIcon icon={ICON_CRITDMG} value={finalCritDmg+"%"} interactive={false}/>
      </div>
      {!hasTraining && (
        <div style={{fontSize:"9px",color:P.dim,marginBottom:"4px"}}>Boosts: {boostTotal}/{maxBoostTotal}</div>
      )}

      {hasTraining && (
        <>
          <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px",marginBottom:"8px"}}>OMEGA TRAINING POINTS ({trainTotal}/{maxTrainTotal})</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"12px",marginBottom:"14px"}}>
            <TrainBar icon={ICON_HP} statLabel="HP" statKey="health"/>
            <TrainBar icon={ICON_DAMAGE} statLabel="DMG" statKey="damage"/>
            <TrainBar icon={ICON_SPEED} statLabel="SPD" statKey="speed"/>
            <TrainBar icon={ICON_ARMOR} statLabel="ARM" statKey="armor"/>
            <TrainBar icon={ICON_CRIT} statLabel="CRIT" statKey="crit"/>
            <TrainBar icon={ICON_CRITDMG} statLabel="CDMG" statKey="critDamage"/>
          </div>

          <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px",marginBottom:"8px"}}>BOOSTS ({boostTotal}/{maxBoostTotal}, stack on top of training)</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"8px"}}>
            <BoostIcon icon={ICON_HP} value={hpBoosts} incDisabled={boostTotal>=maxBoostTotal||hpBoosts>=PER_STAT_BOOST_CAP} decDisabled={hpBoosts<=0} onDec={decHpBoost} onInc={incHpBoost}/>
            <BoostIcon icon={ICON_DAMAGE} value={dmgBoosts} incDisabled={boostTotal>=maxBoostTotal||dmgBoosts>=PER_STAT_BOOST_CAP} decDisabled={dmgBoosts<=0} onDec={decDmgBoost} onInc={incDmgBoost}/>
            <BoostIcon icon={ICON_SPEED} value={spdBoosts} incDisabled={boostTotal>=maxBoostTotal||spdBoosts>=PER_STAT_BOOST_CAP} decDisabled={spdBoosts<=0} onDec={decSpdBoost} onInc={incSpdBoost}/>
          </div>
        </>
      )}

      <div style={{marginTop:"14px",paddingTop:"12px",borderTop:`1px solid ${P.border}`}}>
        <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px",marginBottom:"8px"}}>LEVEL COST — FROM LV {level} TO:</div>
        <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"10px",marginBottom:"10px"}}>
          <div style={{display:"flex",alignItems:"center",gap:"0",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",padding:"2px 2px"}}>
            <button type="button" onClick={e=>setToLevel(t=>Math.max(level,t-(e.ctrlKey||e.metaKey?maxLevel:e.shiftKey?5:1)))} style={arrowStyle(false)}>&#9660;</button>
            <span style={{fontSize:"10px",color:P.header,fontWeight:"bold",padding:"0 4px"}}>LV {toLevel}</span>
            <button type="button" onClick={e=>setToLevel(t=>Math.min(maxLevel,t+(e.ctrlKey||e.metaKey?maxLevel:e.shiftKey?5:1)))} style={arrowStyle(false)}>&#9650;</button>
          </div>
          {canEnhance && toLevel>=30 && (
            <div style={{display:"flex",alignItems:"center",gap:"0",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",padding:"2px 2px"}}>
              <button type="button" onClick={()=>setToET(e=>Math.max(fromET,e-1))} style={arrowStyle(false)}>&#9660;</button>
              <span style={{fontSize:"10px",color:P.header,fontWeight:"bold",padding:"0 4px",whiteSpace:"nowrap"}}>TARGET ET{toET}</span>
              <button type="button" onClick={()=>setToET(e=>Math.min(5,e+1))} style={arrowStyle(false)}>&#9650;</button>
            </div>
          )}
          {isOmega && (
            <>
              <div style={{display:"flex",alignItems:"center",gap:"0",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",padding:"2px 2px"}}>
                <button type="button" onClick={()=>setFromOmegaE(e=>Math.max(0,e-1))} style={arrowStyle(false)}>&#9660;</button>
                <span style={{fontSize:"10px",color:P.header,fontWeight:"bold",padding:"0 4px",whiteSpace:"nowrap"}}>ENH {fromOmegaE}</span>
                <button type="button" onClick={()=>setFromOmegaE(e=>Math.min(5,e+1))} style={arrowStyle(false)}>&#9650;</button>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",padding:"2px 2px"}}>
                <button type="button" onClick={()=>setToOmegaE(e=>Math.max(fromOmegaE,e-1))} style={arrowStyle(false)}>&#9660;</button>
                <span style={{fontSize:"10px",color:P.header,fontWeight:"bold",padding:"0 4px",whiteSpace:"nowrap"}}>TARGET ENH {toOmegaE}</span>
                <button type="button" onClick={()=>setToOmegaE(e=>Math.min(5,e+1))} style={arrowStyle(false)}>&#9650;</button>
              </div>
            </>
          )}
        </div>
        {(() => {
          if(toLevel<level)
            return <div style={{fontSize:"11px",color:"#FF6B6B"}}>Target level can't be lower than current level.</div>;
          const dnaBase = jwaCalc(key, level, toLevel) ?? 0;
          const coinBase = jwaCoinCost(key, level, toLevel).total;
          const enh = canEnhance ? sumEnhancements(key, fromET, toET) : null;
          const omegaEnhDna = isOmega ? sumOmegaEnh(fromOmegaE, toOmegaE) : 0;
          const dnaTotal = dnaBase + (enh?enh.dna:0) + omegaEnhDna;
          const coinTotal = coinBase + (enh?enh.coin:0);
          return (
            <div style={{fontSize:"12px",color:P.text,lineHeight:"1.8"}}>
              <div><span style={{color:P.accent,fontWeight:"bold"}}>{dnaTotal.toLocaleString()}</span> DNA</div>
              <div><span style={{color:P.accent,fontWeight:"bold"}}>{coinTotal.toLocaleString()}</span> Coins</div>
              {enh && (enh.bronze||enh.silver||enh.gold) ? (
                <div style={{color:P.dim,fontSize:"11px"}}>
                  Enhancement catalysts: {enh.bronze?`${enh.bronze} Bronze `:""}{enh.silver?`${enh.silver} Silver `:""}{enh.gold?`${enh.gold} Gold`:""}
                </div>
              ) : null}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

function MoreInfoDropdown({items,P})
{
  const [open,setOpen] = useState(false);
  const visible = items.filter(([,v])=>v);
  if(!visible.length)
    return null;
  return (
    <div style={{marginTop:"6px"}}>
      <div onClick={()=>setOpen(o=>!o)}
        style={{display:"flex",alignItems:"center",gap:"6px",cursor:"pointer",fontSize:"10px",color:P.dim,letterSpacing:"1px"}}>
        <span>{open?"▾":"›"}</span>
        <span>MORE INFO</span>
      </div>
      {open && (
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(140px,1fr))",gap:"10px",marginTop:"10px"}}>
          {visible.map(([label,val])=>(
            <div key={label}>
              <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>{label.toUpperCase()}</div>
              <div style={{fontSize:"12px",color:P.text,fontWeight:"bold",wordBreak:"break-word"}}>{val}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Recursively walks a hybrid's Ingredients chain down to base (non-hybrid) creatures. Shows
// structure and each ingredient's own rarity/level-to-max cost, not exact per-fuse DNA
// quantities - that ratio (how much of each ingredient's DNA one fuse actually consumes) isn't
// in the bundled dataset, so this deliberately doesn't invent a number for it.
function IngredientTreeNode({name,depth,rosterByName,colIdx,onNavigate,P,seen})
{
  const key = name.trim().toUpperCase();
  if(seen.has(key))
    return <div style={{marginLeft:depth*14,fontSize:"10px",color:P.dim}}>{name} (already shown above)</div>;
  seen.add(key);
  const row = rosterByName[key];
  if(!row)
    return <div style={{marginLeft:depth*14,fontSize:"11px",color:P.dim}}>{name} <span style={{fontSize:"9px"}}>(not in roster)</span></div>;
  const rarity = row[colIdx["Rarity"]];
  const ingredients = splitSemiList(row[colIdx["Ingredients"]]);
  const rKey = RARITY_KEY[rarity] || rarity?.toLowerCase();
  const floor = JWA_START[rKey], max = rKey?jwaMaxLevel(rKey):null;
  const dna = (floor!=null && max!=null) ? fuseDnaFloorToMax(floor, max) : null;
  return (
    <div style={{marginLeft:depth*14,marginTop:"6px"}}>
      <span onClick={()=>onNavigate(name)} style={{fontSize:"11px",color:P.header,cursor:"pointer",fontWeight:"bold"}}>{name}</span>
      <span style={{fontSize:"9px",color:P.dim}}> ({rarity}{dna!=null?`, ${dna.toLocaleString()} of its DNA needed floor→max`:""})</span>
      {ingredients.map((ing,i)=>(
        <IngredientTreeNode key={i} name={ing} depth={depth+1} rosterByName={rosterByName} colIdx={colIdx} onNavigate={onNavigate} P={P} seen={seen}/>
      ))}
    </div>
  );
}
function IngredientTree({creatureName,ingredients,rosterByName,colIdx,onNavigate,P})
{
  const [open,setOpen] = useState(false);
  if(!ingredients.length)
    return null;
  return (
    <div style={{marginBottom:"14px"}}>
      <div onClick={()=>setOpen(o=>!o)}
        style={{display:"flex",alignItems:"center",gap:"6px",cursor:"pointer",fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>
        <span>{open?"▾":"›"}</span>
        <span>FULL INGREDIENT TREE</span>
      </div>
      {open && (
        <div style={{marginTop:"8px"}}>
          <div style={{fontSize:"9px",color:P.dim,marginBottom:"6px",lineHeight:"1.5"}}>
            DNA shown per ingredient assumes the cheapest fusing path (all minimum-size +5 fuses) from that ingredient's own rarity floor to max level - bigger single fuses exist in-game but cost more DNA per level, not less.
          </div>
          {ingredients.map((ing,i)=>(
            <IngredientTreeNode key={i} name={ing} depth={0} rosterByName={rosterByName} colIdx={colIdx} onNavigate={onNavigate} P={P} seen={new Set([creatureName.trim().toUpperCase()])}/>
          ))}
        </div>
      )}
    </div>
  );
}

function formatIngredientTree(name,depth,rosterByName,colIdx,seen)
{
  const key = name.trim().toUpperCase();
  const indent = "  ".repeat(depth);
  if(seen.has(key))
    return [`${indent}${name} (already shown above)`];
  seen.add(key);
  const row = rosterByName[key];
  if(!row)
    return [`${indent}${name} (not in roster)`];
  const rarity = row[colIdx["Rarity"]];
  const rKey = RARITY_KEY[rarity] || rarity?.toLowerCase();
  const floor = JWA_START[rKey], max = rKey?jwaMaxLevel(rKey):null;
  const dna = (floor!=null && max!=null) ? fuseDnaFloorToMax(floor, max) : null;
  const line = `${indent}${name} (${rarity}${dna!=null?`, ${dna.toLocaleString()} DNA floor to max`:""})`;
  return [
    line,
    ...splitSemiList(row[colIdx["Ingredients"]]).flatMap(ingredient=>formatIngredientTree(ingredient,depth+1,rosterByName,colIdx,seen)),
  ];
}

function CreatureExpandedCard({cr,header,omegaTrainingMap,abilityMap,rosterByName,onNavigate,P})
{
  const [liveStats,setLiveStats] = useState(null);
  const [copyMsg,setCopyMsg] = useState("");
  const [abilityProgress,setAbilityProgress] = useState(()=>({
    level:JWA_START[RARITY_KEY[cr.rarity] || "common"] ?? 1,
    enhancementTier:0,
  }));
  const training = omegaTrainingMap[cr.name.trim().toUpperCase()];
  const visibleAbilities = cr.abilities.filter(abName=>{
    if(/^Enhancement Track LV5\s*\[/i.test(abName) && abilityProgress.enhancementTier<5)
      return false;
    if(cr.rarity==="Omega")
    {
      const unlock = training?.unlocks.find(u=>u.ability.toUpperCase()===abName.trim().toUpperCase());
      return abilityProgress.level >= (unlock?.level ?? 1);
    }
    return true;
  });
  const colIdx = useMemo(()=>{
    const m={}; header.forEach((h,i)=>{ m[h]=i; }); return m;
  },[header]);
  const copyAll = async() => {
    if(!navigator.clipboard?.writeText)
    {
      setCopyMsg("Clipboard access is unavailable in this browser.");
      return;
    }
    const lines = [
      `${cr.name} — ${cr.rarity} · ${cr.class} · ${cr.hybrid}`,
      "",
      "BASIC STATS",
    ];
    if(liveStats)
    {
      lines.push(`Level: ${liveStats.level}`);
      if((RARITY_KEY[cr.rarity]==="unique" || RARITY_KEY[cr.rarity]==="apex") && liveStats.level>=30)
        lines.push(`Enhancement tier: ${liveStats.enhancementTier}`);
      lines.push(
        `HP: ${liveStats.finalHP}`,
        `Damage: ${liveStats.finalDMG}`,
        `Speed: ${liveStats.finalSPD}`,
        `Armor: ${liveStats.finalArmor}`,
        `Crit: ${liveStats.finalCrit}%`,
        `Crit Damage: ${liveStats.finalCritDmg}%`,
        `Boosts (${liveStats.boostTotal}/${liveStats.maxBoostTotal}): HP ${liveStats.hpBoosts}, Damage ${liveStats.dmgBoosts}, Speed ${liveStats.spdBoosts}`,
      );
      if(liveStats.hasTraining)
      {
        const points = liveStats.trainPts;
        lines.push(
          `Omega Training Points (${liveStats.trainTotal}/${liveStats.maxTrainTotal}): HP ${points.health}, Damage ${points.damage}, Speed ${points.speed}, Armor ${points.armor}, Crit ${points.crit}, Crit Damage ${points.critDamage}`,
        );
      }

      const rarityKey = RARITY_KEY[cr.rarity] || "common";
      const canEnhance = rarityKey==="unique" || rarityKey==="apex";
      lines.push("", `LEVEL COST — FROM LV ${liveStats.level} TO ${liveStats.toLevel}:`);
      if(liveStats.toLevel<liveStats.level)
        lines.push("Target level can't be lower than current level.");
      else
      {
        const dnaBase = jwaCalc(rarityKey,liveStats.level,liveStats.toLevel) ?? 0;
        const coinBase = jwaCoinCost(rarityKey,liveStats.level,liveStats.toLevel).total;
        const enhancement = canEnhance
          ? sumEnhancements(rarityKey,liveStats.enhancementTier,liveStats.toEnhancementTier)
          : null;
        const omegaDna = cr.rarity==="Omega"
          ? sumOmegaEnh(liveStats.fromOmegaEnhancement,liveStats.toOmegaEnhancement)
          : 0;
        if(canEnhance && liveStats.toLevel>=30)
          lines.push(`Target enhancement tier: ${liveStats.toEnhancementTier}`);
        lines.push(`Target DNA: ${(dnaBase+(enhancement?.dna||0)+omegaDna).toLocaleString()}`);
        lines.push(`Target Coins: ${(coinBase+(enhancement?.coin||0)).toLocaleString()}`);
        if(enhancement && (enhancement.bronze||enhancement.silver||enhancement.gold))
          lines.push(`Enhancement catalysts: ${[enhancement.bronze&&`${enhancement.bronze} Bronze`,enhancement.silver&&`${enhancement.silver} Silver`,enhancement.gold&&`${enhancement.gold} Gold`].filter(Boolean).join(", ")}`);
      }
      if(cr.rarity==="Omega")
        lines.push(`Omega enhancement target: ${liveStats.fromOmegaEnhancement} to ${liveStats.toOmegaEnhancement}`);
    }
    else
      lines.push("Live stats are still loading.");

    lines.push("", "RESISTANCES");
    for(const headerName of header.filter(name=>name.startsWith("Resist:")))
      lines.push(`${headerName.replace("Resist: ","")}: ${cr.row[colIdx[headerName]]||"0"}`);

    const addField = (label,column) => {
      const value = cr.row[colIdx[column]];
      if(value)
        lines.push(`${label}: ${value}`);
    };
    lines.push("");
    addField("Release Version","Release Version");
    addField("Fuses Into","Fuses Into");
    addField("Ingredients","Ingredients");
    const ingredients = splitSemiList(cr.row[colIdx["Ingredients"]]);
    if(ingredients.length)
    {
      lines.push("", "FULL INGREDIENT TREE");
      for(const ingredient of ingredients)
        lines.push(...formatIngredientTree(ingredient,0,rosterByName,colIdx,new Set([cr.name.trim().toUpperCase()])));
    }
    addField("Expertise","Expertise");
    addField("Animation Set","Animation Set");
    addField("DNA Source","DNA Source");
    lines.push("", "ABILITIES");
    if(visibleAbilities.length===0)
      lines.push("No abilities available at this level or enhancement tier.");
    else
      for(const abilityName of visibleAbilities)
      {
        const ability = abilityMap[abilityName];
        const unlock = training?.unlocks.find(item=>item.ability.toUpperCase()===abilityName.trim().toUpperCase());
        const details = [
          ability?.trigger,
          unlock?.level!=null?`unlocks LV ${unlock.level}`:"",
        ].filter(Boolean).join(" · ");
        lines.push(`${abilityName}${details?` (${details})`:""}`);
        lines.push(ability
          ? getHighlightedDescriptionText(ability.description,liveStats)
          : "No description available.");
      }
    try
    {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopyMsg("All expanded-card details copied.");
    }
    catch(error)
    {
      setCopyMsg(`Couldn't copy card details: ${error instanceof Error?error.message:"clipboard write failed."}`);
    }
    setTimeout(()=>setCopyMsg(""),3000);
  };
  return (
    <div style={{padding:"16px 14px 14px",background:P.bg,borderTop:`2px solid ${P.accent}`,borderBottom:`2px solid ${P.accent}`,boxShadow:"inset 0 4px 8px -6px rgba(0,0,0,0.4)"}}>
      <div style={{display:"flex",alignItems:"center",gap:"8px",marginBottom:"12px"}}>
        <button type="button" onClick={copyAll} title="Copy all expanded-card details"
          style={{background:"none",border:`1px solid ${P.border}`,color:P.header,borderRadius:"4px",fontSize:"9px",letterSpacing:"1px",cursor:"pointer",padding:"9px 10px"}}>
          &#128203; COPY ALL
        </button>
        {copyMsg && <span role="status" style={{fontSize:"10px",color:copyMsg.startsWith("Couldn't")||copyMsg.startsWith("Clipboard")?"#FF6B6B":P.accent}}>{copyMsg}</span>}
      </div>
      <CreatureStatsSimulator P={P} rarity={cr.rarity} creatureName={cr.name}
        baseHP={cr.row[colIdx["HP"]]}
        baseDMG={cr.row[colIdx["Damage"]]}
        baseSPD={cr.row[colIdx["Speed"]]}
        baseArmor={cr.row[colIdx["Armor"]]}
        baseCrit={cr.row[colIdx["Crit %"]]}
        baseCritDmg={cr.row[colIdx["Crit Dmg %"]]}
        omegaTraining={training}
        onStatsChange={setLiveStats}
        onProgressChange={setAbilityProgress}/>

      <StatBadgeSection title="RESISTANCE" P={P} muted items={[
        ["Resist: Crit Reduction", ICON_RES_CRIT_REDUCTION, ICON_RES100_CRIT_REDUCTION],
        ["Resist: Damage Over Time", ICON_RES_DOT, ICON_RES100_DOT],
        ["Resist: Reduced Damage", ICON_RES_REDUCED_DAMAGE, ICON_RES100_REDUCED_DAMAGE],
        ["Resist: Rend", ICON_RES_REND, ICON_RES100_REND],
        ["Resist: Speed Decrease", ICON_RES_SPEED_DECREASE, ICON_RES100_SPEED_DECREASE],
        ["Resist: Stun", ICON_RES_STUN, ICON_RES100_STUN],
        ["Resist: Swap Prevention", ICON_RES_SWAP_PREVENTION, ICON_RES100_SWAP_PREVENTION],
        ["Resist: Taunt", ICON_RES_TAUNT, ICON_RES100_TAUNT],
        ["Resist: Vulnerable", ICON_RES_VULNERABLE, ICON_RES100_VULNERABLE],
        ["Resist: Reduced Armor", ICON_RES_REDUCED_ARMOR, ICON_RES100_REDUCED_ARMOR],
        ["Resist: Affliction", ICON_RES_AFFLICTION, ICON_RES100_AFFLICTION],
        ["Resist: Heal Reduction", ICON_RES_HEAL_REDUCTION, ICON_RES100_HEAL_REDUCTION],
        ["Resist: Daze", ICON_RES_DAZE, ICON_RES100_DAZE],
      ].map(([col,icon,icon100])=>{
        const rawVal = cr.row[colIdx[col]];
        const numVal = parseFloat(rawVal);
        const isMaxed = numVal>=100;
        return {
          label:col.replace("Resist: ","").toUpperCase(),
          val:rawVal,
          icon: isMaxed ? icon100 : icon,
          shield:true,
        };
      })}/>

      {cr.row[colIdx["Release Version"]] && (
        <div style={{marginBottom:"14px"}}>
          <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>RELEASE VERSION</div>
          <div style={{fontSize:"12px",color:P.text,fontWeight:"bold"}}>{cr.row[colIdx["Release Version"]]}</div>
        </div>
      )}
      {cr.row[colIdx["Fuses Into"]] && (
        <div style={{marginBottom:"14px"}}>
          <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>FUSES INTO</div>
          <ChipList value={cr.row[colIdx["Fuses Into"]]} P={P} onItemClick={onNavigate}/>
        </div>
      )}
      {cr.row[colIdx["Ingredients"]] && (
        <div style={{marginBottom:"14px"}}>
          <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px"}}>INGREDIENTS</div>
          <ChipList value={cr.row[colIdx["Ingredients"]]} P={P} onItemClick={onNavigate}/>
        </div>
      )}
      <IngredientTree creatureName={cr.name} ingredients={splitSemiList(cr.row[colIdx["Ingredients"]])}
        rosterByName={rosterByName} colIdx={colIdx} onNavigate={onNavigate} P={P}/>

      <MoreInfoDropdown P={P} items={[
        ["Expertise", cr.row[colIdx["Expertise"]]],
        ["Animation Set", cr.row[colIdx["Animation Set"]]],
        ["DNA Source", cr.row[colIdx["DNA Source"]]],
      ]}/>

      <div style={{fontSize:"10px",color:P.dim,letterSpacing:"1px",marginBottom:"8px",marginTop:"14px"}}>
        ABILITIES{liveStats?" — ATTACK MULTIPLIERS USE LIVE SIMULATED STATS — ":""}
      </div>
      {visibleAbilities.length===0 ? (
        <div style={{fontSize:"11px",color:P.dim}}>No abilities available at this level or enhancement tier.</div>
      ) : visibleAbilities.map((abName,ai)=>{
        const ab = abilityMap[abName];
        const unlock = training?.unlocks.find(u=>u.ability.toUpperCase()===abName.trim().toUpperCase());
        return (
          <div key={ai} style={{marginBottom:"10px",paddingBottom:"10px",borderBottom:ai<visibleAbilities.length-1?`1px solid ${P.border}`:"none"}}>
            <div style={{fontSize:"12px",color:P.text,fontWeight:"bold"}}>
              {abName} {ab && <span style={{color:P.dim,fontWeight:"normal",fontSize:"10px"}}>({ab.trigger})</span>}
              {unlock?.level!=null && <span style={{color:P.accent,fontWeight:"normal",fontSize:"10px"}}> unlocks LV {unlock.level}</span>}
            </div>
            <div style={{fontSize:"11px",color:P.dim,marginTop:"4px",lineHeight:"1.5"}}>
              {ab ? <HighlightedDescription text={ab.description} P={P} liveStats={liveStats}/> : "No description available."}
            </div>
          </div>
        );
      })}
    </div>
  );
}
