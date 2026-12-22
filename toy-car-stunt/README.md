# Toy car stunt

A game in one HTML file: `../toy-car-stunt-game.html`. Open it on a phone or a computer. It works without a network.
The car is the soft-body car from `../toy-car-lab`. The damage comes from the physics, not from a hit counter.

## Rules
- Drive to the finish. Less than 20% damage gives 3 stars. Less than 50% gives 2 stars. A finish gives 1 star.
- A fall adds 4% damage. The car goes back to the last checkpoint.
- The car is broken at 100% damage, or when it loses two wheels.

## Controls
| | Phone | Computer |
|---|---|---|
| Steer | Left thumb pad | Left and right arrows, or A and D |
| Gas | Gas button | Up arrow or W |
| Brake and reverse | Brake button | Down arrow, S or Space |
| Put the car back | Arrow button at the top | R |
| Pause | Pause button | P or Esc |

## Files
- `drive.js`: courses, obstacles, driving, damage and rules. It has no graphics.
- `game.js`, `game.html`: graphics, camera, controls, sound and screens.
- `springs.c`, `turbo.js`: the slow loops in WebAssembly. If a browser blocks WebAssembly, the game uses JavaScript.
- `build.sh`: makes the HTML file.

## Tests
`WASM=<springs.wasm> node test.cjs <first|press|loop> <abs|tpu|zinc|wood> [careful|fast]` drives a course with an ideal driver.
`WASM=<springs.wasm> node human.cjs <course> <car> <careful|reckless>` drives with a 0.2 s reaction time and on/off keys. Use it for the difficulty.
