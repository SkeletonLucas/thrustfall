# THRUSTFALL

A 2D rocket lander built with vanilla HTML, CSS, and JavaScript — no frameworks, no build step, no dependencies.

You control a rocket falling through a windy sky. Rotate, thrust, manage your fuel, and touch down softly on a randomly placed pad. Land too fast or too tilted and you crash. Score rewards efficiency: fuel left, time taken, wind fought, and landing precision.

## Controls

| Key | Action |
|---|---|
| `A` / `←` | Rotate left |
| `D` / `→` | Rotate right |
| `W` / `↑` / `Space` | Thrust |
| `R` | Restart |
| Click / Tap | Start the game (required before playing) |

## How to run

No install. No dependencies. Just serve the folder over HTTP (the thruster sound is loaded via `fetch`, which browsers block on `file://`).

```bash
# from the project folder
python3 -m http.server 8000
