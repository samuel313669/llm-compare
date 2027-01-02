(function (root) {
  "use strict";

  function downloadBlob(blob, filename) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadText(text, filename, mime) {
    downloadBlob(new Blob([text], { type: mime || "text/plain;charset=utf-8" }), filename);
  }

  function cellColor(on) {
    return on ? "#2a241c" : "#f4efe6";
  }

  function drawDraftSheet(ctx, draft, drawdown, stats, fabricCanvas, ox, oy, scale) {
    const cell = 10 * scale;
    const ends = draft.ends;
    const picks = draft.picks;
    const shafts = draft.shafts;
    const treadles = draft.treadles;
    const left = ox;
    const warpY = oy;
    const threadY = warpY + cell + 4 * scale;
    const drawY = threadY + shafts * cell + 10 * scale;
    const tieX = left + ends * cell + 10 * scale;
    const weftX = tieX;
    const treadX = weftX + cell + 4 * scale;

    ctx.fillStyle = "#6b5e53";
    ctx.font = `${12 * scale}px sans-serif`;
    ctx.fillText("经纱色序", left, warpY - 4 * scale);
    for (let c = 0; c < ends; c++) {
      ctx.fillStyle = draft.warpColors[c];
      ctx.fillRect(left + c * cell, warpY, cell - 1, cell - 1);
    }

    ctx.fillStyle = "#6b5e53";
    ctx.fillText("穿综", left, threadY - 3 * scale);
    for (let s = 0; s < shafts; s++) {
      const row = shafts - 1 - s;
      for (let c = 0; c < ends; c++) {
        ctx.fillStyle = draft.threading[s][c] ? "#2a241c" : "#efe6d6";
        ctx.fillRect(left + c * cell, threadY + row * cell, cell - 1, cell - 1);
      }
    }

    ctx.fillStyle = "#6b5e53";
    ctx.fillText("捆综", tieX, threadY - 3 * scale);
    for (let s = 0; s < shafts; s++) {
      const row = shafts - 1 - s;
      for (let t = 0; t < treadles; t++) {
        ctx.fillStyle = draft.tieup[t][s] ? "#2a241c" : "#efe6d6";
        ctx.fillRect(tieX + t * cell, threadY + row * cell, cell - 1, cell - 1);
      }
    }

    ctx.fillStyle = "#6b5e53";
    ctx.fillText("组织图", left, drawY - 3 * scale);
    for (let r = 0; r < picks; r++) {
      for (let c = 0; c < ends; c++) {
        ctx.fillStyle = cellColor(drawdown[r][c]);
        ctx.fillRect(left + c * cell, drawY + r * cell, cell - 1, cell - 1);
      }
    }

    ctx.fillStyle = "#6b5e53";
    ctx.fillText("纬", weftX, drawY - 3 * scale);
    for (let r = 0; r < picks; r++) {
      ctx.fillStyle = draft.weftColors[r];
      ctx.fillRect(weftX, drawY + r * cell, cell - 1, cell - 1);
    }

    ctx.fillStyle = "#6b5e53";
    ctx.fillText("踏脚", treadX, drawY - 3 * scale);
    for (let r = 0; r < picks; r++) {
      for (let t = 0; t < treadles; t++) {
        ctx.fillStyle = draft.treadling[r] === t ? "#2a241c" : "#efe6d6";
        ctx.fillRect(treadX + t * cell, drawY + r * cell, cell - 1, cell - 1);
      }
    }

    const infoX = treadX + treadles * cell + 24 * scale;
    ctx.fillStyle = "#2c221b";
    ctx.font = `bold ${16 * scale}px sans-serif`;
    ctx.fillText(draft.name || "织造工艺单", infoX, oy + 18 * scale);
    ctx.font = `${12 * scale}px sans-serif`;
    ctx.fillStyle = "#43352b";
    const lines = [
      `经纱 ${draft.ends}  纬纱 ${draft.picks}`,
      `综框 ${draft.shafts}  踏脚 ${draft.treadles}`,
      `经浮率 ${(stats.warpUpRatio * 100).toFixed(1)}%`,
      `纬浮率 ${(stats.weftUpRatio * 100).toFixed(1)}%`,
      `最大浮长 ${stats.maxFloat}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, infoX, oy + 42 * scale + i * 18 * scale));

    if (fabricCanvas) {
      const thumb = 160 * scale;
      ctx.drawImage(fabricCanvas, infoX, oy + 150 * scale, thumb, thumb);
      ctx.strokeStyle = "#b6a68e";
      ctx.strokeRect(infoX, oy + 150 * scale, thumb, thumb);
    }

    stats.colors.slice(0, 8).forEach((c, i) => {
      const y = oy + 330 * scale + i * 16 * scale;
      ctx.fillStyle = c.hex;
      ctx.fillRect(infoX, y, 12 * scale, 12 * scale);
      ctx.fillStyle = "#43352b";
      ctx.fillText(`${c.hex}  ${c.count}  ${(c.ratio * 100).toFixed(1)}%`, infoX + 18 * scale, y + 11 * scale);
    });

    return {
      width: infoX + 220 * scale,
      height: Math.max(drawY + picks * cell + 24 * scale, oy + 500 * scale),
    };
  }

  function exportCraftPng(draft, drawdown, stats, fabricCanvas) {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 1000;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f4efe6";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#2c221b";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("LoomWeaver Craft · 织造工艺单", 32, 36);
    drawDraftSheet(ctx, draft, drawdown, stats, fabricCanvas, 32, 70, 1.15);
    downloadDataUrl(canvas.toDataURL("image/png"), "loomweaver-craft-sheet.png");
    return canvas;
  }

  function svgRect(x, y, w, h, fill) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" />`;
  }

  function exportCraftSvg(draft, drawdown, stats) {
    const cell = 10;
    const ends = draft.ends;
    const picks = draft.picks;
    const shafts = draft.shafts;
    const treadles = draft.treadles;
    const left = 32;
    const warpY = 70;
    const threadY = warpY + cell + 8;
    const drawY = threadY + shafts * cell + 16;
    const tieX = left + ends * cell + 16;
    const weftX = tieX;
    const treadX = weftX + cell + 8;
    const width = treadX + treadles * cell + 280;
    const height = Math.max(drawY + picks * cell + 40, 560);
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      `<rect width="100%" height="100%" fill="#f4efe6"/>`,
      `<text x="32" y="36" font-size="20" font-family="sans-serif" fill="#2c221b">LoomWeaver Craft · ${draft.name || "织造工艺单"}</text>`,
    ];
    for (let c = 0; c < ends; c++) parts.push(svgRect(left + c * cell, warpY, cell - 1, cell - 1, draft.warpColors[c]));
    for (let s = 0; s < shafts; s++) {
      const row = shafts - 1 - s;
      for (let c = 0; c < ends; c++) {
        parts.push(svgRect(left + c * cell, threadY + row * cell, cell - 1, cell - 1, draft.threading[s][c] ? "#2a241c" : "#efe6d6"));
      }
      for (let t = 0; t < treadles; t++) {
        parts.push(svgRect(tieX + t * cell, threadY + row * cell, cell - 1, cell - 1, draft.tieup[t][s] ? "#2a241c" : "#efe6d6"));
      }
    }
    for (let r = 0; r < picks; r++) {
      parts.push(svgRect(weftX, drawY + r * cell, cell - 1, cell - 1, draft.weftColors[r]));
      for (let c = 0; c < ends; c++) {
        parts.push(svgRect(left + c * cell, drawY + r * cell, cell - 1, cell - 1, drawdown[r][c] ? "#2a241c" : "#f4efe6"));
      }
      for (let t = 0; t < treadles; t++) {
        parts.push(svgRect(treadX + t * cell, drawY + r * cell, cell - 1, cell - 1, draft.treadling[r] === t ? "#2a241c" : "#efe6d6"));
      }
    }
    parts.push(
      `<text x="${treadX + treadles * cell + 24}" y="90" font-size="13" font-family="sans-serif" fill="#43352b">经 ${draft.ends} / 纬 ${draft.picks} / 综 ${draft.shafts} / 踏 ${draft.treadles}</text>`
    );
    parts.push(
      `<text x="${treadX + treadles * cell + 24}" y="112" font-size="13" font-family="sans-serif" fill="#43352b">经浮率 ${(stats.warpUpRatio * 100).toFixed(1)}%  最大浮长 ${stats.maxFloat}</text>`
    );
    parts.push("</svg>");
    const svg = parts.join("");
    downloadText(svg, "loomweaver-craft-sheet.svg", "image/svg+xml;charset=utf-8");
    return svg;
  }

  function exportJson(draft) {
    const text = JSON.stringify(root.LoomCore.serializeDraft(draft), null, 2);
    downloadText(text, "loomweaver-draft.json", "application/json;charset=utf-8");
    return text;
  }

  const api = {
    downloadBlob,
    downloadDataUrl,
    downloadText,
    exportCraftPng,
    exportCraftSvg,
    exportJson,
    drawDraftSheet,
  };
  root.LoomExport = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
