// --- JWA Engine ---
export const JWA_DNA = {
  common:    [100,150,200,250,300,350,400,500,750,1000,1250,1500,2000,2500,3000,3500,4000,5000,7500,10000,12500,15000,20000,25000,30000,35000,40000,50000,75000,100000,100000,100000,100000,100000],
  rare:      [100,150,200,250,300,350,400,500,750,1000,1250,1500,2000,2500,3000,3500,4000,5000,7500,10000,12500,15000,20000,25000,30000,30000,30000,30000,30000],
  epic:      [100,150,200,250,300,350,400,500,750,1000,1250,1500,2000,2500,3000,3500,4000,5000,7500,10000,10000,10000,10000,10000],
  legendary: [100,150,200,250,300,350,400,500,750,1000,1250,1500,2000,2500,3000,3000,3000,3000,3000],
  unique:    [100,150,200,250,300,350,400,500,750,1000,1000,1000,1000,1000],
  apex:      [100,150,200,250,400,400,400,400,400],
  omega:     [100,100,100,500,500,500,500,500,1000,1000,1000,1000,1000,1500,1500,1500,1500,1500,2000,2000,2000,2000,2000,2700,2700,2700,2700,2700,2800,3500,4000,4500,5000,5500],
};
export const JWA_START = {common:1,rare:6,epic:11,legendary:16,unique:21,apex:26,omega:1};
const JWA_UNLOCK_DNA = {common:50,rare:100,epic:150,legendary:200,unique:250,apex:300,omega:100};
export const JWA_RARITIES = ["common","rare","epic","legendary","unique","apex","omega"];
export function jwaMaxLevel(r)
{
  return JWA_START[r]+JWA_DNA[r].length;
}

// DNA cost from level `start` to `target`. start=0 means "locked" and includes the unlock cost.
// How much of an INGREDIENT's own DNA a single fuse consumes, keyed by how many levels that
// fuse jumps. Bigger single jumps cost disproportionately more per level (50/5=10 DNA-per-level
// for a +5 fuse vs 2000/20=100 DNA-per-level for a +20 fuse), so the cheapest way to cover any
// level range is always via the smallest available step - which is what fuseDnaFloorToMax uses.
const FUSE_DNA_BY_JUMP = {5:50, 10:200, 15:500, 20:2000};
export function fuseDnaFloorToMax(floor, max)
{
  let total=0;
  for(let lv=5; lv<=max; lv+=5)
    if(lv>floor)
      total += FUSE_DNA_BY_JUMP[5];
  return total;
}

export function jwaCalc(rarity,start,target)
{
  const arr=JWA_DNA[rarity],base=JWA_START[rarity];
  let acc=0;
  let effectiveStart=start;
  if(start===0)
  {
    acc+=JWA_UNLOCK_DNA[rarity]; effectiveStart=base;
  }
  const s=effectiveStart-base,e=target-base;
  if(s<0||e-s<0||e>arr.length)
    return null;
  for(let i=s;i<e;i++)
    acc+=arr[i];
  return acc;
}

// Coin cost per level, shared scale (index 0 = cost of level 1->2). Capped past level 30.
export const SHARED_COINS = [5,10,25,50,100,200,400,600,800,1000,2000,4000,6000,8000,10000,15000,20000,30000,40000,50000,60000,70000,80000,90000,100000,120000,150000,200000,250000,250000,250000,250000,250000,250000];
export const OMEGA_COINS   = [1000,1500,2000,2500,3000,3500,4000,5000,7000,8000,10000,12000,15000,20000,25000,30000,35000,45000,50000,65000,80000,95000,120000,150000,180000,210000,250000,300000,350000,400000,400000,400000,400000,400000,400000];
// Coin cost from level `start` to `target` for a rarity. start=0 is locked, coin unlock cost is 0 (unlock is DNA-only per spec).
// Coin cost table is a single shared/absolute scale indexed by level (index 0 = cost of level 1->2),
// NOT offset per-rarity like the DNA tables. A level 19->20 costs the same coins regardless of rarity.
export function jwaCoinCost(rarity,start,target)
{
  const coinArr = rarity==="omega" ? OMEGA_COINS : SHARED_COINS;
  const base = JWA_START[rarity];
  let effectiveStart = start===0 ? base : start;
  const s = effectiveStart - 1, e = target - 1; // absolute level index, index0 = level1->2
  if(s < 0 || e <= s)
    return {total:0};
  let acc = 0;
  for(let i = s; i < e; i++)
    acc += coinArr[i] ?? coinArr[coinArr.length-1];
  return {total:acc};
}

// Dual-resource reverse calc: walks level by level, checking BOTH dna and coin balances, capped at targetLevel.
export function jwaReverseDual(rarity,start,dnaAvail,coinAvail,targetLevel)
{
  const dnaArr=JWA_DNA[rarity], coinArr = rarity==="omega" ? OMEGA_COINS : SHARED_COINS;
  const base=JWA_START[rarity];
  let dnaSpent=0, coinSpent=0, lvl=start, i;
  if(start===0)
  {
    const unlockCost=JWA_UNLOCK_DNA[rarity];
    if(dnaAvail<unlockCost)
      return {level:0,dnaSpent:0,coinSpent:0,dnaLeft:dnaAvail,coinLeft:coinAvail,stoppedBy:"dna",hitCap:false};
    dnaSpent=unlockCost; lvl=base; i=0;
  }
  else
  {
    i=start-base;
    if(i<0||i>=dnaArr.length)
      return null;
  }

  const capIndex = targetLevel!=null ? targetLevel-base : Infinity;
  while(i<dnaArr.length && i<capIndex)
  {
    const dCost=dnaArr[i];
    const coinIdx=lvl-1; // coin table is absolute-level indexed, NOT rarity-relative like DNA
    const cCost=coinArr[coinIdx] ?? coinArr[coinArr.length-1];
    const dnaOK = (dnaAvail - dnaSpent) >= dCost;
    const coinOK = (coinAvail===Infinity) || (coinAvail - coinSpent) >= cCost;
    if(!dnaOK && !coinOK)

      return {level:lvl,dnaSpent,coinSpent,dnaLeft:dnaAvail-dnaSpent,coinLeft:coinAvail===Infinity?Infinity:coinAvail-coinSpent,stoppedBy:"both",hitCap:false};

    if(!dnaOK)

      return {level:lvl,dnaSpent,coinSpent,dnaLeft:dnaAvail-dnaSpent,coinLeft:coinAvail===Infinity?Infinity:coinAvail-coinSpent,stoppedBy:"dna",hitCap:false,nextDna:dCost,nextCoin:cCost};

    if(!coinOK)

      return {level:lvl,dnaSpent,coinSpent,dnaLeft:dnaAvail-dnaSpent,coinLeft:coinAvail===Infinity?Infinity:coinAvail-coinSpent,stoppedBy:"coin",hitCap:false,nextDna:dCost,nextCoin:cCost};

    dnaSpent+=dCost; coinSpent+=cCost; lvl++; i++;
  }
  const hitCap = targetLevel!=null && lvl>=targetLevel;
  return {level:lvl,dnaSpent,coinSpent,dnaLeft:dnaAvail-dnaSpent,coinLeft:coinAvail===Infinity?Infinity:coinAvail-coinSpent,stoppedBy:null,hitCap};
}

// --- Enhancement Tracks (Unique / Apex) ---
// Each ET level cost: bronze, silver, gold catalysts, coin, dna
const JWA_ENHANCEMENTS = {
  unique: [
    {bronze:360,  silver:0,   gold:0,   coin:350000, dna:200},
    {bronze:1620, silver:270, gold:0,   coin:150000, dna:250},
    {bronze:1080, silver:1890,gold:0,   coin:200000, dna:300},
    {bronze:0,    silver:3240,gold:0,   coin:250000, dna:400},
    {bronze:0,    silver:0,   gold:2000,coin:350000, dna:500},
  ],
  apex: [
    {bronze:360,  silver:0,   gold:0,   coin:400000, dna:100},
    {bronze:1300, silver:430, gold:0,   coin:200000, dna:150},
    {bronze:1080, silver:1620,gold:0,   coin:250000, dna:200},
    {bronze:0,    silver:1940,gold:650, coin:300000, dna:250},
    {bronze:0,    silver:1020,gold:1540,coin:400000, dna:300},
  ],
};
// Omega enhancement track — DNA only, sequential
const JWA_OMEGA_ENH = [300,400,600,900,1300];
export function sumEnhancements(rarity, fromET, toET)
{
  // fromET/toET are 0 (none) through 5. Sums ET[fromET+1..toET].
  const track = JWA_ENHANCEMENTS[rarity];
  if(!track)
    return null;
  const acc = {bronze:0,silver:0,gold:0,coin:0,dna:0};
  for(let i=fromET; i<toET; i++)
  {
    const e=track[i];
    if(!e)
      continue;
    acc.bronze+=e.bronze; acc.silver+=e.silver; acc.gold+=e.gold; acc.coin+=e.coin; acc.dna+=e.dna;
  }
  return acc;
}
export function sumOmegaEnh(fromE, toE)
{
  let dna=0;
  for(let i=fromE; i<toE; i++)
    dna+=JWA_OMEGA_ENH[i];
  return dna;
}

// Maps the Roster's capitalized Rarity string to the lowercase keys JWA_START/JWA_DNA use.
export const RARITY_KEY = {Common:"common",Rare:"rare",Epic:"epic",Legendary:"legendary",Unique:"unique",Apex:"apex",Omega:"omega"};
