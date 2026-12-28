// The 11 ability keywords and their highlight colors. Order matters as a tie-breaker only in
// the sense that colorForSentence() picks whichever keyword's match starts earliest in the
// sentence - not list order - so e.g. "Secure:Priority." (no space, glued together in the raw
// data) colors as Secure since "Secure" starts first.
const ABILITY_KEYWORDS = [
  ["On Escape",  "#c61d1c"],
  ["Sacrifice",  "#d72733"],
  ["Priority",   "#fee1a3"],
  ["Target",     "#73ced6"],
  ["Cooldown",   "#c0de97"],
  ["Reactive",   "#f4db36"],
  ["Act Last",   "#b20410"],
  ["Revenge",    "#ed9155"],
  ["Secure",     "#28c73b"],
  ["Threatened", "#ef80a5"],
  ["Attack",     "#ff4d4d"],
];
// "Attack" specifically excludes the "X attack(s)" duration-unit phrasing (e.g. "4 attack(s)"
// meaning "4 of the target's attacks", not the Attack action) so only genuine "Attack 2X"-style
// action mentions get colored - otherwise nearly every sentence in the dex would turn red.
function abilityKeywordRegex(kw)
{
  const escaped = kw.replace(/ /g,"\\s+");
  return kw==="Attack" ? new RegExp("\\b"+escaped+"\\b(?!\\(s\\))","i") : new RegExp("\\b"+escaped+"\\b","i");
}
// Precompiled once instead of rebuilding a RegExp per keyword per sentence on every render -
// colorForSentence runs for every ability description shown, including the full Abilitydex
// browser. Safe to reuse across calls since none of these use the global 'g' flag (no lastIndex
// state to worry about).
const ABILITY_KEYWORD_PATTERNS = ABILITY_KEYWORDS.map(([kw,color])=>[abilityKeywordRegex(kw),color]);
// Splits on sentence-ending periods while never splitting inside a decimal like "50.0%".
function splitAbilitySentences(text)
{
  return (text||"").split(/(?<=\.)(?!\d)\s+/).map(s=>s.trim()).filter(Boolean);
}
function colorForSentence(sentence)
{
  let best=null, bestIdx=Infinity;
  for(const [re,color] of ABILITY_KEYWORD_PATTERNS)
  {
    const m = sentence.match(re);
    if(m && m.index<bestIdx)
    {
      bestIdx=m.index; best=color;
    }
  }
  return best;
}
// Computes, for a specific creature's live (post-boost/training) stats, an inline annotation
// for each "Attack NX" sentence - accounting for damage/crit buffs the creature applies to
// itself earlier in the same move (e.g. "Increase Damage By 50%... Attack 2X" is really a
// 3X hit), and a guaranteed crit - only when a crit-chance buff in this move pushes the
// creature's live crit chance to 100%, or the move explicitly guarantees a crit outright -
// which folds the creature's own Crit Damage stat into the multiplier too. A buff is
// considered "consumed" by the first attack it precedes, since these descriptions are a
// single move's action sequence, not a multi-turn log.
function computeAttackAnnotations(sentences, liveStats)
{
  const annotations = {};
  if(!liveStats)
    return annotations;
  const {finalDMG, finalCrit, finalCritDmg} = liveStats;
  let targetIsSelf = false;
  let dmgBuffPct = 0, critBuffPct = 0;
  for(let i=0;i<sentences.length;i++)
  {
    const s = sentences[i];
    const targetMatch = s.match(/\bTarget:\s*([^.]+)/i);
    if(targetMatch)
      targetIsSelf = /\bSelf\b/i.test(targetMatch[1]);
    if(targetIsSelf)
    {
      const dmgBuff = s.match(/Increase Damage By ([\d.]+)%/i);
      if(dmgBuff)
        dmgBuffPct += parseFloat(dmgBuff[1]);
      const critBuff = s.match(/Increase Crit Chance By ([\d.]+)%/i);
      if(critBuff)
        critBuffPct += parseFloat(critBuff[1]);
    }
    const guaranteedPhrase = /guaranteed\s+critical|guaranteed\s+crit\b/i.test(s);
    const atk = s.match(/\bAttack\s+([\d.]+)X\b(?!\(s\))/i);
    if(atk)
    {
      const N = parseFloat(atk[1]);
      const dmgMult = 1+dmgBuffPct/100;
      const guaranteedCrit = guaranteedPhrase || ((finalCrit+critBuffPct)>=100);
      const critMult = finalCritDmg/100;
      const effectiveMult = N*dmgMult*(guaranteedCrit ? critMult : 1);
      const dmg = Math.round((finalDMG||0)*effectiveMult);
      const multStr = Number.isInteger(effectiveMult) ? effectiveMult+"X" : effectiveMult.toFixed(2)+"X";
      annotations[i] = `(${dmgBuffPct>0 || guaranteedCrit ? `Effective ${multStr}:  ${dmg} dmg)` : `${dmg} dmg)`}`;
      dmgBuffPct = 0; critBuffPct = 0;
    }
  }
  return annotations;
}
export function getHighlightedDescriptionText(text,liveStats)
{
  const sentences = splitAbilitySentences(text);
  const annotations = liveStats ? computeAttackAnnotations(sentences, liveStats) : {};
  return sentences.map((sentence,i)=>sentence+(annotations[i]||"")).join(" ");
}
export function HighlightedDescription({text,P,liveStats})
{
  if(!text)
    return null;
  const sentences = splitAbilitySentences(text);
  if(!sentences.length)
    return null;
  const annotations = liveStats ? computeAttackAnnotations(sentences, liveStats) : {};
  return (
    <>
      {sentences.map((s,i)=>{
        const color = colorForSentence(s);
        return (
          <span key={i} style={color?{color,fontWeight:"bold"}:undefined}>
            {(i>0?" ":"")+s}
            {annotations[i] && <span style={{color:P.accent}}>{annotations[i]}</span>}
          </span>
        );
      })}
    </>
  );
}
