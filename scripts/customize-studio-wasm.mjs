import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../server/config.mjs';

export const STOCK_WASM_FILENAME = 'filmcraft_web_bg.wasm';
export const CUSTOM_WASM_FILENAME = 'studio_engine_custom.wasm';

/** Palette remapping: Premiere/ArtCraft Blue + cool gray -> Claude Obsidian + Terracotta */
const COLOR_REMAP = new Map([
  // Blues -> Terracotta / Warm Amber-Copper accents
  ['#2f6bdf', '#d97757'],
  ['#265bc1', '#c45b3b'],
  ['#3f7ce8', '#cf6a49'],
  ['#5794ec', '#e38b6d'],
  ['#5895ec', '#e6967a'],
  ['#4096f3', '#df7e5e'],
  ['#8c96ff', '#d97757'],
  // Cool dark surfaces -> Claude Obsidian charcoal tones
  ['#0e0e0e', '#10100f'],
  ['#101010', '#111110'],
  ['#141414', '#141413'],
  ['#161616', '#151513'],
  ['#181818', '#171614'],
  ['#191919', '#181715'],
  ['#1d1d1d', '#1c1c1a'],
  ['#212121', '#201f1c'],
  ['#23202a', '#22201d'],
  ['#242424', '#23221e'],
  ['#2a2a2a', '#262522'],
  ['#2c2c2c', '#2a2824'],
  ['#303030', '#2e2c28'],
  ['#323232', '#2f2d29'],
  ['#333333', '#302e2a'],
  ['#3a3a3a', '#36342f'],
  ['#3a3a46', '#383530'],
  ['#3f3f3f', '#3a3832'],
  ['#404040', '#3c3a34'],
  ['#444444', '#3e3c36'],
  ['#4a4a4a', '#45423c'],
  ['#4b4b4b', '#46433d'],
  ['#505050', '#4b4841'],
  ['#5a5a5a', '#545149'],
  ['#606060', '#59564e'],
  ['#6a6a6a', '#635f56'],
  ['#6e6e6e', '#68645a'],
  ['#8a8a8a', '#858177'],
  ['#8d8d8d', '#88847a'],
  ['#b0b0b0', '#aba79c'],
  ['#d0d0d0', '#d2cfc6'],
  ['#d1d1d1', '#d4d1c8'],
  ['#e0e0e0', '#e4e1d8'],
  ['#e8e8e8', '#ebe8df'],
  ['#f0f0f0', '#f0efea'],
  // Light theme surfaces -> Warm Ivory canvas
  ['#d2d2d2', '#dad6cc'],
  ['#d6d6d6', '#dedad0'],
  ['#dedede', '#e8e4da'],
  ['#e2e2e2', '#edeae0'],
  ['#e4e4e4', '#f0ede3'],
  ['#f5f5f5', '#f9f8f4'],
  ['#becbe0', '#ead4c9'],
  ['#aac8f0', '#f0c4b2'],
  ['#ded7e9', '#eee5dd'],
]);

function hexToRgba32(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r | (g << 8) | (b << 16) | (0xff << 24)) >>> 0;
}

const COLOR_MAP_U32 = new Map(
  [...COLOR_REMAP.entries()].map(([src, dst]) => [hexToRgba32(src), hexToRgba32(dst)]),
);

function readVarU(buf, state) {
  let res = 0;
  let shift = 0;
  while (true) {
    const b = buf[state.pos++];
    res |= (b & 0x7f) << shift;
    if (!(b & 0x80)) return res >>> 0;
    shift += 7;
  }
}

function readVarS(buf, state) {
  let res = 0;
  let shift = 0;
  let b;
  do {
    b = buf[state.pos++];
    res |= (b & 0x7f) << shift;
    shift += 7;
  } while (b & 0x80);
  if (shift < 32 && (b & 0x40)) res |= ~0 << shift;
  return res | 0;
}

function readVarS64(buf, state) {
  let res = 0n;
  let shift = 0n;
  let b;
  do {
    b = buf[state.pos++];
    res |= BigInt(b & 0x7f) << shift;
    shift += 7n;
  } while (b & 0x80);
  if (shift < 64n && (b & 0x40)) res |= -1n << shift;
  return BigInt.asIntN(64, res);
}

function encodeVarU(n) {
  const out = [];
  let v = n >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return Buffer.from(out);
}

function encodeVarS32Min(n) {
  const out = [];
  let v = n | 0;
  while (true) {
    const b = v & 0x7f;
    v >>= 7;
    if ((v === 0 && !(b & 0x40)) || (v === -1 && (b & 0x40))) {
      out.push(b);
      break;
    }
    out.push(b | 0x80);
  }
  return Buffer.from(out);
}

function encodeVarS64Min(nBig) {
  const out = [];
  let v = BigInt.asIntN(64, nBig);
  while (true) {
    const b = Number(v & 0x7fn);
    v >>= 7n;
    if ((v === 0n && !(b & 0x40)) || (v === -1n && (b & 0x40))) {
      out.push(b);
      break;
    }
    out.push(b | 0x80);
  }
  return Buffer.from(out);
}

function parseSections(buf) {
  const state = { pos: 8 };
  const sections = [];
  while (state.pos < buf.length) {
    const headerStart = state.pos;
    const id = buf[state.pos++];
    const len = readVarU(buf, state);
    const start = state.pos;
    let customName = null;
    if (id === 0) {
      const saved = state.pos;
      const nl = readVarU(buf, state);
      customName = buf.toString('utf8', state.pos, state.pos + nl);
      state.pos = saved;
    }
    sections.push({ id, customName, headerStart, start, len, end: start + len });
    state.pos = start + len;
  }
  return sections;
}

function parseFuncNames(buf, nameSec) {
  const names = new Map();
  if (!nameSec) return names;
  const state = { pos: nameSec.start };
  const nl = readVarU(buf, state);
  state.pos += nl;
  while (state.pos < nameSec.end) {
    const subId = buf[state.pos++];
    const subLen = readVarU(buf, state);
    const subEnd = state.pos + subLen;
    if (subId === 1) {
      const count = readVarU(buf, state);
      for (let i = 0; i < count; i++) {
        const idx = readVarU(buf, state);
        const sl = readVarU(buf, state);
        names.set(idx, buf.toString('utf8', state.pos, state.pos + sl));
        state.pos += sl;
      }
    }
    state.pos = subEnd;
  }
  return names;
}

function scanInstructions(bodyBuf) {
  const state = { pos: 0 };
  const ld = readVarU(bodyBuf, state);
  for (let i = 0; i < ld; i++) {
    readVarU(bodyBuf, state);
    state.pos++;
  }
  const ops = [];
  let depth = 0;
  while (state.pos < bodyBuf.length) {
    const start = state.pos;
    const op = bodyBuf[state.pos++];
    const info = { pc: start, op, immStart: state.pos, arg: null, depthBefore: depth };
    if (op === 0x02 || op === 0x03 || op === 0x04) {
      const bt = bodyBuf[state.pos];
      if (bt === 0x40 || (bt >= 0x6f && bt <= 0x7f)) state.pos++;
      else readVarS(bodyBuf, state);
      depth++;
    } else if (op === 0x05) {
      // stays at same depth
    } else if (op === 0x0b) {
      depth--;
    } else if (
      op === 0x0c ||
      op === 0x0d ||
      op === 0x10 ||
      op === 0x12 ||
      (op >= 0x20 && op <= 0x26) ||
      op === 0xd0 ||
      op === 0xd2
    ) {
      info.arg = readVarU(bodyBuf, state);
    } else if (op === 0x0e) {
      const c = readVarU(bodyBuf, state);
      for (let q = 0; q <= c; q++) readVarU(bodyBuf, state);
    } else if (op === 0x11) {
      readVarU(bodyBuf, state);
      readVarU(bodyBuf, state);
    } else if (op === 0x41) {
      info.arg = readVarS(bodyBuf, state);
    } else if (op === 0x42) {
      info.arg = readVarS64(bodyBuf, state);
    } else if (op === 0x43) {
      state.pos += 4;
    } else if (op === 0x44) {
      state.pos += 8;
    } else if ((op >= 0x28 && op <= 0x3e) || op === 0x3f || op === 0x40) {
      if (op === 0x3f || op === 0x40) state.pos++;
      else {
        readVarU(bodyBuf, state);
        info.arg = readVarU(bodyBuf, state);
      }
    } else if (op === 0xfc) {
      const sub = readVarU(bodyBuf, state);
      info.arg = sub;
      if ([8, 10, 12, 14].includes(sub)) {
        readVarU(bodyBuf, state);
        readVarU(bodyBuf, state);
      } else if ([9, 11, 13].includes(sub)) readVarU(bodyBuf, state);
    } else if (op === 0xfd) {
      const sub = readVarU(bodyBuf, state);
      info.arg = sub;
      if (sub <= 11 || (sub >= 84 && sub <= 91)) {
        readVarU(bodyBuf, state);
        readVarU(bodyBuf, state);
        if (sub >= 84) state.pos++;
      } else if (sub === 12 || sub === 13) state.pos += 16;
    }
    info.end = state.pos;
    info.depthAfter = depth;
    ops.push(info);
  }
  return ops;
}

function replaceSpans(buf, spans) {
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const chunks = [];
  let cursor = 0;
  for (const sp of sorted) {
    if (sp.start < cursor) throw new Error(`Overlapping WASM patch span at ${sp.start}`);
    if (sp.start > cursor) chunks.push(buf.subarray(cursor, sp.start));
    chunks.push(sp.data);
    cursor = sp.end;
  }
  if (cursor < buf.length) chunks.push(buf.subarray(cursor));
  return Buffer.concat(chunks);
}

function findUniqueFn(names, predicate, label) {
  for (const [idx, nm] of names.entries()) {
    if (predicate(nm)) return idx;
  }
  throw new Error(`Required WASM function not found: ${label}`);
}

/**
 * White-label Data segment strings in-place (preserving exact UTF-8 byte lengths).
 */
function sanitizeDataSegment(seg0) {
  const exactPairs = [
    ['https://getartcraft.com/apps/filmcraft', 'https://shotframe.local/apps/studio'],
    ['https://github.com/storytold/filmcraft/issues', ''],
    ['https://github.com/storytold/filmcraft', ''],
    ['https://discord.gg/artcraft', ''],
    ['https://getartcraft.com', 'https://shotframe.local'],
    ['Join the ArtCraft Discord', 'Open Studio Workspace'],
    ['FilmCraft on getartcraft.com', 'ShotFrame Studio Workspace'],
    ['ArtCraft Website', 'Studio Workspace'],
    ['ArtCraft Discord', 'Studio Community'],
    ['FilmCraft on GitHub', 'ShotFrame Studio'],
    ['Join us on Discord', ''],
    ['artcraft-wordmark', 'shotframe-studio'],
    ['storytold/craft-i18n', 'shotframe/i18n'],
    ['Untitled.fcproj', 'Untitled.sfproj'],
    ['.fcproj', '.sfproj'],
    ['About FilmCraft', 'About ShotFrame'],
    ['FilmCraft Help…', 'Studio Help…'],
    ['FilmCraft Help...', 'Studio Help...'],
    ['FilmCraft Updates', 'ShotFrame Updates'],
    ['Report an Issue…', ''],
  ];
  for (const [from, to] of exactPairs) {
    const src = Buffer.from(from, 'utf8');
    const rawDst = Buffer.from(to, 'utf8');
    if (rawDst.length > src.length) {
      throw new Error(`Replacement exceeds byte length for "${from}": ${rawDst.length} > ${src.length}`);
    }
    const dst = Buffer.alloc(src.length, 0x20);
    rawDst.copy(dst, 0);
    let idx = 0;
    while ((idx = seg0.indexOf(src, idx)) !== -1) {
      dst.copy(seg0, idx);
      idx += dst.length;
    }
  }

  // Replace remaining capitalized display instances ("FilmCraft" -> "ShotFrame", "ArtCraft" -> "Studio  ")
  for (const [from, to] of [
    ['FilmCraft', 'ShotFrame'],
    ['ArtCraft', 'Studio  '],
  ]) {
    const src = Buffer.from(from, 'utf8');
    const dst = Buffer.from(to, 'utf8');
    let idx = 0;
    while ((idx = seg0.indexOf(src, idx)) !== -1) {
      dst.copy(seg0, idx);
      idx += dst.length;
    }
  }
}

export function buildCustomStudioWasm(srcPath, destPath) {
  const stockBuf = fs.readFileSync(srcPath);
  const mod = new WebAssembly.Module(stockBuf);
  const impFuncs = WebAssembly.Module.imports(mod).filter((i) => i.kind === 'function').length;

  const sections = parseSections(stockBuf);
  const codeSec = sections.find((s) => s.id === 10);
  const dataSec = sections.find((s) => s.id === 11);
  const nameSec = sections.find((s) => s.customName === 'name');
  const names = parseFuncNames(stockBuf, nameSec);

  const fnImportShow = findUniqueFn(
    names,
    (n) => /filmcraft_ui_egui\[[^\]]+\]::panels::import_mode::show$/.test(n),
    'import_mode::show',
  );
  const fnWordmark = findUniqueFn(
    names,
    (n) => /filmcraft_ui_egui\[[^\]]+\]::brand::paint_wordmark$/.test(n),
    'brand::paint_wordmark',
  );
  const fnHeaderShow = findUniqueFn(
    names,
    (n) => /filmcraft_ui_egui\[[^\]]+\]::header::show$/.test(n),
    'header::show',
  );
  const fnMenuBar = findUniqueFn(
    names,
    (n) =>
      /<egui\[[^\]]+\]::containers::menu::MenuBar>::ui<\(\), filmcraft_ui_egui\[[^\]]+\]::menus::menu_bar::\{closure#1\}>::\{closure#0\}::\{closure#0\}/.test(
        n,
      ),
    'MenuBar::ui',
  );
  const fnSetTheme = findUniqueFn(
    names,
    (n) => /<filmcraft_ui_egui\[[^\]]+\]::FilmcraftApp>::set_theme$/.test(n),
    'FilmcraftApp::set_theme',
  );
  const fnAppNew = findUniqueFn(
    names,
    (n) => /<filmcraft_ui_egui\[[^\]]+\]::FilmcraftApp>::new$/.test(n),
    'FilmcraftApp::new',
  );
  const fnThemeCard = findUniqueFn(
    names,
    (n) => /filmcraft_ui_egui\[[^\]]+\]::panels::settings::theme_card$/.test(n),
    'settings::theme_card',
  );
  const fnPen16 = findUniqueFn(
    names,
    (n) => /<filmcraft_ui_egui\[[^\]]+\]::icons::Pen16>::crisp$/.test(n),
    'icons::Pen16::crisp',
  );
  const fnLinksOpen = findUniqueFn(
    names,
    (n) => /filmcraft_ui_egui\[[^\]]+\]::links::open$/.test(n),
    'links::open',
  );

  // Read Code bodies
  const state = { pos: codeSec.start };
  const codeCount = readVarU(stockBuf, state);
  const bodies = [];
  for (let i = 0; i < codeCount; i++) {
    const bl = readVarU(stockBuf, state);
    const bodyBuf = Buffer.from(stockBuf.subarray(state.pos, state.pos + bl));
    bodies.push({ fnIdx: impFuncs + i, bodyBuf });
    state.pos += bl;
  }

  // 1. Patch import_mode::show -> strip ARTCRAFT Community/Discord/Website/GitHub block & recolor icons
  {
    const entry = bodies[fnImportShow - impFuncs];
    const ops = scanInstructions(entry.bodyBuf);
    const spans = [];

    // Recolor #8c96ff -> #d97757
    const blueIconCol = (0x8c | (0x96 << 8) | (0xff << 16) | (0xff << 24)) | 0;
    const terraIconCol = (0xd9 | (0x77 << 8) | (0x57 << 16) | (0xff << 24)) | 0;
    for (const op of ops) {
      if (op.op === 0x41 && op.arg === blueIconCol) {
        spans.push({
          start: op.pc,
          end: op.end,
          data: Buffer.concat([Buffer.from([0x41]), encodeVarS32Min(terraIconCol)]),
        });
      }
    }

    // Find paint_wordmark call & clean depth=0 boundaries
    const callIdx = ops.findIndex((o) => o.op === 0x10 && o.arg === fnWordmark);
    if (callIdx === -1) throw new Error('paint_wordmark call not found in import_mode::show');
    let blockStart = -1;
    for (let i = callIdx; i >= 0; i--) {
      if (ops[i].op === 0x0b && ops[i].depthAfter === 0) {
        blockStart = ops[i].end;
        break;
      }
    }
    let blockEnd = -1;
    for (let i = callIdx; i < ops.length; i++) {
      if (ops[i].op === 0x0b && ops[i].depthAfter === 0) {
        // Must pass past the 4-link loop and links::open
        const hasOpenAfter = ops.slice(i, ops.length).some((o) => o.op === 0x10 && o.arg === fnLinksOpen);
        if (!hasOpenAfter) {
          blockEnd = ops[i].end;
          break;
        }
      }
    }
    if (blockStart === -1 || blockEnd === -1 || blockEnd <= blockStart) {
      throw new Error(`Invalid import_mode community block bounds: ${blockStart}..${blockEnd}`);
    }
    spans.push({ start: blockStart, end: blockEnd, data: Buffer.alloc(0) });
    entry.bodyBuf = replaceSpans(entry.bodyBuf, spans);
  }

  // 2. Patch header::show -> remove Discord pill button (both render & click) in top header bar
  {
    const entry = bodies[fnHeaderShow - impFuncs];
    const ops = scanInstructions(entry.bodyBuf);
    const spans = [];

    // Locate links::open ("https://discord.gg/artcraft")
    const openOpIdx = ops.findIndex((o) => o.op === 0x10 && o.arg === fnLinksOpen);
    if (openOpIdx === -1) throw new Error('Discord links::open call not found in header::show');

    // Find Pen16::crisp right inside the Discord pill button block (before links::open),
    // then step back to the clean depth=4->3 block boundary right before the pill ("Discord" string alloc)
    let searchFrom = -1;
    for (let i = openOpIdx; i >= 0; i--) {
      if (ops[i].op === 0x10 && ops[i].arg === fnPen16) {
        searchFrom = i;
        break;
      }
    }
    if (searchFrom === -1) throw new Error('Discord icon Pen16::crisp call not found in header::show');

    let jumpPc = -1;
    for (let i = searchFrom; i >= 0; i--) {
      if (ops[i].op === 0x0b && ops[i].depthAfter === 3) {
        jumpPc = ops[i + 1].pc;
        break;
      }
    }
    // Find end of outer block around links::open (`end -> d=0` right after links::open)
    let endDropStart = -1;
    let endDropEnd = -1;
    for (let i = openOpIdx; i < ops.length; i++) {
      if (ops[i].op === 0x0b && ops[i].depthAfter === 0) {
        // Skip the immediate ContextImpl::drop_slow block after Discord (`end -> d=0`)
        endDropStart = ops[i].end;
        for (let j = i + 1; j < ops.length; j++) {
          if (ops[j].op === 0x0b && ops[j].depthAfter === 0) {
            endDropEnd = ops[j].end;
            break;
          }
        }
        break;
      }
    }
    if (jumpPc === -1 || endDropStart === -1 || endDropEnd === -1) {
      throw new Error('Could not locate clean Discord pill span in header::show');
    }
    // Replace [jumpPc .. close57Op.pc) with `br 2; end; end` so blocks d=2, d=1, d=0 close cleanly
    const close57Op = ops.find((o, idx) => idx > openOpIdx && o.op === 0x0b && o.depthAfter === 0);
    spans.push({ start: jumpPc, end: close57Op.pc, data: Buffer.from([0x0c, 0x02, 0x0b, 0x0b]) });
    // Remove the ContextImpl drop block [endDropStart .. endDropEnd) cleanly
    spans.push({ start: endDropStart, end: endDropEnd, data: Buffer.alloc(0) });
    entry.bodyBuf = replaceSpans(entry.bodyBuf, spans);
  }

  // 3. Patch MenuBar -> stop loop after 8th item ("Window"), skipping "Help" while keeping Vec cap/stack offsets untouched
  {
    const entry = bodies[fnMenuBar - impFuncs];
    const ops = scanInstructions(entry.bodyBuf);
    const loopEndOp = ops.find(
      (o, idx) =>
        o.op === 0x41 &&
        o.arg === 9 &&
        o.pc > 8000 &&
        ops[idx + 1]?.op === 0x47 && // i32.ne
        ops[idx + 2]?.op === 0x0d, // br_if
    );
    if (!loopEndOp) {
      throw new Error('MenuBar loop limit instruction not found');
    }
    entry.bodyBuf = replaceSpans(entry.bodyBuf, [
      {
        start: loopEndOp.pc,
        end: loopEndOp.end,
        data: Buffer.concat([Buffer.from([0x41]), encodeVarS32Min(8)]),
      },
    ]);
  }

  // 4. Patch FilmcraftApp::new, settings::theme_card, and FilmcraftApp::set_theme -> Claude Warm Obsidian & Ivory + Terracotta palette
  for (const fnIdx of [fnAppNew, fnThemeCard, fnSetTheme]) {
    const entry = bodies[fnIdx - impFuncs];
    const ops = scanInstructions(entry.bodyBuf);
    const spans = [];
    for (const op of ops) {
      if (op.op === 0x41) {
        const u32 = op.arg >>> 0;
        if ((u32 >>> 24) === 0xff && COLOR_MAP_U32.has(u32)) {
          spans.push({
            start: op.pc,
            end: op.end,
            data: Buffer.concat([Buffer.from([0x41]), encodeVarS32Min(COLOR_MAP_U32.get(u32) | 0)]),
          });
        }
        continue;
      }
      if (op.op !== 0x42) continue;
      const u = BigInt.asUintN(64, op.arg);
      const lo = Number(u & 0xffffffffn) >>> 0;
      const hi = Number((u >> 32n) & 0xffffffffn) >>> 0;
      // Only touch genuine opaque Color32 (alpha == 0xff) entries inside Tokens initialization
      const newLo = ((lo >>> 24) === 0xff && COLOR_MAP_U32.has(lo)) ? COLOR_MAP_U32.get(lo) : lo;
      const newHi = ((hi >>> 24) === 0xff && COLOR_MAP_U32.has(hi)) ? COLOR_MAP_U32.get(hi) : hi;
      if (newLo !== lo || newHi !== hi) {
        const nextU64 = (BigInt(newHi) << 32n) | BigInt(newLo);
        spans.push({
          start: op.pc,
          end: op.end,
          data: Buffer.concat([Buffer.from([0x42]), encodeVarS64Min(nextU64)]),
        });
      }
    }
    if (fnIdx === fnSetTheme && spans.length < 20) {
      throw new Error(`Too few theme color pairs remapped (${spans.length})`);
    }
    if (spans.length > 0) {
      entry.bodyBuf = replaceSpans(entry.bodyBuf, spans);
    }
  }

  // Re-serialize Section 10 cleanly
  const newCodeChunks = [encodeVarU(bodies.length)];
  for (const b of bodies) {
    newCodeChunks.push(encodeVarU(b.bodyBuf.length), b.bodyBuf);
  }
  const newCodePayload = Buffer.concat(newCodeChunks);
  const newCodeSection = Buffer.concat([
    Buffer.from([10]),
    encodeVarU(newCodePayload.length),
    newCodePayload,
  ]);

  // Sanitize Data Segment 0 in-place on a copy
  const newDataSection = Buffer.from(stockBuf.subarray(dataSec.headerStart, dataSec.end));
  const dsState = { pos: 1 };
  readVarU(newDataSection, dsState); // section len
  const segCount = readVarU(newDataSection, dsState);
  if (segCount < 1) throw new Error('No data segments found');
  const m = readVarU(newDataSection, dsState);
  if (m === 0) {
    if (newDataSection[dsState.pos++] === 0x41) readVarS(newDataSection, dsState);
    while (newDataSection[dsState.pos++] !== 0x0b) {}
  }
  const seg0Len = readVarU(newDataSection, dsState);
  sanitizeDataSegment(newDataSection.subarray(dsState.pos, dsState.pos + seg0Len));

  // Assemble lean production WASM (strip dead custom debug/name sections 0 to save ~7.7 MB)
  const strippedBuf = Buffer.concat([
    stockBuf.subarray(0, codeSec.headerStart),
    newCodeSection,
    newDataSection,
  ]);

  // Validate compiled WASM module strictly before writing!
  new WebAssembly.Module(strippedBuf);

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, strippedBuf);

  // Pre-compress WASM (and companion JS if present) so localhost & LAN serve compressed streams with 0 CPU wait
  const brBuf = zlib.brotliCompressSync(strippedBuf, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
  });
  const gzBuf = zlib.gzipSync(strippedBuf, { level: 6 });
  fs.writeFileSync(`${destPath}.br`, brBuf);
  fs.writeFileSync(`${destPath}.gz`, gzBuf);

  const jsPath = path.join(path.dirname(destPath), 'filmcraft_web.js');
  if (fs.existsSync(jsPath)) {
    const jsRaw = fs.readFileSync(jsPath);
    fs.writeFileSync(`${jsPath}.br`, zlib.brotliCompressSync(jsRaw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }));
    fs.writeFileSync(`${jsPath}.gz`, zlib.gzipSync(jsRaw, { level: 6 }));
  }

  return {
    bytes: strippedBuf.length,
    brotliBytes: brBuf.length,
    gzipBytes: gzBuf.length,
    fnImportShow,
    fnHeaderShow,
    fnMenuBar,
    fnSetTheme,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const dir = path.join(ROOT, '.cache', 'studio-engine');
  const src = path.join(dir, STOCK_WASM_FILENAME);
  const dst = path.join(dir, CUSTOM_WASM_FILENAME);
  const res = buildCustomStudioWasm(src, dst);
  console.log(
    `Built validated lean Studio WASM -> ${dst} (${(res.bytes / 1e6).toFixed(2)} MB raw, ${(res.brotliBytes / 1e6).toFixed(2)} MB br, ${(res.gzipBytes / 1e6).toFixed(2)} MB gz)`,
  );
}
