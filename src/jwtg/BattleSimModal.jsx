import React, { useMemo, useState } from "react";
import { findCreatureByName, splitPipeList } from "../shared/utils.js";

// JWTG Class Advantage Triangles
// Jurassic: Carnivore > Herbivore > Pterosaur > Amphibian > Carnivore
// Aquatic:  Surface > Reef > Cave > Surface
// Cenozoic: Snow > Savannah > Cavern > Snow
const ADVANTAGE_MAP = {
  CARNIVORE: "HERBIVORE",
  HERBIVORE: "PTEROSAUR",
  PTEROSAUR: "AMPHIBIAN",
  AMPHIBIAN: "CARNIVORE",
  SURFACE: "REEF",
  REEF: "CAVE",
  CAVE: "SURFACE",
  SNOW: "SAVANNAH",
  SAVANNAH: "CAVERN",
  CAVERN: "SNOW",
};

// JWTG attack point damage multipliers (1..8 AP)
const AP_MULT = [0, 1, 2.2, 3.6, 5.2, 7.0, 9.0, 11.2, 13.6];

function cleanCell(v)
{
  return (v || "").replace(/^"?|"?$/g, "").trim();
}

function parseNum(v)
{
  return parseFloat(String(v || "").replace(/,/g, "")) || 0;
}

function parseEvoOptions(row, colMap, evoColIdx)
{
  const maxHp = parseNum(colMap.H !== -1 ? row[colMap.H] : 0);
  const maxAtk = parseNum(colMap.A !== -1 ? row[colMap.A] : 0);
  const maxFer = parseNum(colMap.FEROCITY !== -1 ? row[colMap.FEROCITY] : 0);
  const stages = [];

  if (evoColIdx !== -1 && row[evoColIdx]) {
    const parts = splitPipeList(cleanCell(row[evoColIdx]));
    for (const seg of parts) {
      const m = seg.match(/^(?:(EVO\d+)\s*(LV\d+)?|(\u2605)\s*(\d+))\s*:\s*(.*)$/i);
      if (!m) continue;
      const fields = {};
      (m[5] || "").split(",").forEach(kv => {
        const eq = kv.indexOf("=");
        if (eq === -1) return;
        fields[kv.slice(0, eq).trim().toUpperCase()] = kv.slice(eq + 1).trim();
      });
      const hp = parseNum(fields.HEALTH);
      const atk = parseNum(fields.DAMAGE);
      if (hp > 0 || atk > 0) {
        const label = m[1] ? (m[2] || m[1]) : (`\u2605 ${m[4]}`);
        stages.push({
          label,
          hp: hp || maxHp,
          atk: atk || maxAtk,
          ferocity: Math.round((hp || maxHp) + 3.2 * (atk || maxAtk)),
        });
      }
    }
  }

  if (!stages.length) {
    stages.push({
      label: "MAX",
      hp: maxHp,
      atk: maxAtk,
      ferocity: maxFer || Math.round(maxHp + 3.2 * maxAtk),
    });
  }
  return stages;
}

function getClassMultiplier(attackerClassStr, defenderClassStr)
{
  const aClasses = (attackerClassStr || "").toUpperCase().split("/").map(s => s.trim()).filter(Boolean);
  const dClasses = (defenderClassStr || "").toUpperCase().split("/").map(s => s.trim()).filter(Boolean);

  for (const ac of aClasses) {
    for (const dc of dClasses) {
      if (ADVANTAGE_MAP[ac] === dc) return 1.5;
      if (ADVANTAGE_MAP[dc] === ac) return 0.5;
    }
  }
  return 1.0;
}

function chooseTurnAction(ap, ownHp, enemyHp, enemyEffectiveAtk, strategy, rng)
{
  // Returns { attack, block, reserve } summing to <= ap (max 4 reserve, max 4 block)
  if (ap <= 0) return { attack: 0, block: 0, reserve: 0 };

  // Guaranteed lethal check
  for (let a = 1; a <= Math.min(8, ap); a++) {
    if (enemyEffectiveAtk * AP_MULT[a] >= enemyHp) {
      const rem = ap - a;
      const block = Math.min(4, Math.floor(rem / 2));
      const reserve = Math.min(4, rem - block);
      return { attack: a, block, reserve };
    }
  }

  if (strategy === "Aggressive") {
    const attack = Math.min(8, Math.max(1, Math.ceil(ap * 0.75)));
    const rem = ap - attack;
    const block = Math.min(4, rem);
    return { attack, block, reserve: 0 };
  }

  if (strategy === "Defensive") {
    const block = Math.min(4, Math.ceil(ap * 0.5));
    const rem = ap - block;
    const reserve = Math.min(4, Math.floor(rem * 0.6));
    const attack = ap - block - reserve;
    return { attack, block, reserve };
  }

  // Balanced: mix of reserve early, block when low, attack when stocked
  const roll = rng();
  if (ap <= 2 && roll < 0.65) {
    return { attack: 0, block: ap === 2 && roll < 0.3 ? 1 : 0, reserve: ap - (ap === 2 && roll < 0.3 ? 1 : 0) };
  }
  const attack = Math.max(1, Math.floor(ap * (0.45 + roll * 0.35)));
  const rem = ap - attack;
  const block = Math.min(4, Math.round(rem * 0.5));
  const reserve = Math.min(4, rem - block);
  return { attack, block, reserve };
}

function createRng(seed)
{
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function simulateBattle(fA, fB, options)
{
  const { mode, strategyA, strategyB, critPct, dodgePct, seed } = options;
  const rng = createRng(seed);

  const multA = getClassMultiplier(fA.cls, fB.cls);
  const multB = getClassMultiplier(fB.cls, fA.cls);
  const effAtkA = fA.atk * multA;
  const effAtkB = fB.atk * multB;

  let hpA = fA.hp;
  let hpB = fB.hp;
  const maxHpA = fA.hp;
  const maxHpB = fB.hp;

  // Flock creatures have 3 health segments; a single attack cannot pierce past the current segment's floor
  const applyFlockCap = (curHp, maxHp, isFlock, dmg) => {
    if (!isFlock || dmg <= 0) return { nextHp: Math.max(0, curHp - dmg), capped: false };
    const segSize = maxHp / 3;
    const currentSeg = Math.ceil(curHp / segSize);
    const segFloor = Math.max(0, (currentSeg - 1) * segSize);
    const rawNext = curHp - dmg;
    if (rawNext < segFloor && curHp > segFloor) {
      return { nextHp: Math.round(segFloor), capped: true };
    }
    return { nextHp: Math.max(0, Math.round(rawNext)), capped: false };
  };

  let resA = 0;
  let resB = 0;
  let blockA;
  let blockB = 0;
  const log = [];
  const MAX_TURNS = 30;

  for (let turn = 1; turn <= MAX_TURNS && hpA > 0 && hpB > 0; turn++) {
    const gainA = Math.min(4, turn);
    const apA = Math.min(8, gainA + resA);
    const actA = chooseTurnAction(apA, hpA, hpB, effAtkA, strategyA, rng);
    resA = actA.reserve;
    blockA = actA.block;

    // A attacks B
    if (actA.attack > 0) {
      const netPts = Math.max(0, actA.attack - blockB);
      if (netPts === 0) {
        log.push({
          turn,
          actor: "A",
          text: `${fA.name} attacked (${actA.attack} AP) -> FULLY BLOCKED (${blockB} BLK)!`,
          hpA,
          hpB,
        });
      } else if (rng() * 100 < dodgePct) {
        log.push({
          turn,
          actor: "A",
          text: `${fA.name} attacked (${netPts} net AP) -> ${fB.name} DODGED!`,
          hpA,
          hpB,
        });
      } else {
        const isCrit = rng() * 100 < critPct;
        const dmg = Math.round(effAtkA * AP_MULT[netPts] * (isCrit ? 1.5 : 1));
        const res = applyFlockCap(hpB, maxHpB, fB.flock, dmg);
        hpB = res.nextHp;
        log.push({
          turn,
          actor: "A",
          text: `${fA.name} used ${actA.attack} ATK${blockB ? ` (${blockB} blocked -> ${netPts} net)` : ""}${isCrit ? " [CRIT!]" : ""} for ${dmg} dmg${res.capped ? " (Flock capped!)" : ""}. ${fB.name}: ${hpB}/${maxHpB} HP`,
          hpA,
          hpB,
        });
      }
    } else {
      log.push({
        turn,
        actor: "A",
        text: `${fA.name} held (${actA.block} BLK, ${actA.reserve} RES).`,
        hpA,
        hpB,
      });
    }

    if (hpB <= 0) break;

    const gainB = Math.min(4, turn === 1 && mode === "PvP" ? 2 : turn);
    const apB = Math.min(8, gainB + resB);
    const actB = chooseTurnAction(apB, hpB, hpA, effAtkB, strategyB, rng);
    resB = actB.reserve;
    blockB = actB.block;

    if (actB.attack > 0) {
      const netPts = Math.max(0, actB.attack - blockA);
      if (netPts === 0) {
        log.push({
          turn,
          actor: "B",
          text: `${fB.name} attacked (${actB.attack} AP) -> FULLY BLOCKED (${blockA} BLK)!`,
          hpA,
          hpB,
        });
      } else if (rng() * 100 < dodgePct) {
        log.push({
          turn,
          actor: "B",
          text: `${fB.name} attacked (${netPts} net AP) -> ${fA.name} DODGED!`,
          hpA,
          hpB,
        });
      } else {
        const isCrit = rng() * 100 < critPct;
        const dmg = Math.round(effAtkB * AP_MULT[netPts] * (isCrit ? 1.5 : 1));
        const res = applyFlockCap(hpA, maxHpA, fA.flock, dmg);
        hpA = res.nextHp;
        log.push({
          turn,
          actor: "B",
          text: `${fB.name} used ${actB.attack} ATK${blockA ? ` (${blockA} blocked -> ${netPts} net)` : ""}${isCrit ? " [CRIT!]" : ""} for ${dmg} dmg${res.capped ? " (Flock capped!)" : ""}. ${fA.name}: ${hpA}/${maxHpA} HP`,
          hpA,
          hpB,
        });
      }
    } else {
      log.push({
        turn,
        actor: "B",
        text: `${fB.name} held (${actB.block} BLK, ${actB.reserve} RES).`,
        hpA,
        hpB,
      });
    }
  }

  const winner = hpA > 0 && hpB <= 0 ? "A" : hpB > 0 && hpA <= 0 ? "B" : hpA >= hpB ? "A" : "B";
  return { winner, hpA, hpB, log };
}

function FighterCard({ title, fighter, setFighter, allCreatures, P, evoColIdx, colMap })
{
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (!q) return [];
    return allCreatures.filter(c => c.name.toUpperCase().includes(q)).slice(0, 7);
  }, [query, allCreatures]);

  const selectCreature = c => {
    const stages = parseEvoOptions(c.row, colMap, evoColIdx);
    const top = stages[stages.length - 1];
    setFighter({
      name: c.name,
      cls: c.cls,
      region: c.region,
      rarity: c.rarity,
      flock: c.flock,
      stages,
      stageIdx: stages.length - 1,
      hp: top.hp,
      atk: top.atk,
    });
    setQuery("");
  };

  const selectStage = idx => {
    const st = fighter.stages[idx];
    if (!st) return;
    setFighter(f => ({ ...f, stageIdx: idx, hp: st.hp, atk: st.atk }));
  };

  return (
    <div style={{ background: P.surface, border: `1px solid ${P.border}`, borderRadius: "6px", padding: "12px", position: "relative" }}>
      <div style={{ fontSize: "10px", color: P.accent, letterSpacing: "1px", fontWeight: "bold", marginBottom: "8px" }}>
        {title}
      </div>
      <input
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder={`Change creature (${fighter.name})...`}
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: P.card,
          border: `1px solid ${P.border}`,
          color: P.text,
          padding: "7px 9px",
          borderRadius: "4px",
          fontSize: "12px",
          fontFamily: "inherit",
          outline: "none",
          marginBottom: "8px",
        }}
      />
      {matches.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: "12px",
            right: "12px",
            top: "64px",
            background: P.card,
            border: `1px solid ${P.accent}`,
            borderRadius: "4px",
            zIndex: 25,
            maxHeight: "170px",
            overflowY: "auto",
          }}
        >
          {matches.map(m => (
            <div
              key={m.name}
              onClick={() => selectCreature(m)}
              style={{
                padding: "7px 10px",
                fontSize: "11px",
                color: P.text,
                borderBottom: `1px solid ${P.border}`,
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>{m.name}</span>
              <span style={{ color: P.dim, fontSize: "10px" }}>{m.cls} &middot; {m.rarity}</span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
        <div style={{ fontSize: "13px", fontWeight: "bold", color: P.text }}>{fighter.name}</div>
        {fighter.flock && (
          <span style={{ fontSize: "9px", padding: "2px 6px", borderRadius: "3px", background: P.accent, color: P.bg, fontWeight: "bold" }}>
            FLOCK (3x)
          </span>
        )}
      </div>
      <div style={{ fontSize: "10px", color: P.dim, marginBottom: "8px" }}>
        {fighter.region || "--"} &middot; {fighter.cls || "--"} &middot; {fighter.rarity || "--"}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "6px" }}>
        <div>
          <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>LEVEL / EVO</label>
          <select
            value={fighter.stageIdx}
            onChange={e => selectStage(Number(e.target.value))}
            style={{
              width: "100%",
              background: P.card,
              border: `1px solid ${P.border}`,
              color: P.text,
              padding: "6px",
              borderRadius: "4px",
              fontSize: "11px",
              fontFamily: "inherit",
            }}
          >
            {fighter.stages.map((st, idx) => (
              <option key={st.label + idx} value={idx}>
                {st.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>HP</label>
          <input
            type="number"
            value={fighter.hp}
            onChange={e => setFighter(f => ({ ...f, hp: Math.max(1, Number(e.target.value) || 1) }))}
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: P.card,
              border: `1px solid ${P.border}`,
              color: P.text,
              padding: "6px",
              borderRadius: "4px",
              fontSize: "11px",
              fontFamily: "inherit",
            }}
          />
        </div>
        <div>
          <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>ATK</label>
          <input
            type="number"
            value={fighter.atk}
            onChange={e => setFighter(f => ({ ...f, atk: Math.max(1, Number(e.target.value) || 1) }))}
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: P.card,
              border: `1px solid ${P.border}`,
              color: P.text,
              padding: "6px",
              borderRadius: "4px",
              fontSize: "11px",
              fontFamily: "inherit",
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function BattleSimModal({ P, C, rows, colMap, classCols, evoColIdx, initialCreatureName, onClose })
{
  const allCreatures = useMemo(() => {
    if (!rows || rows.length < 2) return [];
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[0]?.trim()) continue;
      out.push({
        name: cleanCell(colMap.NAME !== -1 ? row[colMap.NAME] : row[0]),
        cls: cleanCell(classCols.CLASS !== -1 ? row[classCols.CLASS] : ""),
        region: cleanCell(classCols.REGION !== -1 ? row[classCols.REGION] : ""),
        rarity: cleanCell(classCols.RARITY !== -1 ? row[classCols.RARITY] : ""),
        flock: cleanCell(colMap.FLOCK !== -1 ? row[colMap.FLOCK] : "").toUpperCase() === "TRUE",
        row,
      });
    }
    return out;
  }, [rows, colMap, classCols]);

  const makeFighter = (c, preferEvoLabel) => {
    const stages = parseEvoOptions(c.row, colMap, evoColIdx);
    let idx = stages.length - 1;
    if (preferEvoLabel) {
      const foundIdx = stages.findIndex(s => s.label.toUpperCase().includes(preferEvoLabel));
      if (foundIdx !== -1) idx = foundIdx;
    }
    const st = stages[idx];
    return {
      name: c.name,
      cls: c.cls,
      region: c.region,
      rarity: c.rarity,
      flock: c.flock,
      stages,
      stageIdx: idx,
      hp: st.hp,
      atk: st.atk,
    };
  };

  const [fighterA, setFighterA] = useState(() => {
    const found =
      (initialCreatureName && findCreatureByName(allCreatures, initialCreatureName, c => c.name)) ||
      findCreatureByName(allCreatures, "INDORAPTOR", c => c.name) ||
      allCreatures[0];
    return makeFighter(found);
  });

  const [fighterB, setFighterB] = useState(() => {
    const found =
      findCreatureByName(allCreatures, "TYRANNOSAURUS REX", c => c.name) ||
      allCreatures[Math.min(1, allCreatures.length - 1)];
    return makeFighter(found, "LV30");
  });

  const [mode, setMode] = useState("PvP");
  const [strategyA, setStrategyA] = useState("Balanced");
  const [strategyB, setStrategyB] = useState("Balanced");
  const [critPct, setCritPct] = useState(5);
  const [dodgePct, setDodgePct] = useState(5);
  const [seed, setSeed] = useState(1337);

  const multA = getClassMultiplier(fighterA.cls, fighterB.cls);
  const multB = getClassMultiplier(fighterB.cls, fighterA.cls);
  const effAtkA = Math.round(fighterA.atk * multA);
  const effAtkB = Math.round(fighterB.atk * multB);

  const sim = useMemo(
    () => simulateBattle(fighterA, fighterB, { mode, strategyA, strategyB, critPct, dodgePct, seed }),
    [fighterA, fighterB, mode, strategyA, strategyB, critPct, dodgePct, seed]
  );

  // 100-run Monte Carlo win rate
  const winRateA = useMemo(() => {
    let wins = 0;
    for (let i = 0; i < 100; i++) {
      const res = simulateBattle(fighterA, fighterB, {
        mode,
        strategyA,
        strategyB,
        critPct,
        dodgePct,
        seed: seed + i * 7919,
      });
      if (res.winner === "A") wins++;
    }
    return wins;
  }, [fighterA, fighterB, mode, strategyA, strategyB, critPct, dodgePct, seed]);

  const swapFighters = () => {
    const a = fighterA;
    setFighterA(fighterB);
    setFighterB(a);
  };

  const multBadge = m =>
    m > 1
      ? { text: "1.5x ADVANTAGE", color: P.accent }
      : m < 1
      ? { text: "0.5x DISADVANTAGE", color: "#FF6B6B" }
      : { text: "1.0x NEUTRAL", color: P.dim };

  const bA = multBadge(multA);
  const bB = multBadge(multB);

  const hitsToKoA = effAtkA > 0 ? Math.ceil(fighterB.hp / effAtkA) : "∞";
  const hitsToKoB = effAtkB > 0 ? Math.ceil(fighterA.hp / effAtkB) : "∞";

  return (
    <div style={{ ...C.modal, alignItems: "center", padding: "12px" }} onClick={onClose}>
      <div
        style={{
          background: P.card,
          border: `1px solid ${P.border}`,
          borderRadius: "10px",
          width: "100%",
          maxWidth: "880px",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: "14px 16px",
            borderBottom: `1px solid ${P.border}`,
            background: P.surface,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ ...C.mtitle, marginBottom: "2px" }}>JWTG BATTLE SIMULATOR</div>
            <div style={{ fontSize: "10px", color: P.dim }}>
              1v1 AP Turn Simulator &middot; Class Triangle &middot; Flock &amp; Crit/Dodge RNG
            </div>
          </div>
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            {["PvP", "PvE"].map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                style={{
                  background: mode === m ? P.accent : P.card,
                  color: mode === m ? P.bg : P.text,
                  border: `1px solid ${mode === m ? P.accent : P.border}`,
                  borderRadius: "4px",
                  padding: "5px 10px",
                  fontSize: "10px",
                  fontWeight: "bold",
                  fontFamily: "inherit",
                  cursor: "pointer",
                }}
              >
                {m}
              </button>
            ))}
            <button onClick={swapFighters} style={{ ...C.backBtn, padding: "5px 9px" }} title="Swap Fighters">
              &#8646; SWAP
            </button>
            <button onClick={onClose} style={C.backBtn}>
              CLOSE
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "12px" }}>
          {/* Fighter Pickers */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" }}>
            <div>
              <FighterCard
                title="FIGHTER A (YOU)"
                fighter={fighterA}
                setFighter={setFighterA}
                allCreatures={allCreatures}
                P={P}
                C={C}
                evoColIdx={evoColIdx}
                colMap={colMap}
              />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginTop: "5px", padding: "0 4px" }}>
                <span style={{ color: bA.color, fontWeight: "bold" }}>{bA.text}</span>
                <span style={{ color: P.dim }}>Eff. ATK: {effAtkA} &middot; 1x Hits to KO: {hitsToKoA}</span>
              </div>
            </div>

            <div>
              <FighterCard
                title={mode === "PvE" ? "FIGHTER B (PvE AI)" : "FIGHTER B (OPPONENT)"}
                fighter={fighterB}
                setFighter={setFighterB}
                allCreatures={allCreatures}
                P={P}
                C={C}
                evoColIdx={evoColIdx}
                colMap={colMap}
              />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginTop: "5px", padding: "0 4px" }}>
                <span style={{ color: bB.color, fontWeight: "bold" }}>{bB.text}</span>
                <span style={{ color: P.dim }}>Eff. ATK: {effAtkB} &middot; 1x Hits to KO: {hitsToKoB}</span>
              </div>
            </div>
          </div>

          {/* Controls: AI Strategy + Crit/Dodge */}
          <div
            style={{
              background: P.surface,
              border: `1px solid ${P.border}`,
              borderRadius: "6px",
              padding: "10px 12px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "10px",
              alignItems: "center",
            }}
          >
            <div>
              <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>FIGHTER A STYLE</label>
              <select
                value={strategyA}
                onChange={e => setStrategyA(e.target.value)}
                style={{ width: "100%", background: P.card, border: `1px solid ${P.border}`, color: P.text, padding: "5px", borderRadius: "4px", fontSize: "11px", fontFamily: "inherit" }}
              >
                <option value="Balanced">Balanced</option>
                <option value="Aggressive">Aggressive</option>
                <option value="Defensive">Defensive</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>FIGHTER B STYLE</label>
              <select
                value={strategyB}
                onChange={e => setStrategyB(e.target.value)}
                style={{ width: "100%", background: P.card, border: `1px solid ${P.border}`, color: P.text, padding: "5px", borderRadius: "4px", fontSize: "11px", fontFamily: "inherit" }}
              >
                <option value="Balanced">Balanced</option>
                <option value="Aggressive">Aggressive</option>
                <option value="Defensive">Defensive</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>CRIT % ({critPct}%)</label>
              <input type="range" min={0} max={50} value={critPct} onChange={e => setCritPct(Number(e.target.value))} style={{ width: "100%" }} />
            </div>
            <div>
              <label style={{ fontSize: "9px", color: P.header, display: "block", marginBottom: "3px" }}>DODGE % ({dodgePct}%)</label>
              <input type="range" min={0} max={50} value={dodgePct} onChange={e => setDodgePct(Number(e.target.value))} style={{ width: "100%" }} />
            </div>
          </div>

          {/* Outcome Summary Banner */}
          <div
            style={{
              background: P.surface,
              border: `1px solid ${sim.winner === "A" ? P.accent : "#FF6B6B"}`,
              borderRadius: "6px",
              padding: "12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <div>
              <div style={{ fontSize: "12px", fontWeight: "bold", color: sim.winner === "A" ? P.accent : "#FF6B6B" }}>
                WINNER: {sim.winner === "A" ? fighterA.name : fighterB.name}
              </div>
              <div style={{ fontSize: "10px", color: P.dim, marginTop: "3px" }}>
                100-Sim Win Rate: <b style={{ color: P.text }}>{fighterA.name} {winRateA}%</b> vs{" "}
                <b style={{ color: P.text }}>{fighterB.name} {100 - winRateA}%</b>
              </div>
            </div>
            <button
              onClick={() => setSeed(Math.floor(Math.random() * 999999) + 1)}
              style={{
                background: P.accent,
                color: P.bg,
                border: "none",
                borderRadius: "4px",
                padding: "8px 14px",
                fontSize: "11px",
                fontWeight: "bold",
                letterSpacing: "1px",
                fontFamily: "inherit",
                cursor: "pointer",
              }}
            >
              RE-ROLL BATTLE
            </button>
          </div>

          {/* Turn-by-Turn Battle Log */}
          <div
            style={{
              background: P.bg,
              border: `1px solid ${P.border}`,
              borderRadius: "6px",
              padding: "10px 12px",
              maxHeight: "220px",
              overflowY: "auto",
            }}
          >
            <div style={{ fontSize: "10px", color: P.header, letterSpacing: "1px", marginBottom: "8px" }}>
              BATTLE LOG (SEED #{seed})
            </div>
            {sim.log.map((entry, idx) => (
              <div
                key={idx}
                style={{
                  fontSize: "11px",
                  padding: "4px 0",
                  borderBottom: `1px solid ${P.surface}`,
                  color: entry.actor === "A" ? P.text : P.header,
                }}
              >
                <span style={{ color: P.dim, marginRight: "6px" }}>[T{entry.turn}]</span>
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
