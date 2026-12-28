import React, { useCallback, useEffect, useMemo, useState } from "react";
import { GOAT_IMG } from "../data/images.js";
import { BUNDLED_CSV } from "../data/jwtgCsv.js";
import { compileFormula, evaluateBoolean } from "../shared/parsers.js";
import { ChipList } from "../shared/ChipList.jsx";
import { findCreatureByName, jwtgRowId, parseCSV, splitPipeList, stripDnaSuffix } from "../shared/utils.js";
import { BattleSimModal } from "./BattleSimModal.jsx";
import { HybridTreeModal } from "./HybridTreeModal.jsx";

const RARITIES = new Set(["COMMON","RARE","SUPER RARE","LEGENDARY","VIP","TOURNAMENT","STAR","SUPER STAR","BOSS","TOY"]);
const ARENAS   = new Set(["JURASSIC","AQUATIC","CENOZOIC"]);
const HYBRIDS  = new Set(["HYBRID","SUPER HYBRID","NON HYBRID"]);
const ALIAS_DISPLAY = [
  ["HEALTH (HP)",    ["HP"]],
  ["ATTACK (ATK)",   ["ATK","DMG"]],
  ["FEROCITY",       ["Legacy In-Game Formula: Health + 3.2 * Attack"]],
  ["DNA",            ["DNA COST","COST"]],
  ["SELL",           ["SELL PRICE"]],
  ["COINRATE",       ["CPM","COINS/MIN"]],
  ["COINTOTAL",      ["TOTALCOINS","TOTAL COINS"]],
  ["COINTIME",       ["COIN TIME"]],
  ["HATCH",          ["HATCHTIME","HATCH TIME"]],
  ["RELEASE",        ["RELEASE DATE","RELEASED"]],
  ["TOURNAMENT",     ["TRNY","TOURNEY","GOLD+","LGD+"]],
  ["LEGENDARY",      ["LGD","LEGEND","GOLD"]],
  ["SUPER RARE",     ["SRARE","SRAR","SILVER"]],
  ["RARE",           ["RAR","BRONZE"]],
  ["COMMON",         ["CMN","ZINC"]],
  ["VIP",            ["PLATINUM","SOLID GOLD"]],
  ["HYBRID",         ["HYB"]],
  ["SUPER HYBRID",   ["SHYBRID","SUPERHYBRID","S-HYBRID"]],
  ["NON HYBRID",     ["NH"]],
  ["JURASSIC",       ["JUR"]],
  ["AQUATIC",        ["AQT","AQUA"]],
  ["CENOZOIC",       ["CEN","CZ"]],
  ["FLOCK",          ["FLK"]],
  ["HEROIC",         ["HRC"]],
  ["GEN 2",          ["G2","GEN2"]],
  ["AMBER",          ["AMB"]],
];
const ALIASES = {};
for(const [canon, alts] of ALIAS_DISPLAY)
{
  const key = canon.replace(/ \(.*\)/,"");
  ALIASES[key] = canon.replace(/ \(.*\)/,"");
  for(const a of alts)
    ALIASES[a.toUpperCase()] = canon.replace(/ \(.*\)/,"");
}
ALIASES["DNA COST"]    = "DNA";   ALIASES["SELL PRICE"]   = "SELL";
ALIASES["RELEASE DATE"]= "RELEASE"; ALIASES["COIN TIME"]  = "COINTIME";
ALIASES["TOTAL COINS"] = "COINTOTAL"; ALIASES["HATCH TIME"]= "HATCH";

function buildColMap(headers)
{
  const h = headers.map(s => (s||"").toUpperCase().trim());
  const idx = k => h.indexOf(k);
  return {
    NAME: idx("CREATURE NAME") !== -1 ? idx("CREATURE NAME") : idx("NAME"),
    H: idx("HEALTH"), A: idx("DAMAGE"), D: idx("BUY PRICE"), S: idx("SELL PRICE"),
    Y: idx("RELEASE DATE"), FEROCITY: idx("FEROCITY"), COINS: idx("COINS"),
    HT: idx("HATCH TIME"), RARITY: idx("RARITY"), REGION: idx("REGION"), HYBRIDTYPE: idx("HYBRID TYPE"), FLOCK: idx("FLOCK"), HEROIC: idx("HEROIC"),
  };
}
// Splits a combined "243,168 / 8H" coins field into {rate, minutes}
function parseCoinsField(val)
{
  if(!val)
    return {rate:0, minutes:0};
  const m = val.match(/^([\d,]+)\s*\/\s*(.+)$/);
  if(!m)
    return {rate:0, minutes:0};
  const rate = parseFloat(m[1].replace(/,/g,""))||0;
  const minutes = parseTime(m[2].trim());
  return {rate, minutes};
}
// Splits "243,168 / 8H" into {rate:"243,168", time:"8H"} for display, preserving original
// text formatting exactly (unlike parseCoinsField, which is for numeric calculation).
function splitCoinsDisplay(raw)
{
  const clean=(raw||"").replace(/^"?|"?$/g,"").trim();
  if(!clean)
    return {rate:"--",time:"--"};
  const m=clean.match(/^(.+?)\s*\/\s*(.+)$/);
  if(!m)
    return {rate:clean,time:"--"};
  return {rate:m[1].trim(),time:m[2].trim()};
}
function parseTime(val)
{
  if(!val)
    return 0;
  const s = val.toUpperCase(); let total = 0;
  if(/[DHMS]/.test(s))
  {
    const d=s.match(/(\d+)\s*D/); if(d)
      total+=+d[1]*1440;
    const hh=s.match(/(\d+)\s*H/); if(hh)
      total+=+hh[1]*60;
    const m=s.match(/(\d+)\s*M/); if(m)
      total+=+m[1];
    const sc=s.match(/(\d+)\s*S/); if(sc)
      total+=+sc[1]/60;
    return total;
  }
  s.split(":").forEach((p,i,a) => {
    const n=parseFloat(p)||0;
    if(a.length===3)
    {
      if(i===0)
        total+=n*60;if(i===1)
        total+=n;if(i===2)
        total+=n/60;
    }
    else if(a.length===2)
    {
      if(i===0)
        total+=n;if(i===1)
        total+=n/60;
    }
    else
      total+=n;
  });
  return total;
}
// "3/28/2018" -> 20180328, so dates sort and compare correctly.
function parseDate(v)
{
  const [m,d,y]=(v||"").split("/").map(Number);
  return y ? y*10000+m*100+d : 0;
}
function parseCell(row,i)
{
  if(i===-1||i>=row.length)
    return 0;return parseFloat((row[i]||"").replace(/,/g,""))||0;
}
function buildNumericCache(rows,cm)
{
  return rows.slice(1).map(row=>{
    const coins = parseCoinsField(cm.COINS!==-1 ? row[cm.COINS] : "");
    return {
      H:parseCell(row,cm.H), A:parseCell(row,cm.A), D:parseCell(row,cm.D),
      S:parseCell(row,cm.S), Y:parseDate(row[cm.Y]),
      FEROCITY:parseCell(row,cm.FEROCITY),
      CR: coins.minutes>0 ? coins.rate/coins.minutes : 0, // coins per minute
      TC: coins.rate, // total coins for the full cooldown period
      CT: coins.minutes,
      HT:cm.HT!==-1?parseTime(row[cm.HT]):0,
    };
  });
}
function cachedValue(k,nc)
{
  switch(k)
  {
    case "FEROCITY":        return nc.FEROCITY;
    case "HEALTH":  return nc.H; case "ATTACK":   return nc.A; case "DNA":    return nc.D;
    case "SELL":    return nc.S; case "RELEASE":  return nc.Y; case "COINRATE":return nc.CR;
    case "COINTOTAL":return nc.TC;case "COINTIME":return nc.CT;case "HATCH":  return nc.HT;
    default: return 0;
  }
}

// --- Inline Formula Parser ---
function parseInlineFormula(expr)
{
  const SM={HEALTH:"H",HP:"H",H:"H",ATTACK:"A",ATK:"A",A:"A",DMG:"A",DNA:"D",SELL:"S",COINRATE:"CR",COINTOTAL:"TC",COINTIME:"CT",HATCH:"HT",RELEASE:"Y"};
  return compileFormula(expr, up=>SM[ALIASES[up]||up]||SM[up]||up);
}
function detectInlineFerocity(raw)
{
  const m=raw.trim().match(/^FEROCITY\((.+)\)$/i);return m?parseInlineFormula(m[1]):null;
}
function resolveAlias(raw)
{
  const u=raw.toUpperCase().trim();
  if(u==="FEROCITY")
    return "FEROCITY";
  return ALIASES[u]||null;
}

// --- Filter Engine ---
const reCache={};
function getRegex(k)
{
  if(!reCache[k])
    reCache[k]=new RegExp("\\b"+k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b");return reCache[k];
}
function preprocessTokens(logicStr)
{
  if(!logicStr?.trim())
    return [];
  const prep=logicStr.toUpperCase().replace(/\(/g," ( ").replace(/\)/g," ) ").replace(/&&/g," && ").replace(/\|\|/g," || ").replace(/!/g," ! ");
  let raw=prep.replace(/\b(SUPER) (RARE|STAR|HYBRID)\b|\b(NON) (HYBRID)\b|\b(GEN) (2)\b/g,m=>m.replace(" ","_"))
    .split(/\s+/).filter(Boolean).map(t=>t.replace("_"," "));
  // Word-form negation: NOT always negates the single next token.
  // NON negates the single next token too, EXCEPT when followed by HYBRID — that pairing
  // is preserved as the literal "Non Hybrid" category lookup (existing behavior).
  const negated=[];
  for(let i=0;i<raw.length;i++)
  {
    const t=raw[i];
    if(t==="NOT")
    {
      negated.push("!"); continue;
    }
    if(t==="NON" && raw[i+1]!=="HYBRID")
    {
      negated.push("!"); continue;
    }
    negated.push(t);
  }
  raw=negated;
  const canon=raw.map(rt=>["(",")", "&&","||","!"].includes(rt)||/[><=]/.test(rt)?rt:ALIASES[rt]||rt);
  const out=[], isAnd=t=>t&&![")", "&&","||"].includes(t);
  let i=0;
  while(i<canon.length)
  {
    const cur=canon[i];
    if(["(",")", "&&","||","!"].includes(cur))
    {
      out.push(cur);i++;continue;
    }
    if(/^20\d{2}$/.test(cur))
    {
      out.push(cur);if(i+1<canon.length&&isAnd(canon[i+1]))
        out.push("&&");i++;continue;
    }
    const n1=canon[i+1],n2=canon[i+2];
    if(n1&&n2&&RARITIES.has(cur)&&ARENAS.has(n1)&&HYBRIDS.has(n2))
    {
      out.push("(",cur,"&&",n1,"&&",n2,")");i+=3;
    }
    else if(n1&&RARITIES.has(cur)&&HYBRIDS.has(n1))
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else if(n1&&RARITIES.has(cur)&&ARENAS.has(n1))
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else if(n1&&ARENAS.has(cur)&&HYBRIDS.has(n1))
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else if(n1&&cur==="FLOCK"&&HYBRIDS.has(n1))
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else if(n1&&HYBRIDS.has(cur)&&n1==="FLOCK")
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else if(n1&&ARENAS.has(cur)&&n1==="FLOCK")
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else if(n1&&RARITIES.has(cur)&&n1==="FLOCK")
    {
      out.push("(",cur,"&&",n1,")");i+=2;
    }
    else
    {
      out.push(cur);i++;
    }
    if(i<canon.length&&isAnd(canon[i]))
      out.push("&&");
  }
  const col=[]; let j=0;
  while(j<out.length)

    if(j+2<out.length&&/^[><=]=?$/.test(out[j+1])&&/^\d+$/.test(out[j+2]))
    {
      col.push(out[j]+out[j+1]+out[j+2]);j+=3;
    }
    else
    {
      col.push(out[j]);j++;
    }

  return col;
}
function evaluateLogic(tokens,targetStr,row,nc,colMap)
{
  if(!tokens.length)
    return true;
  const cell=name=>(row[colMap[name]]||"").trim().toUpperCase();
  return evaluateBoolean(tokens, checkToken);
  function checkToken(token)
  {
    if(!token)
      return false;
    const mm=token.match(/^([A-Z0-9/_\-.+]+)([><=]=?)(\d+)$/);
    if(mm)
    {
      const key=ALIASES[mm[1]]||mm[1],op=mm[2],lim=+mm[3];
      let val=cachedValue(key,nc);
      if(key==="RELEASE"&&lim<10000)
        val=Math.floor(val/10000);return op===">"?val>lim:op==="<"?val<lim:op===">="?val>=lim:op==="<="?val<=lim:val===lim;
    }
    const r=ALIASES[token]||token;
    if(r==="FLOCK")
      return colMap.FLOCK!==-1&&colMap.FLOCK<row.length&&row[colMap.FLOCK]?.trim().toUpperCase()==="TRUE";
    if(r==="HEROIC")
      return colMap.HEROIC!==-1&&colMap.HEROIC<row.length&&row[colMap.HEROIC]?.trim().toUpperCase()==="TRUE";
    // Categories match their own column, never words inside the Facts text.
    if(HYBRIDS.has(r))
      return cell("HYBRIDTYPE")===r;
    if(RARITIES.has(r))
      return cell("RARITY")===r;
    if(ARENAS.has(r))
      return cell("REGION")===r;
    if(/^20\d{2}$/.test(r))
    {
      if(colMap.Y!==-1&&colMap.Y<row.length)
      {
        const y=(row[colMap.Y]||"").trim();if(y.length>=4)
          return y.slice(-4)===r;
      } return false;
    }
    return getRegex(r).test(targetStr);
  }
}
function computeScores(rows,nc,colMap,numKey,denKey,critTokens,isSellDna,k1,sdMulti,ambMulti)
{
  const results=[];
  for(let i=1;i<rows.length;i++)
  {
    const row=rows[i]; if(!row||!row[0]?.trim())
      continue;
    const fullRow=row.join(" ").toUpperCase();
    if(isSellDna&&!fullRow.includes("SUPER HYBRID"))
      continue;
    const n=nc[i-1];
    if(critTokens.length&&!isSellDna&&!evaluateLogic(critTokens,fullRow,row,n,colMap))
      continue;
    let v1=cachedValue(numKey,n),v2;
    if(denKey==="1")
      v2=1;
    else if(denKey==="DNA")

      v2=isSellDna?n.D:fullRow.includes("SUPER HYBRID")?n.S*2:n.D;

    else
      v2=cachedValue(denKey,n);
    if(v2<=0)
      v2=1;
    const w=fullRow.includes("SUPER HYBRID")?sdMulti:fullRow.includes("AMBER")?ambMulti:1;
    const name=colMap.NAME!==-1&&colMap.NAME<row.length?row[colMap.NAME]:row[0];
    results.push({name,score:v1/(v2*w+k1),row});
  }
  return results.sort((a,b)=>b.score-a.score);
}

// Unscored browse-all list used when no formula is active (initial reset state). Criteria
// filtering still applies if present; score is left null so the UI knows to render the full,
// uncurated expanded-row detail instead of the formula-mode curated subset.
function buildBrowseResults(rows,nc,colMap,critTokens)
{
  const results=[];
  for(let i=1;i<rows.length;i++)
  {
    const row=rows[i]; if(!row||!row[0]?.trim())
      continue;
    if(critTokens&&critTokens.length)
    {
      const n=nc[i-1],fullRow=row.join(" ").toUpperCase();
      if(!evaluateLogic(critTokens,fullRow,row,n,colMap))
        continue;
    }
    const name=colMap.NAME!==-1&&colMap.NAME<row.length?row[colMap.NAME]:row[0];
    results.push({name,score:null,row});
  }
  return results.sort((a,b)=>a.name.localeCompare(b.name));
}

// --- Shared Components ---
const MEDAL = ["#FFD700","#C0C0C0","#CD7F32"];
function HelpBtn({onClick,P})
{
  const [hov,setHov]=useState(false);
  return (
    <button onClick={onClick} onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{width:"26px",height:"26px",borderRadius:"50%",border:"none",
        background:hov?P.accent:P.surface,color:hov?P.bg:P.header,
        fontSize:"13px",fontWeight:"bold",fontFamily:"monospace",cursor:"pointer",
        flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
        transition:"background 0.15s,color 0.15s"}}>?</button>
  );
}

// --- JWTG Screen ---
const JWTG_HELP=`CRITERIA / FILTER ENGINE

1. TEXT FILTERING
   Type keywords to filter results.
   Case-insensitive.
   -> legendary jurassic hybrid

2. LOGICAL OPERATORS
   && = AND   || = OR   ! = NOT
   "not" and "non" also work as NOT
   (applies to the single next word)
   -> tournament && !aquatic
   -> jurassic not flock not hybrid
   -> jurassic !(flock||hybrid)

3. MATH COMPARISONS
   Stats: HP, ATK, DNA, FEROCITY,
          COINRATE, HATCH
   -> HP > 5000 && DNA <= 40000

4. YEAR FILTERING
   -> 2024 || 2025

FORMULA EXAMPLES
   FEROCITY               H + 3.2xA  (legacy)
   HP / ATK / DNA
   FEROCITY/DNA
   FEROCITY(HP + 8.1*ATK) custom inline
   FEROCITY(8.9ATK + HP)  implicit multiply`;
const EVO_FIELD_LABELS = { "Health":"HP", "Damage":"DMG", "Battle Cooldown ( Est. )":"CD", "Creation Time":"CREATE" };
// Parses "EVO1 LV10: Health=438, Damage=266, Battle Cooldown ( Est. )=55M" segments (and, for
// heroic creatures, "\u2605 1: Health=..., Damage=..." star-tier segments appended after EVO4)
// into {label, fields:{Health,Damage,...}} so evolution stages can be laid out as a small table.
function parseEvoStages(v)
{
  return splitPipeList(v).map(seg=>{
    const m = seg.match(/^(?:(EVO\d+)\s*(LV\d+)?|(\u2605)\s*(\d+))\s*:\s*(.*)$/i);
    if(!m)
      return {label:seg, fields:{}};
    const fields={};
    (m[5]||"").split(",").forEach(kv=>{
      const eq=kv.indexOf("=");
      if(eq===-1)
        return;
      fields[kv.slice(0,eq).trim()]=kv.slice(eq+1).trim();
    });
    // "EVO" is redundant with the column header, so regular stages show just "LV10" etc;
    // star-tier stages have no such duplication so they keep their "\u2605 N" label.
    const label = m[1] ? (m[2]||m[1]) : ("\u2605 "+m[4]);
    return {label, fields};
  });
}

function EvoTable({value,P})
{
  const stages = parseEvoStages(value);
  if(!stages.length)
    return null;
  const keys=[];
  stages.forEach(s=>Object.keys(s.fields).forEach(k=>{if(!keys.includes(k))
    keys.push(k);}));
  const th={padding:"6px 8px",color:P.header,fontSize:"9px",letterSpacing:"1px",borderBottom:`1px solid ${P.border}`,whiteSpace:"nowrap",textAlign:"right"};
  const td={padding:"6px 8px",fontSize:"11px",color:P.text,borderBottom:`1px solid ${P.card}`,whiteSpace:"nowrap",textAlign:"right",fontVariantNumeric:"tabular-nums"};
  return (
    <div style={{overflowX:"auto",border:`1px solid ${P.border}`,borderRadius:"4px",marginTop:"8px"}}>
      <table style={{borderCollapse:"collapse",width:"100%"}}>
        <thead><tr>
          <th style={{...th,textAlign:"left"}}>EVO</th>
          {keys.map(k=><th key={k} style={th}>{EVO_FIELD_LABELS[k]||k.toUpperCase()}</th>)}
        </tr></thead>
        <tbody>
          {stages.map((s,i)=>(
            <tr key={i}>
              <td style={{...td,textAlign:"left",color:P.header,fontWeight:"bold"}}>{s.label}</td>
              {keys.map(k=><td key={k} style={td}>{s.fields[k]||"\u2013"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FactsList({value,P})
{
  const items = splitPipeList(value);
  if(!items.length)
    return null;
  return (
    <div style={{display:"flex",flexDirection:"column",gap:"8px",marginTop:"8px"}}>
      {items.map((f,i)=>(
        <div key={i} style={{fontSize:"12px",color:P.text,lineHeight:"1.5",paddingLeft:"14px",position:"relative"}}>
          <span style={{position:"absolute",left:0,top:0,color:P.border}}>&#8226;</span>
          {f}
        </div>
      ))}
    </div>
  );
}

// Renders Facts/Evolutions/Ingredients/Hybrids as dedicated full-width sections below the
// compact stat grid, skipping any that are empty for this creature.
// Wraps a single stat value so tapping it copies just that number/text to the clipboard.
function CopyableValue({value,style,P})
{
  const [copied,setCopied] = useState(false);
  const copyable = value && value!=="--";
  const copy = () => {
    if(!copyable)
      return;
    navigator.clipboard?.writeText(String(value));
    setCopied(true); setTimeout(()=>setCopied(false),1000);
  };
  return (
    <div onClick={copy} title={copyable?"Tap to copy":undefined} style={{...style,cursor:copyable?"pointer":"default",color:copied?P.accent:style?.color}}>
      {copied?"COPIED":value}
    </div>
  );
}

function ExpandedLongFields({row,headers,longCols,C,P,onNavigate})
{
  const clean = v => (v||"").replace(/^"?|"?$/g,"").trim();
  const sections = [
    {key:"FACTS",       idx:longCols.FACTS,       render:v=><FactsList value={v} P={P}/>},
    {key:"EVOLUTIONS",  idx:longCols.EVOLUTIONS,  render:v=><EvoTable value={v} P={P}/>},
    {key:"INGREDIENTS", idx:longCols.INGREDIENTS, render:v=><ChipList value={v} P={P} onItemClick={onNavigate}/>},
    {key:"HYBRIDS",     idx:longCols.HYBRIDS,     render:v=><ChipList value={v} P={P} onItemClick={onNavigate}/>},
  ].filter(s=>s.idx!==-1 && clean(row[s.idx]));
  if(!sections.length)
    return null;

  return (
    <div style={{marginTop:"14px",paddingTop:"12px",borderTop:`1px solid ${P.border}`,display:"flex",flexDirection:"column",gap:"14px"}}>
      {sections.map(s=>(
        <div key={s.key}>
          <div style={C.expKey}>{(headers[s.idx]||s.key).toUpperCase()}</div>
          {s.render(clean(row[s.idx]))}
        </div>
      ))}
    </div>
  );
}

// Curated field set shown in the expanded row while a scoring formula is active: just the
// stats and classification needed to compare creatures, with Release Date/Hatch Time and the
// prose fields (Facts/Evolutions/Ingredients/Hybrids) hidden to keep ranked browsing compact.
function FormulaModeFields({row,colMap,classCols,C,P})
{
  const clean = v => (v||"").replace(/^"?|"?$/g,"").trim();
  const coins = splitCoinsDisplay(row[colMap.COINS]);
  const fields = [
    ["HP",           colMap.H],
    ["ATK",          colMap.A],
    ["FEROCITY",     colMap.FEROCITY],
    ["BUY PRICE",    colMap.D],
    ["SELL PRICE",   colMap.S],
    ["REGION",       classCols.REGION],
    ["CLASS",        classCols.CLASS],
    ["RARITY",       classCols.RARITY],
    ["HYBRID TYPE",  classCols.HYBRIDTYPE],
    ["FLOCK",        colMap.FLOCK],
    ["HEROIC",       colMap.HEROIC],
  ];
  return (
    <div style={C.expGrid}>
      <div><div style={C.expKey}>COINS</div><CopyableValue P={P} style={C.expVal} value={coins.rate}/></div>
      <div><div style={C.expKey}>COIN TIME</div><CopyableValue P={P} style={C.expVal} value={coins.time}/></div>
      {fields.map(([label,idx])=>(
        idx==null||idx===-1?null:(
          <div key={label}>
            <div style={C.expKey}>{label}</div>
            <CopyableValue P={P} style={C.expVal} value={clean(row[idx])||"--"}/>
          </div>
        )
      ))}
    </div>
  );
}

// --- Custom creature database (localStorage-backed "Add to Database" feature) ---
// Stored per-browser under this key, as plain row arrays matching BUNDLED_CSV's own column
// order, so they merge into the working dataset with zero special-casing anywhere else in the
// app (search, sort, formulas, expand-view all just see extra rows).
const CUSTOM_CREATURES_KEY = "paleo_custom_creatures";
const REGION_OPTIONS = ["Aquatic","Cenozoic","Jurassic"];
const CLASS_OPTIONS = ["Amphibian","Carnivore","Cave","Cavern","Herbivore","Pterosaur","Reef","Savannah","Snow","Surface"];
const RARITY_OPTIONS = ["Boss","Common","Legendary","Rare","Star","Super Rare","Super Star","Tournament","Toy","VIP"];
const HYBRID_TYPE_OPTIONS = ["Non Hybrid","Hybrid","Super Hybrid"];
function loadCustomCreatures()
{
  try
  {
    const raw = localStorage.getItem(CUSTOM_CREATURES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  }
  catch
  {
    return [];
  }
}
function saveCustomCreatures(rows)
{
  try
  {
    localStorage.setItem(CUSTOM_CREATURES_KEY, JSON.stringify(rows));
  }
  catch
  {
    // ignore: storage unavailable (private mode or quota)
  }
}

// Local edits to BUNDLED (non-custom) creatures - e.g. patching in a game balance update -
// stored as {NAME: row} so lookup/replace by name is O(1) when rebuilding the working dataset.
// Applied on top of BUNDLED_CSV's parsed rows, underneath custom creatures.
const CREATURE_OVERRIDES_KEY = "paleo_creature_overrides";
function loadOverrides()
{
  try
  {
    const raw = localStorage.getItem(CREATURE_OVERRIDES_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return (obj && typeof obj==="object" && !Array.isArray(obj)) ? obj : {};
  }
  catch
  {
    return {};
  }
}
function saveOverrides(obj)
{
  try
  {
    localStorage.setItem(CREATURE_OVERRIDES_KEY, JSON.stringify(obj));
  }
  catch
  {
    // ignore: storage unavailable (private mode or quota)
  }
}
function applyOverrides(bundledParsed, overrides)
{
  if(!Object.keys(overrides).length)
    return bundledParsed;
  return bundledParsed.map((row,i)=>{
    if(i===0)
      return row; // header
    const key = (row[0]||"").trim().toUpperCase();
    return overrides[key] || row;
  });
}

function emptyCreatureForm()
{
  return {
    name:"", regions:[REGION_OPTIONS[0]], classes:[CLASS_OPTIONS[0]], rarity:RARITY_OPTIONS[0], hybridType:HYBRID_TYPE_OPTIONS[0],
    flock:false, heroic:false, health:"", damage:"", ferocity:"",
    releaseDate:"", hatchTime:"", buyPrice:"", sellPrice:"", coinRate:"", coinTime:"",
    facts:"", evolutions:"", ingredients:"", hybrids:"",
  };
}
// Turns a saved row array back into form state, for editing an existing custom creature.
// Region/Class are stored as "/"-joined strings (e.g. "Carnivore/Surface") so multi-picks
// round-trip through the same single CSV field the rest of the dataset already uses.
function rowToCreatureForm(row)
{
  const coinsMatch = (row[14]||"").match(/^(.+?)\s*\/\s*(.+)$/);
  return {
    name:row[0]||"",
    regions:(row[1]||"").split("/").map(s=>s.trim()).filter(Boolean).length?(row[1]||"").split("/").map(s=>s.trim()).filter(Boolean):[REGION_OPTIONS[0]],
    classes:(row[2]||"").split("/").map(s=>s.trim()).filter(Boolean).length?(row[2]||"").split("/").map(s=>s.trim()).filter(Boolean):[CLASS_OPTIONS[0]],
    rarity:row[3]||RARITY_OPTIONS[0], hybridType:row[4]||HYBRID_TYPE_OPTIONS[0],
    flock:(row[5]||"").toUpperCase()==="TRUE", heroic:(row[6]||"").toUpperCase()==="TRUE",
    health:row[7]||"", damage:row[8]||"", ferocity:row[9]||"",
    releaseDate:row[10]||"", hatchTime:row[11]||"",
    buyPrice:row[12]||"", sellPrice:row[13]||"",
    coinRate:coinsMatch?coinsMatch[1].replace(/,/g,""):"", coinTime:coinsMatch?coinsMatch[2]:"",
    facts:splitPipeList(row[15]).join("\n"), evolutions:row[16]||"",
    ingredients:row[17]||"", hybrids:row[18]||"",
  };
}
function buildCustomRow(form)
{
  const coinRateNum = Number(form.coinRate);
  const coins = `${isFinite(coinRateNum)?coinRateNum.toLocaleString("en-US"):form.coinRate} / ${form.coinTime.trim()}`;
  return [
    form.name.trim().toUpperCase(),
    form.regions.join("/"), form.classes.join("/"), form.rarity, form.hybridType,
    form.flock?"TRUE":"FALSE", form.heroic?"TRUE":"FALSE",
    String(Number(form.health)), String(Number(form.damage)), String(Number(form.ferocity)),
    form.releaseDate.trim(), form.hatchTime.trim(),
    form.buyPrice.trim(), String(Number(form.sellPrice)),
    coins,
    splitPipeList(form.facts.replace(/\n/g,"|")).join(" | "),
    form.evolutions.trim(), form.ingredients.trim(), form.hybrids.trim(),
  ];
}
// Data-integrity guardrails: required fields, valid enum picks, positive finite numbers, and a
// duplicate-name check (case-insensitive) against everything already in the database.
function validateCustomForm(form, existingNamesUpper, editingOriginalName)
{
  const errors = [];
  const name = form.name.trim();
  if(!name)
    errors.push("Name is required.");
  else
  {
    const upper = name.toUpperCase();
    const isRename = !editingOriginalName || editingOriginalName.trim().toUpperCase()!==upper;
    if(isRename && existingNamesUpper.has(upper))
      errors.push(`"${name}" already exists in the database.`);
  }
  if(!form.regions?.length||!form.regions.every(r=>REGION_OPTIONS.includes(r)))
    errors.push("Pick at least one valid Region.");
  if(!form.classes?.length||!form.classes.every(c=>CLASS_OPTIONS.includes(c)))
    errors.push("Pick at least one valid Class.");
  if(!RARITY_OPTIONS.includes(form.rarity))
    errors.push("Pick a valid Rarity.");
  if(!HYBRID_TYPE_OPTIONS.includes(form.hybridType))
    errors.push("Pick a valid Hybrid Type.");
  for(const [fieldLabel,val] of [["Health",form.health],["Damage",form.damage],["Ferocity",form.ferocity],["Sell Price",form.sellPrice],["Coin Rate",form.coinRate]])
  {
    const n = Number(val);
    if(val===""||val==null||!isFinite(n)||n<=0)
      errors.push(fieldLabel+" must be a positive number.");
  }
  if(!form.buyPrice.trim())
    errors.push("Buy Price is required.");
  if(!form.coinTime.trim())
    errors.push("Coin Time is required (e.g. 8H).");
  return errors;
}

function MultiSelectChips({options,selected,onToggle,P})
{
  return (
    <div style={{display:"flex",flexWrap:"wrap",gap:"6px"}}>
      {options.map(o=>{
        const active = selected.includes(o);
        return (
          <button key={o} type="button" onClick={()=>onToggle(o)}
            style={{fontSize:"11px",padding:"6px 10px",borderRadius:"4px",fontFamily:"inherit",cursor:"pointer",
              background:active?P.accent:P.surface,color:active?P.bg:P.text,
              border:`1px solid ${active?P.accent:P.border}`,fontWeight:active?"bold":"normal"}}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

function CreatureFormModal({P,C,initialRow,isBundled,existingNamesUpper,onSave,onDelete,onClose})
{
  const isEdit = !!initialRow;
  const originalName = isEdit ? initialRow[0] : null;
  const [form,setForm] = useState(()=>isEdit?rowToCreatureForm(initialRow):emptyCreatureForm());
  const [stage,setStage] = useState("form"); // form | confirm | deleteConfirm
  const [errors,setErrors] = useState([]);
  const set = k => e => setForm(f=>({...f,[k]:e.target.type==="checkbox"?e.target.checked:e.target.value}));
  const toggleRegion = o => setForm(f=>({...f,regions:f.regions.includes(o)?f.regions.filter(x=>x!==o):[...f.regions,o]}));
  const toggleClass = o => setForm(f=>({...f,classes:f.classes.includes(o)?f.classes.filter(x=>x!==o):[...f.classes,o]}));
  const fInput = {width:"100%",background:P.surface,border:`1px solid ${P.border}`,color:P.text,padding:"10px 12px",borderRadius:"4px",fontSize:"14px",fontFamily:"inherit",outline:"none",boxSizing:"border-box"};
  const fLabel = {fontSize:"10px",color:P.header,letterSpacing:"1px",marginBottom:"5px",display:"block"};
  const fRow2 = {display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px",marginBottom:"10px"};
  const handleReview = () => {
    const errs = validateCustomForm(form, existingNamesUpper, originalName);
    if(errs.length)
    {
      setErrors(errs); return;
    }
    setErrors([]); setStage("confirm");
  };
  if(stage==="confirm")
    return (
      <div style={C.modal} onClick={onClose}>
        <div style={C.mbox} onClick={e=>e.stopPropagation()}>
          <div style={C.mtitle}>{isEdit?"CONFIRM CHANGES":"CONFIRM ADD"}</div>
          <div style={{fontSize:"12px",color:P.text,lineHeight:"1.6",marginBottom:"12px"}}>
            {isBundled
              ? <>Save these stat changes to <b style={{color:P.accent}}>{form.name.trim().toUpperCase()}</b>? This overrides the bundled data locally in your browser (persists here, won't sync to other devices) - you can revert to the original values any time.</>
              : <>{isEdit?"Save changes to ":"Add "}<b style={{color:P.accent}}>{form.name.trim().toUpperCase()}</b>{isEdit?" in":" to"} the database? This is stored locally in your browser and persists across sessions here, but won't sync to any other device.</>
            }
          </div>
          <div style={{display:"flex",gap:"8px"}}>
            <button style={{...C.mclose,marginTop:0,background:P.accent,color:P.bg,fontWeight:"bold"}} onClick={()=>onSave(buildCustomRow(form),originalName)}>{isEdit?"SAVE CHANGES":"ADD CREATURE"}</button>
            <button style={{...C.mclose,marginTop:0}} onClick={()=>setStage("form")}>BACK</button>
          </div>
        </div>
      </div>
    );

  if(stage==="deleteConfirm")
    return (
      <div style={C.modal} onClick={onClose}>
        <div style={C.mbox} onClick={e=>e.stopPropagation()}>
          <div style={C.mtitle}>{isBundled?"REVERT TO DEFAULT?":"DELETE CREATURE?"}</div>
          <div style={{fontSize:"12px",color:P.text,lineHeight:"1.6",marginBottom:"12px"}}>
            {isBundled
              ? <>Discard your local stat edits for <b style={{color:"#FF6B6B"}}>{originalName}</b> and restore the bundled default values?</>
              : <>Permanently delete <b style={{color:"#FF6B6B"}}>{originalName}</b> from your custom database? This can't be undone.</>
            }
          </div>
          <div style={{display:"flex",gap:"8px"}}>
            <button style={{...C.mclose,marginTop:0,background:"#FF6B6B",color:"#1a0d0d",fontWeight:"bold"}} onClick={()=>onDelete(originalName)}>{isBundled?"REVERT":"DELETE"}</button>
            <button style={{...C.mclose,marginTop:0}} onClick={()=>setStage("form")}>CANCEL</button>
          </div>
        </div>
      </div>
    );

  return (
    <div style={C.modal} onClick={onClose}>
      <div style={C.mbox} onClick={e=>e.stopPropagation()}>
        <div style={C.mtitle}>{isBundled?`EDIT STATS \u2014 ${originalName}`:isEdit?`EDIT ${originalName}`:"ADD CREATURE TO DATABASE"}</div>

        {errors.length>0 && (
          <div style={{background:"#1a0d0d",border:"1px solid #5a1a1a",borderRadius:"4px",padding:"10px 12px",marginBottom:"14px"}}>
            {errors.map((e,i)=><div key={i} style={{fontSize:"11px",color:"#FF6B6B"}}>&#8226; {e}</div>)}
          </div>
        )}

        <label style={fLabel}>NAME{isBundled?" (locked - renaming a bundled creature would break every Ingredients/Hybrids reference to it)":""}</label>
        <input style={{...fInput,marginBottom:"10px",opacity:isBundled?0.6:1,cursor:isBundled?"not-allowed":"text"}} value={form.name} onChange={set("name")} disabled={isBundled} placeholder="e.g. Stegosaurus"/>

        <label style={fLabel}>REGION <span style={{color:P.dim}}>-- tap to toggle, pick one or more</span></label>
        <div style={{marginBottom:"10px"}}>
          <MultiSelectChips options={REGION_OPTIONS} selected={form.regions} onToggle={toggleRegion} P={P}/>
        </div>

        <label style={fLabel}>CLASS <span style={{color:P.dim}}>-- tap to toggle, pick one or more</span></label>
        <div style={{marginBottom:"10px"}}>
          <MultiSelectChips options={CLASS_OPTIONS} selected={form.classes} onToggle={toggleClass} P={P}/>
        </div>

        <div style={fRow2}>
          <div><label style={fLabel}>RARITY</label>
            <select style={fInput} value={form.rarity} onChange={set("rarity")}>
              {RARITY_OPTIONS.map(o=><option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div><label style={fLabel}>HYBRID TYPE</label>
            <select style={fInput} value={form.hybridType} onChange={set("hybridType")}>
              {HYBRID_TYPE_OPTIONS.map(o=><option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        </div>
        <div style={{marginBottom:"10px"}}/>

        <div style={{display:"flex",gap:"16px",marginBottom:"10px"}}>
          <label style={{display:"flex",alignItems:"center",gap:"6px",fontSize:"11px",color:P.header}}>
            <input type="checkbox" checked={form.flock} onChange={set("flock")}/> FLOCK
          </label>
          <label style={{display:"flex",alignItems:"center",gap:"6px",fontSize:"11px",color:P.header}}>
            <input type="checkbox" checked={form.heroic} onChange={set("heroic")}/> HEROIC
          </label>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px",marginBottom:"10px"}}>
          <div><label style={fLabel}>HEALTH</label><input style={fInput} type="number" value={form.health} onChange={set("health")}/></div>
          <div><label style={fLabel}>DAMAGE</label><input style={fInput} type="number" value={form.damage} onChange={set("damage")}/></div>
          <div><label style={fLabel}>FEROCITY</label><input style={fInput} type="number" value={form.ferocity} onChange={set("ferocity")}/></div>
        </div>

        <div style={fRow2}>
          <div><label style={fLabel}>RELEASE DATE</label><input style={fInput} value={form.releaseDate} onChange={set("releaseDate")} placeholder="e.g. 6/9/2022"/></div>
          <div><label style={fLabel}>HATCH TIME</label><input style={fInput} value={form.hatchTime} onChange={set("hatchTime")} placeholder="e.g. 7D"/></div>
        </div>

        <div style={fRow2}>
          <div><label style={fLabel}>BUY PRICE</label><input style={fInput} value={form.buyPrice} onChange={set("buyPrice")} placeholder="e.g. 3000"/></div>
          <div><label style={fLabel}>SELL PRICE</label><input style={fInput} type="number" value={form.sellPrice} onChange={set("sellPrice")}/></div>
        </div>

        <div style={{...fRow2,marginBottom:"14px"}}>
          <div><label style={fLabel}>COIN RATE</label><input style={fInput} type="number" value={form.coinRate} onChange={set("coinRate")} placeholder="e.g. 243168"/></div>
          <div><label style={fLabel}>COIN TIME</label><input style={fInput} value={form.coinTime} onChange={set("coinTime")} placeholder="e.g. 8H"/></div>
        </div>

        <div style={{fontSize:"9px",color:P.dim,letterSpacing:"1px",marginBottom:"10px"}}>OPTIONAL DETAIL - leave blank to skip</div>

        <label style={fLabel}>FACTS (one per line)</label>
        <textarea style={{...fInput,minHeight:"70px",marginBottom:"10px"}} value={form.facts} onChange={set("facts")}/>

        <label style={fLabel}>EVOLUTIONS</label>
        <textarea style={{...fInput,minHeight:"50px",marginBottom:"10px"}} value={form.evolutions} onChange={set("evolutions")} placeholder="EVO1 LV10: Health=X, Damage=Y, Battle Cooldown ( Est. )=Z | EVO2 LV20: ..."/>

        <label style={fLabel}>INGREDIENTS (semicolon-separated)</label>
        <input style={{...fInput,marginBottom:"10px"}} value={form.ingredients} onChange={set("ingredients")} placeholder="e.g. Velociraptor ; Tyrannosaurus Rex"/>

        <label style={fLabel}>HYBRIDS (semicolon-separated)</label>
        <input style={{...fInput,marginBottom:"16px"}} value={form.hybrids} onChange={set("hybrids")} placeholder="e.g. Indominus Rex"/>

        <div style={{display:"flex",gap:"8px"}}>
          <button style={{...C.mclose,marginTop:0,background:P.accent,color:P.bg,fontWeight:"bold"}} onClick={handleReview}>REVIEW &amp; SAVE</button>
          {isEdit && <button style={{...C.mclose,marginTop:0,background:"#1a0d0d",color:"#FF6B6B"}} onClick={()=>setStage("deleteConfirm")}>{isBundled?"REVERT TO DEFAULT":"DELETE"}</button>}
        </div>
        <button style={C.mclose} onClick={onClose}>CANCEL</button>
      </div>
    </div>
  );
}

export function JWTGScreen({onBack,P,onDbEvent})
{
  const initData = useMemo(() => {
    const parsed = parseCSV(BUNDLED_CSV);
    const overrides = loadOverrides();
    const custom = loadCustomCreatures();
    const bundledWithOverrides = applyOverrides(parsed, overrides);
    const allRows = custom.length ? [...bundledWithOverrides, ...custom] : bundledWithOverrides;
    const cm = buildColMap(parsed[0]);
    return {
      rows: allRows, colMap: cm, nc: buildNumericCache(allRows, cm), headers: parsed[0],
      customNames: new Set(custom.map(r=>(r[0]||"").trim().toUpperCase())),
      overriddenNames: new Set(Object.keys(overrides)),
    };
  }, []);
  const [rows,setRows]       = useState(initData.rows);
  const [colMap,setColMap]   = useState(initData.colMap);
  const [nc,setNC]           = useState(initData.nc);
  const [headers,setHeaders] = useState(initData.headers);
  const [customNames,setCustomNames] = useState(initData.customNames);
  const [overriddenNames,setOverriddenNames] = useState(initData.overriddenNames);
  const longCols = useMemo(()=>{
    const idx = k => headers.findIndex(h=>(h||"").trim().toUpperCase()===k);
    return { FACTS:idx("FACTS"), EVOLUTIONS:idx("EVOLUTIONS"), INGREDIENTS:idx("INGREDIENTS"), HYBRIDS:idx("HYBRIDS") };
  },[headers]);
  const longColSet = useMemo(()=>new Set(Object.values(longCols).filter(i=>i!==-1)),[longCols]);
  const classCols = useMemo(()=>{
    const idx = k => headers.findIndex(h=>(h||"").trim().toUpperCase()===k);
    return { REGION:idx("REGION"), CLASS:idx("CLASS"), RARITY:idx("RARITY"), HYBRIDTYPE:idx("HYBRID TYPE") };
  },[headers]);
  const [favs,setFavs]       = useState(()=>{try
  {
    const s=localStorage.getItem("paleo_favs");return s?new Set(JSON.parse(s)):new Set();
  }
  catch
  {
    return new Set();
  }});
  const [showFavsOnly,setFavsOnly] = useState(false);
  const toggleFav = name => {
    setFavs(prev => {
      const next = new Set(prev);
      next.has(name)?next.delete(name):next.add(name);
      try
      {
        localStorage.setItem("paleo_favs",JSON.stringify([...next]));
      }
      catch
      {
        // ignore: storage unavailable (private mode or quota)
      }
      return next;
    });
  };
  const [formula,setFormula] = useState("");
  const [criteria,setCrit]   = useState("");
  const [results,setResults] = useState(null);
  const [status,setStatus]   = useState("Database Operational. Parsed "+(initData.rows.length-1)+" entries from Paleo file.");
  const [error,setError]     = useState(null);
  const [showHelp,setHelp]   = useState(false);
  const [showAlias,setAlias] = useState(false);
  const [goat,setGoat]       = useState(false);
  const [expanded,setExpanded] = useState(null);
  const [sortCol,setSortCol]   = useState(null);
  const [sortAsc,setSortAsc]   = useState(false);
  const [search,setSearch]     = useState("");
  const [topN,setTopN]         = useState(0);
  const [scrollTarget,setScrollTarget] = useState(null);
  const [formTarget,setFormTarget] = useState(null); // null=closed, "new"=add mode, or a row array to edit
  const [treeTarget,setTreeTarget] = useState(null); // null=closed, string=creature name
  const [battleTarget,setBattleTarget] = useState(null); // null=closed, string=initial creature name
  // Jump to a creature named in an Ingredients/Hybrids chip: clear the view-narrowing filters
  // (search/favorites/top-N) so it's visible, auto-expand it, and scroll it into view. Criteria
  // filtering is left alone since that's a deliberate part of the current ranking, not just a
  // view filter - if it excludes the target, we surface a status message instead of a dialog.
  const navigateToCreature = useCallback((rawName)=>{
    if(!results)
    {
      setStatus(`"${rawName.trim()}" not found - no data loaded.`); return;
    }
    const target = findCreatureByName(results, rawName, r=>r.name);
    if(!target)
    {
      setStatus(`"${stripDnaSuffix(rawName)||rawName.trim()}" isn't in the current list - it may be excluded by your criteria filter, or isn't in the loaded database.`);
      return;
    }
    setSearch(""); setFavsOnly(false); setTopN(0);
    setExpanded(target.name);
    setScrollTarget(target.name);
  },[results]);
  useEffect(()=>{
    if(!scrollTarget)
      return;
    const el = document.getElementById(jwtgRowId(scrollTarget));
    if(el)
      el.scrollIntoView({behavior:"smooth",block:"center"});
    setScrollTarget(null);
  },[scrollTarget]);

  // Rebuilds rows/colMap/nc/customNames/overriddenNames from BUNDLED_CSV + current overrides +
  // current custom set, then drops into a fresh unscored browse (criteria filter preserved) so
  // nothing shown is stale - an active formula ranking would otherwise keep referencing
  // pre-edit row data.
  const refreshData = (updatedOverrides, updatedCustom, statusMsg) => {
    const bundledParsed = parseCSV(BUNDLED_CSV);
    const bundledWithOverrides = applyOverrides(bundledParsed, updatedOverrides);
    const allRows = updatedCustom.length ? [...bundledWithOverrides, ...updatedCustom] : bundledWithOverrides;
    const cm = buildColMap(bundledParsed[0]);
    const n = buildNumericCache(allRows, cm);
    setRows(allRows); setColMap(cm); setNC(n); setHeaders(bundledParsed[0]);
    setCustomNames(new Set(updatedCustom.map(r=>(r[0]||"").trim().toUpperCase())));
    setOverriddenNames(new Set(Object.keys(updatedOverrides)));
    setFormula(""); setSortCol(null); setError(null);
    const critTokens = criteria.trim()?preprocessTokens(criteria):[];
    setResults(buildBrowseResults(allRows, n, cm, critTokens));
    setStatus(statusMsg);
  };
  const handleSaveCreature = (newRow, originalName) => {
    const custom = loadCustomCreatures();
    const updatedCustom = originalName
      ? custom.map(r => (r[0]||"").trim().toUpperCase()===originalName.trim().toUpperCase() ? newRow : r)
      : [...custom, newRow];
    saveCustomCreatures(updatedCustom);
    refreshData(loadOverrides(), updatedCustom, (originalName?"Updated ":"Added ")+newRow[0]+" in the database.");
    onDbEvent?.((originalName?"Edited: ":"Added: ")+newRow[0], true);
    setFormTarget(null);
    setExpanded(newRow[0]);
  };
  const handleDeleteCreature = (name) => {
    const custom = loadCustomCreatures();
    const updatedCustom = custom.filter(r => (r[0]||"").trim().toUpperCase()!==name.trim().toUpperCase());
    saveCustomCreatures(updatedCustom);
    refreshData(loadOverrides(), updatedCustom, "Deleted "+name+" from the database.");
    onDbEvent?.("Deleted: "+name, false);
    setFormTarget(null);
    if(expanded===name)
      setExpanded(null);
  };
  // Bundled (non-custom) creatures: name is locked in the form (renaming would break every
  // Ingredients/Hybrids cross-reference elsewhere in the dataset), so overrides are always a
  // same-name replacement keyed by the original bundled name.
  const handleSaveOverride = (newRow, originalName) => {
    const overrides = loadOverrides();
    const key = originalName.trim().toUpperCase();
    const updated = {...overrides, [key]: newRow};
    saveOverrides(updated);
    refreshData(updated, loadCustomCreatures(), "Updated "+newRow[0]+"'s stats.");
    onDbEvent?.("Edited: "+newRow[0], true);
    setFormTarget(null);
    setExpanded(newRow[0]);
  };
  const handleRevertOverride = (name) => {
    const overrides = loadOverrides();
    const key = name.trim().toUpperCase();
    const updated = {...overrides};
    delete updated[key];
    saveOverrides(updated);
    refreshData(updated, loadCustomCreatures(), "Reverted "+name+" to its default stats.");
    onDbEvent?.("Reverted: "+name, false);
    setFormTarget(null);
  };
  const run=useCallback(()=>{
    if(!rows||!colMap||!nc)
    {
      setError("Data state: Standby. Load a file first.");return;
    }
    const critsUp=criteria.toUpperCase();
    if(critsUp.includes("LYTHRONAX")||critsUp.includes("GOAT"))
    {
      setGoat(true);return;
    }
    const raw=formula.trim();
    const critTokens=criteria.trim()?preprocessTokens(criteria):[];
    if(!raw)
    {
      const res=buildBrowseResults(rows,nc,colMap,critTokens);
      setResults(res);setError(null);setSortCol(null);
      setStatus("Browsing full database, unscored ["+res.length+" record"+(res.length===1?"":"s")+"]"+(critTokens.length?" \u2014 criteria filter applied.":"."));
      return;
    }
    const inlineFn=detectInlineFerocity(raw);
    if(inlineFn)
    {
      const res=[];
      for(let i=1;i<rows.length;i++)
      {
        const row=rows[i];if(!row||!row[0]?.trim())
          continue;
        const n2=nc[i-1],fullRow=row.join(" ").toUpperCase();
        if(critTokens.length&&!evaluateLogic(critTokens,fullRow,row,n2,colMap))
          continue;
        const name=colMap.NAME!==-1&&colMap.NAME<row.length?row[colMap.NAME]:row[0];
        res.push({name,score:inlineFn(n2),row});
      }
      res.sort((a,b)=>b.score-a.score);
      setResults(res);setError(null);setSortCol(null);
      setStatus("Metrics compiled cleanly. Formula: "+raw.toUpperCase()+" ["+res.length+" records matched]");
      return;
    }
    let rawNum,rawDen;
    if(/[/:]/.test(raw))
    {
      const p=raw.split(/[/:]/,2);rawNum=p[0].toUpperCase().trim();rawDen=p[1].toUpperCase().trim();
    }
    else
    {
      rawNum=raw.toUpperCase().trim();rawDen="1";
    }
    const canonNum=resolveAlias(rawNum),canonDen=rawDen==="1"?"1":resolveAlias(rawDen);
    if(!canonNum||!canonDen)
    {
      setError("Execution Aborted: Invalid evaluation structural identifier string.");return;
    }
    const isSellDna=canonNum==="SELL"&&canonDen==="DNA";
    const k1=canonDen==="DNA"&&!isSellDna?10000:0;
    const sdMulti=canonDen==="DNA"?14:1,ambMulti=canonDen==="DNA"?8:1;
    const res=computeScores(rows,nc,colMap,canonNum,canonDen,critTokens,isSellDna,k1,sdMulti,ambMulti);
    setResults(res);setError(null);setSortCol(null);
    setStatus("Metrics compiled cleanly. Formula: "+raw.toUpperCase()+" ["+res.length+" records matched]");
  },[rows,colMap,nc,formula,criteria]);
  const reset=()=>{
    setFormula("");setCrit("");setSortCol(null);setError(null);
    if(!rows||!colMap||!nc)
    {
      setResults(null);setStatus("Reset.");return;
    }
    const res=buildBrowseResults(rows,nc,colMap,[]);
    setResults(res);
    setStatus("Reset \u2014 browsing full database, unscored ["+res.length+" record"+(res.length===1?"":"s")+"].");
  };
  // Startup behaves exactly like tapping RESET ENGINE - an unscored browse of the full
  // database - rather than silently auto-running a default formula.
  useEffect(()=>{ reset(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [exportMsg,setExportMsg]=useState(null);
  const exportResults=()=>{
    if(!results)
      return;
    const lines=["RANK,CREATURE,SCORE",...displayResults.map(r=>`${results.indexOf(r)+1},"${r.name.replace(/"/g,'""')}",${r.score!=null?r.score.toFixed(2):"N/A"}`)];
    const csv=lines.join("\n");
    if(navigator.clipboard&&navigator.clipboard.writeText)

      navigator.clipboard.writeText(csv)
        .then(()=>{setExportMsg("Rankings copied to clipboard!");setTimeout(()=>setExportMsg(null),3000);})
        .catch(()=>{setExportMsg("Copy failed - try again.");setTimeout(()=>setExportMsg(null),3000);});

    else
    {
      const uri="data:text/csv;charset=utf-8,"+encodeURIComponent(csv);
      const a=document.createElement("a");a.href=uri;a.download="jwtg_rankings.csv";
      document.body.appendChild(a);a.click();document.body.removeChild(a);
    }
  };
  const displayResults = useMemo(()=>{
    if(!results)
      return results;
    let out = [...results];
    if(search.trim())
      out=out.filter(r=>r.name.toUpperCase().includes(search.trim().toUpperCase()));
    if(showFavsOnly)
      out=out.filter(r=>favs.has(r.name));
    if(sortCol!==null)
      out.sort((a,b)=>{
        if(sortCol==="rank")
        {
          const va=results.indexOf(a),vb=results.indexOf(b);return sortAsc?va-vb:vb-va;
        }
        if(sortCol==="name")
          return sortAsc?a.name.localeCompare(b.name):b.name.localeCompare(a.name);
        if(sortCol==="score")
        {
          if(a.score==null||b.score==null)
            return a.name.localeCompare(b.name); return sortAsc?a.score-b.score:b.score-a.score;
        }
        return 0;
      });
    if(topN>0)
      out=out.slice(0,topN);
    return out;
  },[results,search,showFavsOnly,favs,sortCol,sortAsc,topN]);
  const toggleSort=col=>{if(sortCol===col)
    setSortAsc(a=>!a);else
  {
    setSortCol(col);setSortAsc(false);
  }};
  const arr=col=>sortCol===col?(sortAsc?" ^":" v"):"";
  const C={
    wrap:{minHeight:"100vh",background:P.bg,fontFamily:"Courier New,monospace",color:P.text,paddingBottom:"40px"},
    hdr:{position:"sticky",top:0,zIndex:10,boxShadow:"0 4px 12px -6px rgba(0,0,0,0.5)",background:`linear-gradient(135deg,${P.surface} 0%,${P.card} 100%)`,borderBottom:`1px solid ${P.border}`,padding:"14px 16px",display:"flex",alignItems:"center",gap:"12px"},
    backBtn:{background:"none",border:`1px solid ${P.border}`,color:P.dim,padding:"6px 12px",borderRadius:"4px",fontFamily:"inherit",fontSize:"11px",cursor:"pointer"},
    card:{background:P.card,border:`1px solid ${P.border}`,borderRadius:"6px",margin:"12px 16px 0",padding:"14px"},
    label:{fontSize:"11px",color:P.header,letterSpacing:"1px",marginBottom:"6px",display:"block"},
    fRow:{display:"flex",alignItems:"center",gap:"8px"},
    input:{flex:1,background:P.surface,border:`1px solid ${P.border}`,color:P.text,padding:"10px 12px",borderRadius:"4px",fontSize:"14px",fontFamily:"inherit",outline:"none"},
    btnRow:{display:"flex",gap:"8px",marginTop:"10px"},
    btnP:{flex:2,background:P.accent,color:P.bg,border:"none",padding:"13px",borderRadius:"4px",fontSize:"12px",fontWeight:"bold",letterSpacing:"2px",fontFamily:"inherit",cursor:"pointer"},
    btnS:{flex:1,background:"transparent",color:P.header,border:`1px solid ${P.border}`,padding:"13px",borderRadius:"4px",fontSize:"11px",letterSpacing:"1px",fontFamily:"inherit",cursor:"pointer"},
    upload:{border:`2px dashed ${P.border}`,borderRadius:"6px",margin:"12px 16px 0",padding:"20px 16px",textAlign:"center",cursor:"pointer",background:P.surface},
    sb:{margin:"10px 16px 0",padding:"8px 12px",background:P.surface,border:`1px solid ${P.border}`,borderRadius:"4px",fontSize:"11px",color:P.dim},
    eb:{margin:"10px 16px 0",padding:"8px 12px",background:"#1a0d0d",border:"1px solid #5a1a1a",borderRadius:"4px",fontSize:"11px",color:"#FF6B6B"},
    tw:{margin:"12px 16px 0",overflowX:"auto",border:`1px solid ${P.border}`,borderRadius:"6px",background:P.surface},
    th:{padding:"10px 8px",color:P.header,fontSize:"10px",letterSpacing:"2px",borderBottom:`1px solid ${P.border}`,cursor:"pointer",userSelect:"none",whiteSpace:"nowrap"},
    td:{padding:"9px 8px",fontSize:"12px",borderBottom:`1px solid ${P.card}`},
    modal:{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:1000},
    mbox:{background:P.card,border:`1px solid ${P.border}`,borderRadius:"12px 12px 0 0",width:"100%",maxWidth:"600px",maxHeight:"80vh",overflowY:"auto",padding:"20px 16px"},
    mtitle:{color:P.accent,fontSize:"13px",letterSpacing:"2px",fontWeight:"bold",marginBottom:"14px"},
    mclose:{width:"100%",background:P.surface,border:"none",color:P.text,padding:"13px",borderRadius:"4px",fontSize:"12px",letterSpacing:"1px",fontFamily:"inherit",cursor:"pointer",marginTop:"16px"},
    arow:{display:"flex",gap:"8px",padding:"6px 0",borderBottom:`1px solid ${P.border}`,fontSize:"11px"},
    expBox:{background:P.bg,borderTop:`1px solid ${P.border}`,padding:"12px 16px"},
    expGrid:{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))",gap:"8px"},
    expKey:{fontSize:"10px",color:P.dim,letterSpacing:"1px"},
    expVal:{fontSize:"11px",color:P.text,fontWeight:"bold",marginTop:"2px",wordBreak:"break-word"},
  };
  return (
    <div style={C.wrap}>
      <div style={C.hdr}>
        <button style={C.backBtn} onClick={onBack}>&#9664; HOME</button>
        <div>
          <p style={{margin:0,fontSize:"13px",fontWeight:"bold",color:P.accent,letterSpacing:"2px"}}>JW: THE GAME</p>
          <p style={{margin:0,fontSize:"10px",color:P.dim}}>Creature Ranking Calculator</p>
        </div>
        <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:"8px"}}>
          <button onClick={()=>setTreeTarget(expanded||"INDORAPTOR")} title="Open Hybrid / Ingredient Tree"
            style={{background:P.surface,border:`1px solid ${P.border}`,color:P.header,padding:"6px 10px",borderRadius:"4px",fontFamily:"inherit",fontSize:"10px",letterSpacing:"1px",cursor:"pointer"}}>
            TREE
          </button>
          <button onClick={()=>setBattleTarget(expanded||"INDORAPTOR")} title="Open PvE / PvP Battle Simulator"
            style={{background:P.surface,border:`1px solid ${P.border}`,color:P.header,padding:"6px 10px",borderRadius:"4px",fontFamily:"inherit",fontSize:"10px",letterSpacing:"1px",cursor:"pointer"}}>
            BATTLE
          </button>
          <button onClick={()=>setFormTarget("new")} title="Add creature to database"
            style={{width:"30px",height:"30px",borderRadius:"50%",background:P.accent,color:P.bg,border:"none",fontSize:"18px",fontWeight:"bold",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1}}>
            +
          </button>
        </div>
      </div>

      <div style={C.card}>
        <label style={C.label}>SCORE FORMULA</label>
        <div style={C.fRow}>
          <input style={C.input} value={formula} onChange={e=>setFormula(e.target.value)}
            placeholder="e.g. FEROCITY" onKeyDown={e=>e.key==="Enter"&&run()}/>
          <HelpBtn onClick={()=>setAlias(true)} P={P}/>
        </div>
        <div style={{height:"10px"}}/>
        <label style={C.label}>CRITERIA / FILTERS <span style={{color:P.border}}>-- optional</span></label>
        <div style={C.fRow}>
          <input style={C.input} value={criteria} onChange={e=>setCrit(e.target.value)}
            placeholder="e.g. tournament && !aquatic" onKeyDown={e=>e.key==="Enter"&&run()}/>
          <HelpBtn onClick={()=>setHelp(true)} P={P}/>
        </div>
        <div style={C.btnRow}>
          <button style={C.btnP} onClick={run}>UPDATE RANKINGS</button>
          <button style={C.btnS} onClick={reset}>RESET ENGINE</button>
          <button style={C.btnS} onClick={exportResults}>EXPORT</button>
        </div>
        {exportMsg&&<div style={{fontSize:"11px",color:P.accent,marginTop:"8px",textAlign:"center"}}>{exportMsg}</div>}
      </div>

      {error  && <div style={C.eb}>&#9888; {error}</div>}
      {!error && <div style={C.sb}>{status}</div>}

      {results && (
        <div style={{margin:"10px 16px 0",display:"flex",gap:"8px",alignItems:"center"}}>
          <input
            style={{flex:1,background:P.surface,border:`1px solid ${P.border}`,color:P.text,padding:"8px 12px",borderRadius:"4px",fontSize:"13px",fontFamily:"inherit",outline:"none"}}
            value={search} onChange={e=>setSearch(e.target.value)}
            placeholder="Search creatures..."/>
          <button onClick={()=>setFavsOnly(f=>!f)}
            style={{background:showFavsOnly?P.accent:P.surface,border:`1px solid ${showFavsOnly?P.accent:P.border}`,color:showFavsOnly?P.bg:P.header,
              padding:"8px 12px",borderRadius:"4px",fontSize:"13px",fontFamily:"inherit",cursor:"pointer",whiteSpace:"nowrap"}}>
            &#9733;
          </button>
          <select
            value={topN} onChange={e=>setTopN(+e.target.value)}
            style={{background:P.surface,border:`1px solid ${P.border}`,color:P.header,padding:"8px 10px",borderRadius:"4px",fontSize:"12px",fontFamily:"inherit",outline:"none",cursor:"pointer"}}>
            <option value={0}>All</option>
            <option value={10}>Top 10</option>
            <option value={25}>Top 25</option>
            <option value={50}>Top 50</option>
            <option value={100}>Top 100</option>
          </select>
        </div>
      )}
      {displayResults && (
        <div style={C.tw}>
          <table style={{width:"100%",borderCollapse:"collapse",minWidth:"320px"}}>
            <thead>
              <tr>
                <th style={{...C.th,textAlign:"center",width:"44px"}} onClick={()=>toggleSort("rank")}># {arr("rank")}</th>
                <th style={{...C.th,textAlign:"left"}} onClick={()=>toggleSort("name")}>CREATURE {arr("name")}</th>
                <th style={{...C.th,textAlign:"right",width:"90px"}} onClick={()=>toggleSort("score")}>SCORE {arr("score")}</th>
              </tr>
            </thead>
            <tbody>
              {displayResults.length===0?(
                <tr><td colSpan={3} style={{padding:"30px",textAlign:"center",color:P.dim,fontSize:"12px"}}>No database entities found matching evaluation parameter criteria blocks.</td></tr>
              ):displayResults.map((r,i)=>{
                const origRank=results.indexOf(r);
                const medal=(r.score!=null&&origRank<3)?MEDAL[origRank]:null;
                const isExp=expanded===r.name;
                return (
                  <React.Fragment key={r.name+i}>
                    <tr id={jwtgRowId(r.name)} onClick={()=>setExpanded(isExp?null:r.name)} style={{background:i%2===0?P.surface:"transparent",cursor:"pointer"}}>
                      <td style={{...C.td,textAlign:"center",color:medal||P.dim,fontWeight:medal?"bold":"normal"}}>
                        {medal?["1st","2nd","3rd"][origRank]:origRank+1}
                      </td>
                      <td style={{...C.td,textAlign:"left",color:medal||P.text,fontWeight:medal?"bold":"normal",wordBreak:"break-word"}}>
                        <span onClick={e=>{e.stopPropagation();toggleFav(r.name);}} style={{marginRight:"6px",cursor:"pointer",color:favs.has(r.name)?P.accent:P.border,fontSize:"13px"}}>&#9733;</span>
                        {r.name} <span style={{color:P.border,fontSize:"10px"}}>{isExp?"v":">"}</span>
                      </td>
                      <td style={{...C.td,textAlign:"right",color:medal||P.text,fontVariantNumeric:"tabular-nums"}}>
                        {r.score!=null?r.score.toFixed(2):"\u2013"}
                      </td>
                    </tr>
                    {isExp&&(
                      <tr>
                        <td colSpan={3} style={{padding:0}}>
                          <div style={C.expBox}>
                            <div style={{display:"flex",flexWrap:"wrap",gap:"8px",marginBottom:"12px"}}>
                              {r.score==null && (
                                <button onClick={()=>setFormTarget({row:r.row,isBundled:!customNames.has(r.name.trim().toUpperCase())})}
                                  style={{background:"none",border:`1px solid ${P.accent}`,color:P.accent,padding:"6px 12px",borderRadius:"4px",fontFamily:"inherit",fontSize:"10px",letterSpacing:"1px",cursor:"pointer"}}>
                                  &#9998; {customNames.has(r.name.trim().toUpperCase())?"EDIT CUSTOM ENTRY":overriddenNames.has(r.name.trim().toUpperCase())?"EDIT STATS (MODIFIED)":"EDIT STATS"}
                                </button>
                              )}
                              <button onClick={()=>setTreeTarget(r.name)}
                                style={{background:"none",border:`1px solid ${P.border}`,color:P.header,padding:"6px 12px",borderRadius:"4px",fontFamily:"inherit",fontSize:"10px",letterSpacing:"1px",cursor:"pointer"}}>
                                HYBRID TREE
                              </button>
                              <button onClick={()=>setBattleTarget(r.name)}
                                style={{background:"none",border:`1px solid ${P.border}`,color:P.header,padding:"6px 12px",borderRadius:"4px",fontFamily:"inherit",fontSize:"10px",letterSpacing:"1px",cursor:"pointer"}}>
                                &#9876; BATTLE SIM
                              </button>
                            </div>
                            {r.score!=null ? (
                              <FormulaModeFields row={r.row} colMap={colMap} classCols={classCols} C={C} P={P}/>
                            ) : (
                              <>
                                <div style={C.expGrid}>
                                  {headers.map((h,hi)=>{
                                    if(hi===colMap.NAME||longColSet.has(hi))
                                      return null;
                                    return (
                                      <div key={hi}>
                                        <div style={C.expKey}>{h.toUpperCase()}</div>
                                        <CopyableValue P={P} style={C.expVal} value={(r.row[hi]||"--").replace(/^"?|"?$/g,"").trim()||"--"}/>
                                      </div>
                                    );
                                  })}
                                </div>
                                <ExpandedLongFields row={r.row} headers={headers} longCols={longCols} C={C} P={P} onNavigate={navigateToCreature}/>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!displayResults&&!error&&rows&&(
        <div style={{...C.card,textAlign:"center",padding:"30px 16px"}}>
          <div style={{color:P.accent,fontSize:"20px",marginBottom:"8px"}}>&#x2B21;</div>
          <div style={{color:P.dim,fontSize:"12px",letterSpacing:"1px"}}>Enter a formula and tap UPDATE RANKINGS</div>
          <div style={{color:P.border,fontSize:"11px",marginTop:"6px"}}>Try: FEROCITY &nbsp;|&nbsp; HP &nbsp;|&nbsp; FEROCITY(HP + 8.1*ATK)</div>
        </div>
      )}

      {showHelp&&(
        <div style={C.modal} onClick={()=>setHelp(false)}>
          <div style={C.mbox} onClick={e=>e.stopPropagation()}>
            <div style={C.mtitle}>SYSTEM SYNTAXES</div>
            <pre style={{color:P.header,fontSize:"11px",lineHeight:"1.7",whiteSpace:"pre-wrap"}}>{JWTG_HELP}</pre>
            <button style={C.mclose} onClick={()=>setHelp(false)}>CLOSE INTERFACE</button>
          </div>
        </div>
      )}
      {showAlias&&(
        <div style={C.modal} onClick={()=>setAlias(false)}>
          <div style={C.mbox} onClick={e=>e.stopPropagation()}>
            <div style={C.mtitle}>COMPLETE STAT MAP ALIASES</div>
            <div style={{fontSize:"10px",color:P.dim,marginBottom:"10px"}}>Combine keywords with "/" or ":". Example: FEROCITY/DNA</div>
            {ALIAS_DISPLAY.map(([canon,alts])=>(
              <div key={canon} style={C.arow}>
                <span style={{color:P.accent,minWidth:"140px",flexShrink:0}}>{canon}</span>
                <span style={{color:P.header}}>{alts.join(", ")}</span>
              </div>
            ))}
            <button style={C.mclose} onClick={()=>setAlias(false)}>CLOSE LAYOUT</button>
          </div>
        </div>
      )}
      {formTarget && (
        <CreatureFormModal P={P} C={C}
          initialRow={formTarget==="new"?null:formTarget.row}
          isBundled={formTarget!=="new"&&formTarget.isBundled}
          existingNamesUpper={new Set(rows.slice(1).map(r=>(r[0]||"").trim().toUpperCase()))}
          onSave={formTarget!=="new"&&formTarget.isBundled?handleSaveOverride:handleSaveCreature}
          onDelete={formTarget!=="new"&&formTarget.isBundled?handleRevertOverride:handleDeleteCreature}
          onClose={()=>setFormTarget(null)}
        />
      )}
      {treeTarget && (
        <HybridTreeModal P={P} C={C}
          rows={rows}
          colMap={colMap}
          longCols={longCols}
          initialCreatureName={treeTarget}
          onJumpToCreature={navigateToCreature}
          onClose={()=>setTreeTarget(null)}
        />
      )}
      {battleTarget && (
        <BattleSimModal P={P} C={C}
          rows={rows}
          colMap={colMap}
          classCols={classCols}
          evoColIdx={longCols.EVOLUTIONS}
          initialCreatureName={battleTarget}
          onClose={()=>setBattleTarget(null)}
        />
      )}
      {goat&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.95)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",zIndex:2000}}>
          <div style={{fontSize:"18px",letterSpacing:"6px",color:"#fff",fontFamily:"Times New Roman,serif",marginBottom:"20px",textAlign:"center"}}>
            K &nbsp; I &nbsp; N &nbsp; G &nbsp;&nbsp;&nbsp; L &nbsp; Y &nbsp; T &nbsp; H &nbsp; R &nbsp; O &nbsp; N &nbsp; A &nbsp; X
          </div>
          <img src={GOAT_IMG} alt="King Lythronax" style={{width:"280px",height:"280px",objectFit:"contain",border:"2px solid #D4AF37"}}/>
          <div style={{color:"#D4AF37",fontSize:"10px",letterSpacing:"2px",marginTop:"14px"}}>THE ONE TRUE GOAT &nbsp;*&nbsp; LVL 10 SOLOS</div>
          <button onClick={()=>setGoat(false)} style={{marginTop:"20px",background:"transparent",border:"1px solid #D4AF37",color:"#D4AF37",padding:"12px 32px",fontFamily:"inherit",fontSize:"11px",letterSpacing:"2px",cursor:"pointer",borderRadius:"2px"}}>RETURN TO COURT</button>
        </div>
      )}
    </div>
  );
}
