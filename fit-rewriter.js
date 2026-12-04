/*
 * fit-rewriter.js — add a distance (and a simulated speed) to an indoor-cycling .fit file.
 *
 * Plain script, no dependency, no module: works from file:// and GitHub Pages
 * (exposes window.FitRewriter) and in Node (module.exports).
 *
 * The file is rewritten message by message: everything that is not touched
 * (proprietary messages, developer fields, compressed timestamps...) is copied
 * byte for byte. Only record / lap / session messages are patched, an optional
 * "bike speed" device_info is inserted, then the CRCs are recomputed.
 */
(function (root) {
  'use strict';

  var FIT_EPOCH_MS = 631065600000; // 1989-12-31T00:00:00Z

  var MESG = { SESSION: 18, LAP: 19, RECORD: 20, EVENT: 21, DEVICE_INFO: 23 };

  // Base types: id -> { size, invalid, signed, float }
  var BASE = {
    0x00: { size: 1, invalid: 0xFF },          // enum
    0x01: { size: 1, invalid: 0x7F, signed: true },
    0x02: { size: 1, invalid: 0xFF },          // uint8
    0x83: { size: 2, invalid: 0x7FFF, signed: true },
    0x84: { size: 2, invalid: 0xFFFF },        // uint16
    0x85: { size: 4, invalid: 0x7FFFFFFF, signed: true },
    0x86: { size: 4, invalid: 0xFFFFFFFF },    // uint32
    0x88: { size: 4, float: true },
    0x89: { size: 8, float: true },
    0x0A: { size: 1, invalid: 0x00 },          // uint8z
    0x8B: { size: 2, invalid: 0x0000 },        // uint16z
    0x8C: { size: 4, invalid: 0x00000000 },    // uint32z
    0x0D: { size: 1, invalid: 0xFF }           // byte
  };
  var T = { ENUM: 0x00, UINT8: 0x02, UINT16: 0x84, UINT32: 0x86, UINT32Z: 0x8C };

  // ---------------------------------------------------------------- CRC
  var CRC_TABLE = [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
                   0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400];
  function crc16(bytes, start, end) {
    var crc = 0;
    for (var i = start; i < end; i++) {
      var b = bytes[i];
      var tmp = CRC_TABLE[crc & 0xF];
      crc = (crc >> 4) & 0x0FFF;
      crc = crc ^ tmp ^ CRC_TABLE[b & 0xF];
      tmp = CRC_TABLE[crc & 0xF];
      crc = (crc >> 4) & 0x0FFF;
      crc = crc ^ tmp ^ CRC_TABLE[(b >> 4) & 0xF];
    }
    return crc;
  }

  function toU8(buf) {
    if (buf instanceof Uint8Array) return buf;
    if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
    if (buf && buf.buffer) return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    throw new Error('Unsupported buffer');
  }

  function fitError(code, message) {
    var e = new Error(message);
    e.code = code;
    return e;
  }

  // ---------------------------------------------------------------- raw value access
  function readRaw(u8, pos, baseType, little) {
    var bt = BASE[baseType];
    if (!bt) return null;
    var dv = new DataView(u8.buffer, u8.byteOffset + pos, bt.size);
    var v;
    switch (bt.size) {
      case 1: v = bt.signed ? dv.getInt8(0) : dv.getUint8(0); break;
      case 2: v = bt.signed ? dv.getInt16(0, little) : dv.getUint16(0, little); break;
      case 4: v = bt.float ? dv.getFloat32(0, little) : (bt.signed ? dv.getInt32(0, little) : dv.getUint32(0, little)); break;
      case 8: v = dv.getFloat64(0, little); break;
    }
    if (bt.float) return isFinite(v) ? v : null;
    if (v === bt.invalid) return null;
    return v;
  }

  function writeRaw(u8, pos, baseType, little, value) {
    var bt = BASE[baseType];
    var dv = new DataView(u8.buffer, u8.byteOffset + pos, bt.size);
    if (value === null || value === undefined) value = bt.invalid;
    switch (bt.size) {
      case 1: dv.setUint8(0, value & 0xFF); break;
      case 2: dv.setUint16(0, value & 0xFFFF, little); break;
      case 4: dv.setUint32(0, value >>> 0, little); break;
    }
  }

  function findField(def, num) {
    for (var i = 0; i < def.fields.length; i++) if (def.fields[i].num === num) return def.fields[i];
    return null;
  }

  // Reads a field of a data item (first element if the field is an array)
  function getField(u8, item, num) {
    var f = findField(item.def, num);
    if (!f) return null;
    var bt = BASE[f.baseType];
    if (!bt || f.size < bt.size) return null;
    return readRaw(u8, item.start + 1 + f.offset, f.baseType, item.def.little);
  }

  // ---------------------------------------------------------------- parsing
  function parse(input) {
    var u8 = toU8(input);
    if (u8.length < 14) throw fitError('notFit', 'File too small');
    var headerSize = u8[0];
    if ((headerSize !== 12 && headerSize !== 14) ||
        String.fromCharCode(u8[8], u8[9], u8[10], u8[11]) !== '.FIT') {
      throw fitError('notFit', 'Not a FIT file');
    }
    var dataSize = new DataView(u8.buffer, u8.byteOffset).getUint32(4, true);
    var end = headerSize + dataSize;
    if (end + 2 > u8.length) throw fitError('truncated', 'Truncated FIT file');

    var defs = new Array(16);
    var items = [];
    var lastTs = null;
    var pos = headerSize;

    while (pos < end) {
      var h = u8[pos];
      var local, def, item;
      if (h & 0x80) { // compressed timestamp header
        local = (h >> 5) & 0x03;
        def = defs[local];
        if (!def) throw fitError('corrupt', 'Data message without definition');
        var offset = h & 0x1F;
        var ts = null;
        if (lastTs !== null) {
          ts = (lastTs & ~0x1F) + offset;
          if (offset < (lastTs & 0x1F)) ts += 0x20;
          ts = ts >>> 0;
          lastTs = ts;
        }
        item = { kind: 'data', start: pos, end: pos + 1 + def.size, local: local, def: def, ts: ts, compressed: true };
      } else if (h & 0x40) { // definition
        local = h & 0x0F;
        var hasDev = (h & 0x20) !== 0;
        var little = u8[pos + 2] === 0;
        var gnum = little ? (u8[pos + 3] | (u8[pos + 4] << 8)) : ((u8[pos + 3] << 8) | u8[pos + 4]);
        var nf = u8[pos + 5];
        var p = pos + 6;
        var fields = [];
        var size = 0;
        for (var i = 0; i < nf; i++) {
          fields.push({ num: u8[p], size: u8[p + 1], baseType: u8[p + 2], offset: size });
          size += u8[p + 1];
          p += 3;
        }
        var devFields = [];
        var devSize = 0;
        if (hasDev) {
          var ndf = u8[p++];
          for (var j = 0; j < ndf; j++) {
            devFields.push([u8[p], u8[p + 1], u8[p + 2]]);
            devSize += u8[p + 1];
            p += 3;
          }
        }
        def = { local: local, little: little, gnum: gnum, fields: fields, fieldsSize: size,
                devFields: devFields, devSize: devSize, size: size + devSize };
        defs[local] = def;
        items.push({ kind: 'def', start: pos, end: p, local: local, def: def });
        pos = p;
        continue;
      } else { // normal data
        local = h & 0x0F;
        def = defs[local];
        if (!def) throw fitError('corrupt', 'Data message without definition');
        item = { kind: 'data', start: pos, end: pos + 1 + def.size, local: local, def: def, ts: null };
        var tsField = findField(def, 253);
        if (tsField && tsField.size === 4) {
          var t = readRaw(u8, pos + 1 + tsField.offset, T.UINT32, def.little);
          if (t !== null) { lastTs = t; item.ts = t; }
        }
      }
      if (item.end > end) throw fitError('truncated', 'Truncated FIT file');
      item.lastTs = lastTs; // running "last timestamp" (reference for compressed headers)
      items.push(item);
      pos = item.end;
    }

    return { u8: u8, headerSize: headerSize, dataEnd: end, items: items };
  }

  // ---------------------------------------------------------------- timer / speed model
  function timerIntervals(fit) {
    var u8 = fit.u8, intervals = [], runningSince = null, seen = false;
    fit.items.forEach(function (it) {
      if (it.kind !== 'data' || it.def.gnum !== MESG.EVENT) return;
      if (getField(u8, it, 0) !== 0) return; // event = timer
      var type = getField(u8, it, 1), ts = it.ts;
      if (ts === null) return;
      seen = true;
      if (type === 0) { // start
        if (runningSince === null) runningSince = ts;
      } else if (type === 1 || type === 4 || type === 8 || type === 9) { // stop*
        if (runningSince !== null) { intervals.push([runningSince, ts]); runningSince = null; }
      }
    });
    if (runningSince !== null) intervals.push([runningSince, Infinity]);
    return seen ? intervals : null; // null = no timer events: everything active
  }

  function activeOverlap(intervals, t0, t1) {
    if (t1 <= t0) return 0;
    if (!intervals) return t1 - t0;
    var s = 0;
    for (var i = 0; i < intervals.length; i++) {
      var a = Math.max(t0, intervals[i][0]), b = Math.min(t1, intervals[i][1]);
      if (b > a) s += b - a;
    }
    return s;
  }

  function collectRecords(fit) {
    var u8 = fit.u8, recs = [];
    fit.items.forEach(function (it, idx) {
      if (it.kind !== 'data' || it.def.gnum !== MESG.RECORD || it.ts === null) return;
      var cad = getField(u8, it, 4);
      var frac = getField(u8, it, 53);
      var cadence = cad === null ? 0 : cad + (frac === null ? 0 : frac / 128);
      recs.push({ idx: idx, ts: it.ts, cadence: cadence });
    });
    return recs;
  }

  // Computes distance (m) and speed (m/s) for each record.
  function model(fit, distanceM, mode) {
    var intervals = timerIntervals(fit);
    var recs = collectRecords(fit);
    if (!recs.length) throw fitError('noRecords', 'No record message');

    var weights = [0], dts = [0], total = 0, revs = 0, activeTime = 0;
    for (var i = 1; i < recs.length; i++) {
      var dt = activeOverlap(intervals, recs[i - 1].ts, recs[i].ts);
      var w = mode === 'constant' ? dt : recs[i].cadence * dt / 60;
      revs += recs[i].cadence * dt / 60;
      activeTime += dt;
      dts.push(dt); weights.push(w); total += w;
    }
    if (mode !== 'constant' && total <= 0) throw fitError('noCadence', 'No cadence data');
    if (total <= 0) throw fitError('noActiveTime', 'No active time');

    var k = distanceM / total, dist = 0, maxSpeed = 0;
    for (var r = 0; r < recs.length; r++) {
      dist += k * weights[r];
      recs[r].distance = r === recs.length - 1 ? distanceM : dist;
      recs[r].speed = dts[r] > 0 ? k * weights[r] / dts[r] : 0;
      if (recs[r].speed > maxSpeed) maxSpeed = recs[r].speed;
    }
    return { recs: recs, intervals: intervals, activeTime: activeTime, revolutions: revs,
             metersPerRev: revs > 0 ? distanceM / revs : null, maxSpeed: maxSpeed };
  }

  // Distance covered / max speed between two timestamps (for laps & sessions)
  function rangeStats(recs, t0, t1) {
    var dStart = 0, dEnd = 0, max = 0;
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (r.ts <= t0) dStart = r.distance;
      if (r.ts <= t1) dEnd = r.distance;
      if (r.ts > t0 && r.ts <= t1 && r.speed > max) max = r.speed;
    }
    return { distance: Math.max(0, dEnd - dStart), maxSpeed: max };
  }

  // ---------------------------------------------------------------- analysis (for the UI)
  function analyze(input) {
    var fit = parse(input), u8 = fit.u8;
    var info = { sport: null, subSport: null, startTime: null, totalTimerTime: null,
                 totalElapsedTime: null, distance: null, records: 0, cadenceRecords: 0 };
    fit.items.forEach(function (it) {
      if (it.kind !== 'data') return;
      if (it.def.gnum === MESG.SESSION && info.startTime === null) {
        var st = getField(u8, it, 2);
        info.startTime = st === null ? null : new Date(FIT_EPOCH_MS + st * 1000);
        var tt = getField(u8, it, 8), et = getField(u8, it, 7), d = getField(u8, it, 9);
        info.totalTimerTime = tt === null ? null : tt / 1000;
        info.totalElapsedTime = et === null ? null : et / 1000;
        info.distance = d === null ? null : d / 100;
        info.sport = getField(u8, it, 5);
        info.subSport = getField(u8, it, 6);
      } else if (it.def.gnum === MESG.RECORD) {
        info.records++;
        var c = getField(u8, it, 4);
        if (c) info.cadenceRecords++;
      }
    });
    var intervals = timerIntervals(fit), recs = collectRecords(fit), active = 0, revs = 0;
    for (var i = 1; i < recs.length; i++) {
      var dt = activeOverlap(intervals, recs[i - 1].ts, recs[i].ts);
      active += dt; revs += recs[i].cadence * dt / 60;
    }
    if (info.totalTimerTime === null) info.totalTimerTime = active;
    if (info.startTime === null && recs.length) info.startTime = new Date(FIT_EPOCH_MS + recs[0].ts * 1000);
    info.revolutions = revs;
    info.avgCadence = active > 0 ? revs * 60 / active : 0;
    return info;
  }

  // ---------------------------------------------------------------- writing helpers
  function Out(capacity) { this.buf = new Uint8Array(capacity); this.len = 0; }
  Out.prototype.ensure = function (n) {
    if (this.len + n <= this.buf.length) return;
    var nb = new Uint8Array(Math.max(this.buf.length * 2, this.len + n));
    nb.set(this.buf.subarray(0, this.len)); this.buf = nb;
  };
  Out.prototype.bytes = function (b) { this.ensure(b.length); this.buf.set(b, this.len); this.len += b.length; };
  Out.prototype.result = function () { return this.buf.slice(0, this.len); };

  function encodeDef(def) {
    var hasDev = def.devFields.length > 0;
    var n = 6 + def.fields.length * 3 + (hasDev ? 1 + def.devFields.length * 3 : 0);
    var b = new Uint8Array(n);
    b[0] = 0x40 | (hasDev ? 0x20 : 0) | def.local;
    b[1] = 0;
    b[2] = def.little ? 0 : 1;
    if (def.little) { b[3] = def.gnum & 0xFF; b[4] = def.gnum >> 8; } else { b[3] = def.gnum >> 8; b[4] = def.gnum & 0xFF; }
    b[5] = def.fields.length;
    var p = 6;
    def.fields.forEach(function (f) { b[p++] = f.num; b[p++] = f.size; b[p++] = f.baseType; });
    if (hasDev) {
      b[p++] = def.devFields.length;
      def.devFields.forEach(function (d) { b[p++] = d[0]; b[p++] = d[1]; b[p++] = d[2]; });
    }
    return b;
  }

  // Returns a copy of def with the missing fields appended (before developer fields)
  function extendDef(def, wanted) {
    var fields = def.fields.map(function (f) { return { num: f.num, size: f.size, baseType: f.baseType, offset: f.offset }; });
    var size = def.fieldsSize, added = [];
    wanted.forEach(function (w) {
      if (findField(def, w.num)) return;
      var f = { num: w.num, size: BASE[w.baseType].size, baseType: w.baseType, offset: size };
      fields.push(f); added.push(f); size += f.size;
    });
    return { local: def.local, little: def.little, gnum: def.gnum, fields: fields, fieldsSize: size,
             devFields: def.devFields, devSize: def.devSize, size: size + def.devSize, added: added };
  }

  // Copies a data message from oldDef layout to newDef layout (new fields = invalid)
  function convertData(u8, item, newDef) {
    var out = new Uint8Array(1 + newDef.size);
    var oldDef = item.def;
    out[0] = u8[item.start];
    out.set(u8.subarray(item.start + 1, item.start + 1 + oldDef.fieldsSize), 1);
    newDef.added.forEach(function (f) { writeRaw(out, 1 + f.offset, f.baseType, newDef.little, null); });
    if (oldDef.devSize) {
      out.set(u8.subarray(item.start + 1 + oldDef.fieldsSize, item.end), 1 + newDef.fieldsSize);
    }
    return out;
  }

  function setField(bytes, def, num, value) {
    var f = findField(def, num);
    if (!f) return;
    var bt = BASE[f.baseType];
    if (!bt || bt.float || f.size < bt.size) return;
    var max = bt.signed ? bt.invalid - 1 : (bt.invalid === 0 ? Math.pow(2, bt.size * 8) - 1 : bt.invalid - 1);
    var v = Math.max(0, Math.min(max, Math.round(value)));
    writeRaw(bytes, 1 + f.offset, f.baseType, def.little, v);
  }

  var RECORD_FIELDS = [{ num: 5, baseType: T.UINT32 }, { num: 6, baseType: T.UINT16 }, { num: 73, baseType: T.UINT32 }];
  var LAP_FIELDS = [{ num: 9, baseType: T.UINT32 }, { num: 13, baseType: T.UINT16 }, { num: 14, baseType: T.UINT16 },
                    { num: 110, baseType: T.UINT32 }, { num: 111, baseType: T.UINT32 }];
  var SESSION_FIELDS = [{ num: 9, baseType: T.UINT32 }, { num: 14, baseType: T.UINT16 }, { num: 15, baseType: T.UINT16 },
                        { num: 124, baseType: T.UINT32 }, { num: 125, baseType: T.UINT32 }];
  var LAP_IDS = { avg: 13, max: 14, eavg: 110, emax: 111 };
  var SESSION_IDS = { avg: 14, max: 15, eavg: 124, emax: 125 };

  function speedSensorMessages(local, deviceIndex, ts) {
    var def = { local: local, little: true, gnum: MESG.DEVICE_INFO, devFields: [], devSize: 0,
                fields: [], fieldsSize: 0 };
    [[253, T.UINT32], [0, T.UINT8], [1, T.UINT8], [2, T.UINT16], [3, T.UINT32Z], [4, T.UINT16],
     [5, T.UINT16], [22, T.ENUM], [25, T.ENUM]].forEach(function (f) {
      def.fields.push({ num: f[0], size: BASE[f[1]].size, baseType: f[1], offset: def.fieldsSize });
      def.fieldsSize += BASE[f[1]].size;
    });
    def.size = def.fieldsSize;
    var data = new Uint8Array(1 + def.size);
    data[0] = local;
    setField(data, def, 253, ts);
    setField(data, def, 0, deviceIndex);
    setField(data, def, 1, 123);   // antplus_device_type = bike_speed
    setField(data, def, 2, 255);   // manufacturer = development
    setField(data, def, 3, 1234567);
    setField(data, def, 4, 0);
    setField(data, def, 5, 100);   // software 1.00
    setField(data, def, 22, 1);    // ant_network = antplus
    setField(data, def, 25, 1);    // source_type = antplus
    return [encodeDef(def), data];
  }

  // ---------------------------------------------------------------- rewrite
  /**
   * @param input ArrayBuffer | Uint8Array of the original .fit
   * @param opts { distanceM: number, mode: 'cadence' | 'constant', addSpeedSensor: boolean }
   * @returns { bytes: Uint8Array, stats: {...} }
   */
  function rewrite(input, opts) {
    opts = opts || {};
    var distanceM = Number(opts.distanceM);
    if (!(distanceM > 0)) throw fitError('badDistance', 'Distance must be > 0');
    var mode = opts.mode === 'constant' ? 'constant' : 'cadence';

    var fit = parse(input), u8 = fit.u8;
    var m = model(fit, distanceM, mode);
    var recByIdx = {};
    m.recs.forEach(function (r) { recByIdx[r.idx] = r; });

    // Where to insert the speed sensor: after the last device_info preceding the first record
    var insertAfter = -1, maxDevIndex = -1, devTs = null, usedLocals = {};
    var firstRecord = m.recs[0].idx;
    fit.items.forEach(function (it, idx) {
      usedLocals[it.local] = true;
      if (it.kind === 'data' && it.def.gnum === MESG.DEVICE_INFO) {
        var di = getField(u8, it, 0);
        if (di !== null && di < 255 && di > maxDevIndex) maxDevIndex = di;
        if (idx < firstRecord) insertAfter = idx;
      }
    });
    if (insertAfter < 0) insertAfter = Math.max(0, firstRecord - 1);
    // Use the running timestamp at the insertion point so that compressed
    // timestamp headers that follow are still decoded correctly.
    for (var b = insertAfter; b >= 0 && devTs === null; b--) if (fit.items[b].lastTs != null) devTs = fit.items[b].lastTs;
    if (devTs === null) devTs = m.recs[0].ts;

    var out = new Out(u8.length + 4096);
    var header = u8.slice(0, fit.headerSize);
    out.bytes(header);

    var newDefs = new Array(16);   // local -> extended def (or null if unchanged)
    var currentDefs = new Array(16);
    var stats = { distance: distanceM, activeTime: m.activeTime, maxSpeed: m.maxSpeed,
                  avgSpeed: m.activeTime > 0 ? distanceM / m.activeTime : 0,
                  metersPerRev: m.metersPerRev, revolutions: m.revolutions, mode: mode,
                  laps: 0, sessions: 0, speedSensorAdded: false };

    for (var idx = 0; idx < fit.items.length; idx++) {
      var it = fit.items[idx];
      if (it.kind === 'def') {
        var g = it.def.gnum;
        var wanted = g === MESG.RECORD ? RECORD_FIELDS : g === MESG.LAP ? LAP_FIELDS : g === MESG.SESSION ? SESSION_FIELDS : null;
        currentDefs[it.local] = it.def;
        if (wanted) {
          var nd = extendDef(it.def, wanted);
          newDefs[it.local] = nd;
          out.bytes(encodeDef(nd));
        } else {
          newDefs[it.local] = null;
          out.bytes(u8.subarray(it.start, it.end));
        }
      } else {
        var def = newDefs[it.local];
        if (!def) {
          out.bytes(u8.subarray(it.start, it.end));
        } else {
          var bytes = convertData(u8, it, def);
          var gn = def.gnum;
          if (gn === MESG.RECORD) {
            var r = recByIdx[idx];
            if (r) {
              setField(bytes, def, 5, r.distance * 100);
              setField(bytes, def, 6, r.speed * 1000);
              setField(bytes, def, 73, r.speed * 1000);
            }
          } else if (gn === MESG.LAP || gn === MESG.SESSION) {
            var ids = gn === MESG.LAP ? LAP_IDS : SESSION_IDS;
            var start = getField(u8, it, 2), endTs = it.ts;
            var rs = (start !== null && endTs !== null) ? rangeStats(m.recs, start, endTs)
                                                         : { distance: distanceM, maxSpeed: m.maxSpeed };
            var timer = getField(u8, it, 8);
            var tSec = timer !== null ? timer / 1000 : (start !== null && endTs !== null ? activeOverlap(m.intervals, start, endTs) : m.activeTime);
            var avg = tSec > 0 ? rs.distance / tSec : 0;
            setField(bytes, def, 9, rs.distance * 100);
            setField(bytes, def, ids.avg, avg * 1000);
            setField(bytes, def, ids.max, rs.maxSpeed * 1000);
            setField(bytes, def, ids.eavg, avg * 1000);
            setField(bytes, def, ids.emax, rs.maxSpeed * 1000);
            if (gn === MESG.LAP) stats.laps++; else { stats.sessions++; stats.avgSpeed = avg; }
          }
          out.bytes(bytes);
        }
      }

      if (opts.addSpeedSensor && idx === insertAfter) {
        var local = -1;
        for (var l = 15; l >= 0; l--) if (!usedLocals[l]) { local = l; break; }
        var reuse = local < 0;
        if (reuse) local = 15;
        var msgs = speedSensorMessages(local, maxDevIndex + 1, devTs);
        out.bytes(msgs[0]); out.bytes(msgs[1]);
        if (reuse && currentDefs[local]) {
          // restore the definition that was active for this local type
          out.bytes(encodeDef(newDefs[local] || currentDefs[local]));
        }
        stats.speedSensorAdded = true;
      }
    }

    // header: data size + header CRC
    var outBytes = out.result();
    var dataSize = outBytes.length - fit.headerSize;
    var dv = new DataView(outBytes.buffer);
    dv.setUint32(4, dataSize, true);
    if (fit.headerSize === 14) dv.setUint16(12, crc16(outBytes, 0, 12), true);

    var final = new Uint8Array(outBytes.length + 2);
    final.set(outBytes);
    new DataView(final.buffer).setUint16(outBytes.length, crc16(final, 0, outBytes.length), true);

    // keep anything after the first FIT file (chained files) untouched
    var tailStart = fit.dataEnd + 2;
    if (tailStart < u8.length) {
      var withTail = new Uint8Array(final.length + u8.length - tailStart);
      withTail.set(final); withTail.set(u8.subarray(tailStart), final.length);
      final = withTail;
    }
    return { bytes: final, stats: stats };
  }

  var api = { parse: parse, analyze: analyze, rewrite: rewrite, crc16: crc16 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FitRewriter = api;
})(typeof self !== 'undefined' ? self : this);
