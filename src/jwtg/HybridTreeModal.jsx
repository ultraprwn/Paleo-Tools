import React, { useMemo, useState } from "react";
import { findCreatureByName, splitSemiList, stripDnaSuffix } from "../shared/utils.js";

// Builds an interactive Hybrid / Ingredient lineage tree for a focused JWTG creature.
// Traces INGREDIENTS upward (left) and HYBRIDS downward (right) recursively, handling
// S-DNA / DNA suffixes and preventing cycles.

function cleanCell(v)
{
  return (v || "").replace(/^"?|"?$/g, "").trim();
}

function parseCreatureRecord(row, colMap, longCols)
{
  const name = cleanCell(colMap.NAME !== -1 ? row[colMap.NAME] : row[0]);
  return {
    name,
    row,
    rarity: cleanCell(colMap.RARITY !== -1 ? row[colMap.RARITY] : ""),
    region: cleanCell(colMap.REGION !== -1 ? row[colMap.REGION] : ""),
    hybridType: cleanCell(colMap.HYBRIDTYPE !== -1 ? row[colMap.HYBRIDTYPE] : ""),
    hp: cleanCell(colMap.H !== -1 ? row[colMap.H] : ""),
    atk: cleanCell(colMap.A !== -1 ? row[colMap.A] : ""),
    ferocity: cleanCell(colMap.FEROCITY !== -1 ? row[colMap.FEROCITY] : ""),
    buyPrice: cleanCell(colMap.D !== -1 ? row[colMap.D] : ""),
    ingredientsRaw: cleanCell(longCols.INGREDIENTS !== -1 ? row[longCols.INGREDIENTS] : ""),
    hybridsRaw: cleanCell(longCols.HYBRIDS !== -1 ? row[longCols.HYBRIDS] : ""),
  };
}

function buildLineageGraph(focusName, recordsByUpper, allRecords, maxDepth = 4)
{
  const rootRec = findCreatureByName(allRecords, focusName, r => r.name);
  if (!rootRec) return null;

  const nodes = new Map();
  const edges = [];
  const edgeKeys = new Set();

  const ensureNode = (rec, labelOverride) => {
    const key = rec ? rec.name.toUpperCase() : labelOverride.toUpperCase();
    if (!nodes.has(key)) {
      nodes.set(key, {
        key,
        name: rec ? rec.name : labelOverride,
        rec: rec || null,
        depth: 0,
      });
    }
    return nodes.get(key);
  };

  ensureNode(rootRec, rootRec.name);

  // Trace ingredients (ancestors -> negative depth)
  const visitedUp = new Set([rootRec.name.toUpperCase()]);
  const traceUp = (rec, depth) => {
    if (!rec || depth <= -maxDepth) return;
    const ingList = splitSemiList(rec.ingredientsRaw);
    for (const rawIng of ingList) {
      const isSdna = /\bS?DNA$/i.test(rawIng.trim());
      const matched = findCreatureByName(allRecords, rawIng, r => r.name);
      const displayName = matched ? matched.name : stripDnaSuffix(rawIng) || rawIng;
      const childNode = ensureNode(matched, displayName);
      if (depth - 1 < childNode.depth || childNode.depth === 0) {
        childNode.depth = Math.min(childNode.depth, depth - 1);
      }
      const ek = `${childNode.key}->${rec.name.toUpperCase()}`;
      if (!edgeKeys.has(ek)) {
        edgeKeys.add(ek);
        edges.push({ from: childNode.key, to: rec.name.toUpperCase(), label: isSdna ? "S-DNA" : "" });
      }
      if (matched && !visitedUp.has(matched.name.toUpperCase())) {
        visitedUp.add(matched.name.toUpperCase());
        traceUp(matched, depth - 1);
      }
    }
  };
  traceUp(rootRec, 0);

  // Trace hybrids (descendants -> positive depth)
  const visitedDown = new Set([rootRec.name.toUpperCase()]);
  const traceDown = (rec, depth) => {
    if (!rec || depth >= maxDepth) return;
    const hybList = splitSemiList(rec.hybridsRaw);
    for (const rawHyb of hybList) {
      const matched = findCreatureByName(allRecords, rawHyb, r => r.name);
      const displayName = matched ? matched.name : rawHyb.trim();
      const parentNode = ensureNode(matched, displayName);
      if (depth + 1 > parentNode.depth) {
        parentNode.depth = depth + 1;
      }
      const ek = `${rec.name.toUpperCase()}->${parentNode.key}`;
      if (!edgeKeys.has(ek)) {
        edgeKeys.add(ek);
        edges.push({ from: rec.name.toUpperCase(), to: parentNode.key, label: "" });
      }
      if (matched && !visitedDown.has(matched.name.toUpperCase())) {
        visitedDown.add(matched.name.toUpperCase());
        traceDown(matched, depth + 1);
      }
    }
  };
  traceDown(rootRec, 0);

  // Force root depth = 0
  nodes.get(rootRec.name.toUpperCase()).depth = 0;

  // Group into columns by depth
  const depths = [...new Set([...nodes.values()].map(n => n.depth))].sort((a, b) => a - b);
  const columns = depths.map(d => ({
    depth: d,
    items: [...nodes.values()].filter(n => n.depth === d),
  }));

  return { root: rootRec, nodes, edges, columns };
}

export function HybridTreeModal({ P, C, rows, colMap, longCols, initialCreatureName, onJumpToCreature, onClose })
{
  const allRecords = useMemo(() => {
    if (!rows || rows.length < 2) return [];
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[0]?.trim()) continue;
      out.push(parseCreatureRecord(row, colMap, longCols));
    }
    return out;
  }, [rows, colMap, longCols]);

  const recordsByUpper = useMemo(() => {
    const m = new Map();
    for (const r of allRecords) m.set(r.name.toUpperCase(), r);
    return m;
  }, [allRecords]);

  const defaultFocus = useMemo(() => {
    if (initialCreatureName) return initialCreatureName;
    const indoraptor = allRecords.find(r => r.name.toUpperCase() === "INDORAPTOR");
    if (indoraptor) return indoraptor.name;
    const firstHybrid = allRecords.find(r => r.ingredientsRaw || r.hybridsRaw);
    return firstHybrid ? firstHybrid.name : (allRecords[0]?.name || "");
  }, [initialCreatureName, allRecords]);

  const [focusName, setFocusName] = useState(defaultFocus);
  const [pickerQuery, setPickerQuery] = useState("");
  const [zoom, setZoom] = useState(1);

  const graph = useMemo(
    () => buildLineageGraph(focusName, recordsByUpper, allRecords),
    [focusName, recordsByUpper, allRecords]
  );

  const quickMatches = useMemo(() => {
    const q = pickerQuery.trim().toUpperCase();
    if (!q) return [];
    return allRecords
      .filter(r => r.name.toUpperCase().includes(q))
      .slice(0, 8);
  }, [pickerQuery, allRecords]);

  // Compute SVG layout coordinates for nodes and edges
  const NODE_W = 168;
  const NODE_H = 74;
  const COL_GAP = 64;
  const ROW_GAP = 20;
  const PAD_X = 24;
  const PAD_Y = 28;

  const layout = useMemo(() => {
    if (!graph) return null;
    const maxRows = Math.max(1, ...graph.columns.map(c => c.items.length));
    const totalW = PAD_X * 2 + graph.columns.length * NODE_W + Math.max(0, graph.columns.length - 1) * COL_GAP;
    const totalH = PAD_Y * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP;

    const pos = new Map();
    graph.columns.forEach((col, ci) => {
      const colH = col.items.length * NODE_H + Math.max(0, col.items.length - 1) * ROW_GAP;
      const startY = (totalH - colH) / 2;
      const x = PAD_X + ci * (NODE_W + COL_GAP);
      col.items.forEach((node, ri) => {
        const y = startY + ri * (NODE_H + ROW_GAP);
        pos.set(node.key, { x, y, node });
      });
    });

    return { totalW, totalH, pos };
  }, [graph]);

  const depthLabel = d => {
    if (d === 0) return "SELECTED";
    if (d < 0) return d === -1 ? "INGREDIENTS" : `ANCESTORS (${Math.abs(d)})`;
    return d === 1 ? "HYBRIDS" : `EVOLVES INTO (+${d})`;
  };

  return (
    <div style={{ ...C.modal, alignItems: "center", padding: "12px" }} onClick={onClose}>
      <div
        style={{
          background: P.card,
          border: `1px solid ${P.border}`,
          borderRadius: "10px",
          width: "100%",
          maxWidth: "880px",
          maxHeight: "90vh",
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
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ ...C.mtitle, marginBottom: "2px" }}>HYBRID / INGREDIENT TREE</div>
            <div style={{ fontSize: "10px", color: P.dim }}>
              Click any node to re-center lineage &middot; Left = Ingredients &middot; Right = Hybrids
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <button
              onClick={() => setZoom(z => Math.max(0.65, +(z - 0.15).toFixed(2)))}
              style={{ ...C.backBtn, padding: "4px 9px" }}
              title="Zoom out"
            >
              -
            </button>
            <span style={{ fontSize: "10px", color: P.dim, minWidth: "38px", textAlign: "center" }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom(z => Math.min(1.4, +(z + 0.15).toFixed(2)))}
              style={{ ...C.backBtn, padding: "4px 9px" }}
              title="Zoom in"
            >
              +
            </button>
            <button onClick={onClose} style={{ ...C.backBtn, marginLeft: "6px" }}>
              CLOSE
            </button>
          </div>
        </div>

        {/* Search / Switch Creature Bar */}
        <div style={{ padding: "10px 16px", borderBottom: `1px solid ${P.border}`, position: "relative" }}>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <input
              value={pickerQuery}
              onChange={e => setPickerQuery(e.target.value)}
              placeholder="Search creature to inspect lineage..."
              style={{
                flex: 1,
                background: P.surface,
                border: `1px solid ${P.border}`,
                color: P.text,
                padding: "8px 10px",
                borderRadius: "4px",
                fontSize: "12px",
                fontFamily: "inherit",
                outline: "none",
              }}
            />
            {graph && onJumpToCreature && (
              <button
                onClick={() => {
                  onJumpToCreature(graph.root.name);
                  onClose();
                }}
                style={{
                  background: P.accent,
                  color: P.bg,
                  border: "none",
                  borderRadius: "4px",
                  padding: "8px 12px",
                  fontSize: "10px",
                  fontWeight: "bold",
                  letterSpacing: "1px",
                  fontFamily: "inherit",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                JUMP TO ROW
              </button>
            )}
          </div>
          {quickMatches.length > 0 && (
            <div
              style={{
                position: "absolute",
                left: "16px",
                right: "16px",
                top: "46px",
                background: P.surface,
                border: `1px solid ${P.accent}`,
                borderRadius: "4px",
                zIndex: 20,
                maxHeight: "200px",
                overflowY: "auto",
              }}
            >
              {quickMatches.map(m => (
                <div
                  key={m.name}
                  onClick={() => {
                    setFocusName(m.name);
                    setPickerQuery("");
                  }}
                  style={{
                    padding: "8px 10px",
                    fontSize: "12px",
                    color: P.text,
                    borderBottom: `1px solid ${P.border}`,
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>{m.name}</span>
                  <span style={{ fontSize: "10px", color: P.dim }}>
                    {m.rarity} &middot; {m.hybridType}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Graph Canvas */}
        <div style={{ flex: 1, overflow: "auto", padding: "12px", background: P.bg }}>
          {!graph || !layout ? (
            <div style={{ padding: "40px", textAlign: "center", color: P.dim, fontSize: "12px" }}>
              Creature not found in database.
            </div>
          ) : graph.nodes.size === 1 ? (
            <div style={{ padding: "32px 16px", textAlign: "center" }}>
              <div
                style={{
                  display: "inline-block",
                  padding: "14px 20px",
                  border: `2px solid ${P.accent}`,
                  borderRadius: "8px",
                  background: P.card,
                  marginBottom: "14px",
                }}
              >
                <div style={{ fontSize: "13px", fontWeight: "bold", color: P.accent }}>{graph.root.name}</div>
                <div style={{ fontSize: "10px", color: P.dim, marginTop: "4px" }}>
                  {graph.root.rarity} &middot; {graph.root.region} &middot; {graph.root.hybridType}
                </div>
                <div style={{ fontSize: "10px", color: P.text, marginTop: "4px" }}>
                  HP {graph.root.hp || "--"} &middot; ATK {graph.root.atk || "--"} &middot; FER {graph.root.ferocity || "--"}
                </div>
              </div>
              <div style={{ fontSize: "11px", color: P.dim }}>
                This creature has no recorded ingredients or hybrids in the dataset.
              </div>
            </div>
          ) : (
            <div
              style={{
                position: "relative",
                width: `${layout.totalW * zoom}px`,
                height: `${(layout.totalH + 26) * zoom}px`,
                margin: "0 auto",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: `${layout.totalW}px`,
                  height: `${layout.totalH + 26}px`,
                  transform: `scale(${zoom})`,
                  transformOrigin: "top left",
                }}
              >
                {/* Column headers */}
                {graph.columns.map((col, ci) => (
                  <div
                    key={col.depth}
                    style={{
                      position: "absolute",
                      top: "4px",
                      left: `${PAD_X + ci * (NODE_W + COL_GAP)}px`,
                      width: `${NODE_W}px`,
                      textAlign: "center",
                      fontSize: "9px",
                      letterSpacing: "1px",
                      color: col.depth === 0 ? P.accent : P.dim,
                      fontWeight: col.depth === 0 ? "bold" : "normal",
                    }}
                  >
                    {depthLabel(col.depth)}
                  </div>
                ))}

                {/* SVG Edges */}
                <svg
                  width={layout.totalW}
                  height={layout.totalH}
                  style={{ position: "absolute", top: "20px", left: 0, pointerEvents: "none" }}
                >
                  {graph.edges.map((e, i) => {
                    const fromPos = layout.pos.get(e.from);
                    const toPos = layout.pos.get(e.to);
                    if (!fromPos || !toPos) return null;
                    const x1 = fromPos.x + NODE_W;
                    const y1 = fromPos.y + NODE_H / 2;
                    const x2 = toPos.x;
                    const y2 = toPos.y + NODE_H / 2;
                    const mx = (x1 + x2) / 2;
                    const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
                    const isRootEdge =
                      e.from === graph.root.name.toUpperCase() || e.to === graph.root.name.toUpperCase();
                    return (
                      <g key={i}>
                        <path
                          d={d}
                          fill="none"
                          stroke={isRootEdge ? P.accent : P.border}
                          strokeWidth={isRootEdge ? 2 : 1.5}
                          strokeOpacity={isRootEdge ? 0.9 : 0.7}
                        />
                        <circle cx={x2} cy={y2} r={3} fill={isRootEdge ? P.accent : P.border} />
                        {e.label && (
                          <text
                            x={mx}
                            y={(y1 + y2) / 2 - 5}
                            textAnchor="middle"
                            fill={P.header}
                            fontSize="9"
                            fontFamily="Courier New, monospace"
                          >
                            {e.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* HTML Nodes */}
                {[...layout.pos.values()].map(({ x, y, node }) => {
                  const isRoot = node.depth === 0;
                  const rec = node.rec;
                  const clickable = !!rec && !isRoot;
                  return (
                    <div
                      key={node.key}
                      onClick={() => clickable && setFocusName(rec.name)}
                      title={clickable ? `Click to focus ${rec.name}` : undefined}
                      style={{
                        position: "absolute",
                        left: `${x}px`,
                        top: `${y + 20}px`,
                        width: `${NODE_W}px`,
                        height: `${NODE_H}px`,
                        boxSizing: "border-box",
                        background: isRoot ? P.card : P.surface,
                        border: `2px solid ${isRoot ? P.accent : P.border}`,
                        borderRadius: "6px",
                        padding: "7px 9px",
                        cursor: clickable ? "pointer" : "default",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        boxShadow: isRoot ? `0 0 12px ${P.accent}33` : "none",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: "bold",
                          color: isRoot ? P.accent : P.text,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {node.name}
                      </div>
                      {rec ? (
                        <>
                          <div
                            style={{
                              fontSize: "9px",
                              color: P.header,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {rec.rarity || "--"} &middot; {rec.hybridType || "--"}
                          </div>
                          <div style={{ fontSize: "9px", color: P.dim, fontVariantNumeric: "tabular-nums" }}>
                            HP {rec.hp || "--"} &middot; ATK {rec.atk || "--"}
                          </div>
                        </>
                      ) : (
                        <div style={{ fontSize: "9px", color: P.dim }}>Not in loaded DB</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
