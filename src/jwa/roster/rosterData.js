import { JWA_ABILITYDEX_CSV, JWA_DINODEX_CSV, JWA_OMEGA_TRAINING_CSV } from "../../data/jwaCsv.js";
import { compileFormula, evaluateBoolean } from "../../shared/parsers.js";
import { parseCSV, splitSemiList } from "../../shared/utils.js";

// --- JWA Roster & Abilitydex ---
// Parsed once at module load from bundled CSV constants (see parseCSV, defined below in the JWTG section).
function parseJwaAbilitydex(csvText)
{
  const rows = parseCSV(csvText);
  const header = rows[0];
  const list = [];
  for(let i=1; i<rows.length; i++)
  {
    const [name, trigger, description] = rows[i];
    if(!name)
      continue;
    list.push({name:name.trim(), trigger:(trigger||"").trim(), description:(description||"").trim()});
  }
  return {header, abilities:list};
}

function parseJwaDinodex(csvText)
{
  const rows = parseCSV(csvText);
  const header = rows[0];
  const iName = header.indexOf("Creature");
  const iRarity = header.indexOf("Rarity");
  const iClass = header.indexOf("Class");
  const iHybrid = header.indexOf("Hybrid Type");
  const iAbilities = header.indexOf("Abilities");
  const out = [];
  for(let i=1; i<rows.length; i++)
  {
    const r = rows[i];
    if(!r[iName])
      continue;
    const abilities = (r[iAbilities]||"").split(";").map(a=>a.trim()).filter(Boolean);
    out.push({ name:r[iName], rarity:r[iRarity]||"", class:r[iClass]||"", hybrid:r[iHybrid]||"", abilities, row:r });
  }
  return {header, creatures:out};
}

let _jwaRosterCache = null, _jwaAbilitydexCache = null, _jwaAbilityMapCache = null;
export function getJwaRoster()
{
  if(!_jwaRosterCache)
  {
    const base = parseJwaDinodex(JWA_DINODEX_CSV);
    const {abilities} = getJwaAbilitydex();
    // Reactive "Enhancement Track LV5 <Creature>" abilities are named per-creature but never
    // listed in the Dinodex's own Abilities column, so they'd otherwise never show on a
    // creature's card. Attach them here by matching the creature name embedded in the ability
    // name - generic, so any future creature with this ability just works once its entry
    // exists in JWA_ABILITYDEX_CSV, no per-creature wiring needed.
    const enhancementByCreature = {};
    for(const a of abilities)
    {
      const m = a.name.match(/^Enhancement Track LV5\s*\[(.+)\]\s*$/i);
      if(m)
        enhancementByCreature[m[1].trim().toUpperCase()] = a.name;
    }
    base.creatures.forEach(cr=>{
      const extra = enhancementByCreature[cr.name.trim().toUpperCase()];
      if(extra && !cr.abilities.includes(extra))
        cr.abilities.push(extra);
    });
    _jwaRosterCache = base;
  }
  return _jwaRosterCache;
}
export function getJwaAbilitydex()
{
  if(!_jwaAbilitydexCache)
    _jwaAbilitydexCache = parseJwaAbilitydex(JWA_ABILITYDEX_CSV);
  return _jwaAbilitydexCache;
}
export function getJwaAbilityMap()
{
  if(!_jwaAbilityMapCache)
  {
    const {abilities} = getJwaAbilitydex();
    _jwaAbilityMapCache = {};
    for(const a of abilities)
      _jwaAbilityMapCache[a.name] = a;
  }
  return _jwaAbilityMapCache;
}

// Omega Training: unlike every other rarity, Omegas don't gain stats from leveling - instead
// you spend per-stat "training points" that each add a fixed increment, up to a stat cap.
// Verified against JWA_DINODEX_CSV: base + increment*points == cap for every creature/stat.
let _omegaTrainingCache = null;
function parseOmegaTraining(csvText)
{
  const rows = parseCSV(csvText);
  const map = {};
  for(let i=1;i<rows.length;i++)
  {
    const r = rows[i];
    if(!r || !r[0]?.trim())
      continue;
    const unlocks = splitSemiList(r[1]).map(s=>{
      const m = s.match(/^(.*?)\s*\(LV(\d+)\)\s*$/i);
      return m ? {ability:m[1].trim(), level:parseInt(m[2],10)} : {ability:s.trim(), level:null};
    });
    map[r[0].trim().toUpperCase()] = {
      unlocks,
      caps:       {health:+r[2], damage:+r[3], speed:+r[4], armor:+r[5], crit:+r[6], critDamage:+r[7]},
      increments: {health:+r[8], damage:+r[9], speed:+r[10], armor:+r[11], crit:+r[12], critDamage:+r[13]},
      points:     {health:+r[14], damage:+r[15], speed:+r[16], armor:+r[17], crit:+r[18], critDamage:+r[19]},
    };
  }
  return map;
}
export function getOmegaTraining()
{
  if(!_omegaTrainingCache)
    _omegaTrainingCache = parseOmegaTraining(JWA_OMEGA_TRAINING_CSV);
  return _omegaTrainingCache;
}

// --- JWA Roster score formula + criteria filter (parallel to JWTG's, but scoped to JWA's own
// 6 stats and kept fully separate from JWTG's engine - different business logic, no shared
// state, zero risk of regressing the working JWTG side). ---
const JWA_STAT_MAP = {HP:"HP",HEALTH:"HP",DMG:"DMG",DAMAGE:"DMG",ATK:"DMG",ATTACK:"DMG",SPD:"SPD",SPEED:"SPD",ARM:"ARM",ARMOR:"ARM",CRIT:"CRIT",CRITCHANCE:"CRIT",CDMG:"CDMG",CRITDMG:"CDMG",CRITDAMAGE:"CDMG"};
// Parses a free-text formula like "HP + 3.2*DMG" or "DMG/SPD" into a scorer function over a
// {HP,DMG,SPD,ARM,CRIT,CDMG} cache. Supports +-*/ and implicit multiplication (e.g. "2HP").
export function parseJwaFormula(expr)
{
  return compileFormula(expr, t=>JWA_STAT_MAP[t]||t);
}
// Criteria evaluator: reuses tokenizeSearchQuery (already handles &&/||/!/non-vs-not correctly,
// e.g. "non hybrid" staying literal) for tokenizing, then extends leaf evaluation to recognize
// "STAT>NUMBER"-style numeric comparisons, falling back to substring text match otherwise -
// so "ARM>=30 && !hybrid" works in one expression.
export function evaluateJwaCriteria(tokens, nc, targetStr)
{
  if(!tokens.length)
    return true;
  return evaluateBoolean(tokens, token=>{
    const mm = token.match(/^([A-Z_]+)([><=]=?)(\d+\.?\d*)$/);
    const key = mm && (JWA_STAT_MAP[mm[1]]||mm[1]);
    if(mm && key in nc)
    {
      const val=nc[key], op=mm[2], lim=parseFloat(mm[3]);
      return op===">"?val>lim:op==="<"?val<lim:op===">="?val>=lim:op==="<="?val<=lim:val===lim;
    }
    return targetStr.includes(token);
  });
}
