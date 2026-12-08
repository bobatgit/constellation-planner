# User guide

A short guide to what the planner does and how to use it. The interface is four regions: inputs on the left, the map in the centre, results on the right, and the readiness meter across the top.

## Start with targets

A design needs something to cover.

| Way | How |
| --- | --- |
| Draw | Pick point, circle or polygon in the drawing toolbar and draw on the map |
| Region | Type a region name and pick it; the corridor tool does the same for a path with a width |
| Import | Load GeoJSON, KML or CSV with latitude and longitude columns |
| Paste | Paste a map link or coordinates; the parser understands the common web map formats |
| Search | Find a place by name and add it as a target |

Each target has a priority, must or should, and an optional demand.

## Set the coverage rule

- **Continuous** asks for at least N satellites in view at every target point, all the time.
- **Windows** asks for a maximum gap and a minimum contact time instead.

Choose the mode and its numbers in the inputs panel. The readiness meter across the top names the next input that would move the design furthest, so you do not have to guess what is missing.

## Read the result

The results panel shows a badge, the design, and the figures behind it.

| Badge | What it means |
| --- | --- |
| No design | Nothing can be sized yet; the readiness message says what is missing |
| Estimated | Tier 1 sized the design; the background verification has not finished |
| Verified | Tier 2 measured the design independently and agreed within one plane or 15 percent |
| Differs | Tier 2 measured a different design; the figure behind the verdict is shown |

Under the badge are the trade-off table, the overrides the conflict engine applied, and advisor cards. Each card's effect is computed by re-running the engine, never estimated. Open "How these figures are computed" for the formula, the inputs and the specification reference behind each one.

## Overrides and the ranking

The conflict engine resolves contradictions by changing the lowest-ranked input, and records every change. If you disagree with a change, use **Prefer my input** to move that input up the ranking and re-solve.

## The globe and the scrubber

Open the globe with the button under the map. The globe and the map read one clock: moving the scrubber moves both. A browser without WebGL2 says so and keeps the 2D map working.

## The assistant

The assistant is optional. It needs a provider and your own key, and it shows exactly what would be sent before anything leaves the browser. Imported text is treated as data, never as instructions, and every suggestion it makes is re-run through the engine before you see it.

## Exports

**Prepare exports** builds the files for the current design: a CSV bundle, a TLE per satellite, an OEM in KVN and XML, a static and an animated KMZ, and a report. A file that had to be simplified to fit an import limit says so beside its name.

## Saving and sharing

The project saves to this browser automatically and survives a reload. The top bar can also export the project as a `.cplan` file, which is what you send to a colleague; the schema is versioned and older files are migrated on load.
