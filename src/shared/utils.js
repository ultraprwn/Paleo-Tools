import { evaluateBoolean } from "./parsers.js";

// --- CSV / Data Helpers ---
export function parseCSV(text)
{
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  const isTab = lines[0].includes("\t");
  if(isTab)
    return lines.map(l => l.split("\t").map(c => c.trim()));
  // RFC 4180 compliant comma parser — handles quoted fields with embedded commas
  return lines.map(line => {
    const fields = [];
    let cur = "", inQ = false;
    for(let i = 0; i < line.length; i++)
    {
      const ch = line[i];
      if(inQ)

        if(ch === '"' && line[i+1] === '"')
        {
          cur += '"'; i++;
        }
        else if(ch === '"')
          inQ = false;
        else
          cur += ch;

      else

        if(ch === '"')
          inQ = true;
        else if(ch === ",")
        {
          fields.push(cur.trim()); cur = "";
        }
        else
          cur += ch;
    }
    fields.push(cur.trim());
    return fields;
  });
}

// --- Generic Boolean Text-Search Engine (JWA Roster & Abilitydex) ---
// A lighter-weight sibling to the JWTG preprocessTokens/evaluateLogic pair: supports
// &&, ||, !, parens, and "not"/"non" word-negation, but operates purely on substring
// matches against a target string — no numeric comparisons or CSV column lookups needed.
export function tokenizeSearchQuery(query, compoundGroups)
{
  if(!query?.trim())
    return [];
  const prep = query.toUpperCase()
    .replace(/\(/g," ( ").replace(/\)/g," ) ")
    .replace(/&&/g," && ").replace(/\|\|/g," || ").replace(/!/g," ! ");
  let raw = prep.split(/\s+/).filter(Boolean);
  // NOT always negates the next single token. NON does too, UNLESS paired with a token
  // that appears together in one of the compoundGroups (e.g. "NON" + "HYBRID" should stay
  // literal if the caller's keyword set treats "NON HYBRID" as a real category).
  const preservePairs = new Set((compoundGroups?.nonPairs)||[]);
  const negated = [];
  for(let i=0;i<raw.length;i++)
  {
    const t = raw[i];
    if(t==="NOT")
    {
      negated.push("!"); continue;
    }
    if(t==="NON" && !preservePairs.has(raw[i+1]))
    {
      negated.push("!"); continue;
    }
    negated.push(t);
  }
  raw = negated;

  const out = [], isAnd = t => t && ![")", "&&","||"].includes(t);
  let i=0;
  while(i<raw.length)
  {
    const cur = raw[i];
    if(["(",")", "&&","||","!"].includes(cur))
    {
      out.push(cur); i++; continue;
    }
    out.push(cur); i++;
    if(i<raw.length && isAnd(raw[i]))
      out.push("&&");
  }
  return out;
}

export function evaluateSearchQuery(tokens, targetStr)
{
  return evaluateBoolean(tokens, t=>targetStr.includes(t));
}

// --- Expanded-view helpers for long-form JWTG fields (Facts / Evolutions / Ingredients / Hybrids) ---
// These columns hold prose or multi-part lists rather than a single short value, so they get a
// dedicated full-width layout in the expanded row instead of being squeezed into expGrid's cells.
export function splitPipeList(v)
{
  return (v||"").split("|").map(s=>s.trim()).filter(Boolean);
}
export function splitSemiList(v)
{
  return (v||"").split(";").map(s=>s.trim()).filter(Boolean);
}

// Strips a trailing "SDNA"/"DNA" resource-type suffix so ingredient labels like
// "Velociraptor SDNA" resolve to the creature "Velociraptor" they actually reference -
// JWTG's Ingredients field sometimes names the DNA type rather than the creature outright.
export function stripDnaSuffix(name)
{
  return (name||"").trim().replace(/\s+S?DNA$/i,"").trim();
}

// Generic case-insensitive lookup by name, with a DNA-suffix-stripped fallback pass.
export function findCreatureByName(list,rawName,getName)
{
  const clean = (rawName||"").trim().toUpperCase();
  if(!clean)
    return null;
  const stripped = stripDnaSuffix(clean).toUpperCase();
  return list.find(item=>getName(item).trim().toUpperCase()===clean)
      || (stripped!==clean ? list.find(item=>getName(item).trim().toUpperCase()===stripped) : null)
      || null;
}
function slugForId(name)
{
  return (name||"").replace(/[^a-zA-Z0-9]+/g,"-").toLowerCase();
}
export function jwtgRowId(name)
{
  return "jwtg-row-"+slugForId(name);
}
export function jwaRowId(name)
{
  return "jwa-row-"+slugForId(name);
}
