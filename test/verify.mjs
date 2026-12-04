// Verification: node test/verify.mjs [file.fit] [km]
// Rewrites the file with fit-rewriter.js and checks the result with the official Garmin SDK.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Decoder, Stream } from "../garmin-fit-javascript-sdk/src/index.js";

const require = createRequire(import.meta.url);
const FitRewriter = require("../fit-rewriter.js");
const here = path.dirname(fileURLToPath(import.meta.url));
const input = process.argv[2] || path.join(here, "..", "spec", "Sortie_vélo_le_matin.fit");
const km = Number(process.argv[3] || 13);

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? "OK  " : "FAIL"} ${msg}`); if (!cond) failures++; };
const decode = (bytes) => {
  const d = new Decoder(Stream.fromByteArray(Array.from(bytes)));
  return { integrity: d.checkIntegrity(), ...d.read({ includeUnknownData: true, mergeHeartRates: false }) };
};

const orig = fs.readFileSync(input);
const o = decode(orig);
console.log("analyze:", FitRewriter.analyze(orig));

for (const mode of ["cadence", "constant"]) {
  for (const addSpeedSensor of [true, false]) {
    console.log(`\n=== mode=${mode} speedSensor=${addSpeedSensor}`);
    const { bytes, stats } = FitRewriter.rewrite(orig, { distanceM: km * 1000, mode, addSpeedSensor });
    console.log("stats:", stats);
    const r = decode(bytes);
    check(r.integrity, "CRC / integrity");
    check(r.errors.length === 0, "decoded without error " + r.errors.map(e => e.message).join(","));
    for (const [k, v] of Object.entries(o.messages)) {
      const exp = v.length + (k === "deviceInfoMesgs" && addSpeedSensor ? 1 : 0);
      if (r.messages[k]?.length !== exp) check(false, `${k}: ${r.messages[k]?.length} vs ${exp}`);
    }
    check(Object.keys(r.messages).length === Object.keys(o.messages).length, "same message types");
    const recs = r.messages.recordMesgs;
    const last = recs[recs.length - 1];
    check(Math.abs(last.distance - km * 1000) < 0.01, `last record distance = ${last.distance}`);
    let mono = true, zeroOk = true;
    for (let i = 1; i < recs.length; i++) {
      if (recs[i].distance < recs[i - 1].distance) mono = false;
      if (mode === "cadence" && !recs[i].cadence && recs[i].speed > 0) zeroOk = false;
    }
    check(mono, "distance monotonic");
    check(zeroOk, "speed = 0 when cadence = 0");
    // records must be identical apart from distance/speed
    const strip = (x) => { const { distance, speed, enhancedSpeed, ...rest } = x; return JSON.stringify(rest, (k, v) => typeof v === "bigint" ? String(v) : v); };
    check(recs.every((x, i) => strip(x) === strip(o.messages.recordMesgs[i])), "other record fields unchanged");
    // pauses: no distance gained while timer stopped (04:37:10 -> 04:38:56)
    const inPause = recs.filter(x => x.timestamp > new Date("2026-09-15T04:37:11Z") && x.timestamp < new Date("2026-09-15T04:38:56Z"));
    if (input.includes("matin")) check(inPause.every(x => x.speed === 0), `no speed during pause (${inPause.length} records)`);
    const s = r.messages.sessionMesgs[0], l = r.messages.lapMesgs[0];
    check(Math.abs(s.totalDistance - km * 1000) < 0.01, `session.totalDistance = ${s.totalDistance}`);
    check(Math.abs(l.totalDistance - km * 1000) < 0.01, `lap.totalDistance = ${l.totalDistance}`);
    console.log(`     session avg ${s.avgSpeed} / max ${s.maxSpeed} m/s (${(s.enhancedAvgSpeed * 3.6).toFixed(1)} km/h avg, ${(s.enhancedMaxSpeed * 3.6).toFixed(1)} km/h max)`);
    check(Math.abs(s.enhancedAvgSpeed - km * 1000 / s.totalTimerTime) < 0.01, "session avg speed = distance / timer time");
    if (addSpeedSensor) {
      const sensor = r.messages.deviceInfoMesgs.find(d => d.antplusDeviceType === "bikeSpeed");
      check(!!sensor, "bike speed sensor present: " + JSON.stringify(sensor));
    }
    // compare unchanged messages with the original
    for (const k of ["fileIdMesgs", "eventMesgs", "activityMesgs", "userProfileMesgs", "timeInZoneMesgs"]) {
      const j = (x) => JSON.stringify(x, (kk, v) => typeof v === "bigint" ? String(v) : v);
      if (o.messages[k]) check(j(o.messages[k]) === j(r.messages[k]), `${k} unchanged`);
    }
    if (mode === "cadence" && addSpeedSensor) {
      const outPath = path.join(here, "output.fit");
      fs.writeFileSync(outPath, bytes);
      console.log("written", outPath, bytes.length, "bytes");
    }
  }
}
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
