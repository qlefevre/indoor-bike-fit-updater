# Indoor Bike FIT Updater

[Add distance to your indoor bike activity](https://qlefevre.github.io/indoor-bike-fit-updater/)

[![Indoor Bike FIT Updater](/doc/indoor-bike-fit-updater-site.png)](https://qlefevre.github.io/indoor-bike-fit-updater/)

Add distance (and a simulated speed) to your Garmin `.fit` files for indoor bike workouts. Simple, fast, compatible with Strava.
100 % in the browser: no server, no upload, no dependency.

🇫🇷 🇬🇧 🇩🇪 🇪🇸 — the page is available in French, English, German and Spanish.

<sup>This project is not affiliated with Garmin Ltd. or Strava, Inc. in any way. It is not endorsed by, sponsored by, or associated with Garmin or Strava. Garmin®, Garmin Connect™ and FIT™ are trademarks of Garmin Ltd. or its subsidiaries; Strava® is a trademark of Strava, Inc. All trademarks and service marks are the property of their respective owners. The use of any trade name or trademark is solely for identification and reference purposes and does not imply any association with the trademark holder. The software is provided 'as is' without any warranties, express or implied. Always keep a copy of your original .fit file and use the modified files at your own risk.</sup>


## Usage

1. In Garmin Connect, open the activity → ⚙ → **Export Original** (a `.zip` containing the `.fit`).
2. Open the page (GitHub Pages, or `index.html` with a double click), drop the `.fit` file and enter the distance shown by your bike.
3. Download `<name>_corrected.fit` (suffix depends on the language) and upload it to Strava (**Upload activity → File**), after deleting the original activity.

## What is changed

| Message | Fields |
|---|---|
| `record` | `distance`, `speed`, `enhanced_speed` |
| `lap` / `session` | `total_distance`, `avg_speed`, `max_speed`, `enhanced_avg_speed`, `enhanced_max_speed` |
| `device_info` (optional) | a simulated ANT+ *bike speed* sensor is declared |

Everything else (heart rate, cadence, proprietary Garmin messages, developer fields…) is copied **byte for byte**. Only the CRCs are recomputed.

**Speed model**
- *Proportional to cadence* (default): speed = k × cadence, with k (metres per crank revolution) chosen so that the total equals the distance you entered. 0 rpm = 0 km/h.
- *Constant*: distance / moving time.

In both modes nothing is added while the timer is paused.

## Files

- `index.html` — the page
- `fit-rewriter.js` — FIT binary rewriter (plain script, also usable from Node with `require`)
- `i18n.js` — translations
- `spec/` — sample original file and a reference corrected file


