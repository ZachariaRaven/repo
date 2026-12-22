---
tags: [game-dev, physics, threejs, soft-body, mobile, wasm, lesson]
project: Toy car derby (Total Loss)
date: 2026-12-22
---

# Total Loss: what I learned

Put this note in the Brain vault. It is in the repository because the vault was not available in the cloud session. See [[Toy car test lab]] and [[Toy car stunt game]].

## Decisions
- Material: zinc with weak joints. I ran the same matches with four materials. Rubber only bounces. Wood breaks and shows no dents. Plastic is between them. Zinc gives deep dents, and weak joints let the parts fly.
- Theme: the interface is an insurance form. Health is money, the map is an accident sketch, and the result is an accident report. One strong idea gave the texts, the colours, the mascot and the jokes.
- Two files from one source. `DERBY_PHONE` selects the mesh quality, the effects and the layout.

## Physics
- Position-based beams at 480 steps each second. Five cars cost about 0.2 s of CPU for each game second.
- Limit the contact correction in each step. If not, a deep contact gives energy to the car.
- Let the metal yield only during a real impact (more than 2.8 m/s). If not, cars that push grind each other down in 10 seconds.
- Work hardening prevents parts that become flat.

## Graphics
- The graphics chip bends the car skin. The node positions go to a float texture directly from the WebAssembly memory.
- A skin triangle must follow one part only. 102 triangles joined two parts, and they stretched across the arena when a part came off. Measure the longest drawn edge in a test.
- Safari ignores the canvas `filter` blur, and software canvases are slow with it (load time 37 s, then 2 s). Draw small and scale up.
- Large machines hide the car. A dot pattern makes objects between the camera and the car see-through, without sorting.

## Tools
- `wasm2js` makes a fallback for blocked WebAssembly. Keep large C functions separate (`noinline`, `-ocimfs 0`). One very large function was 12 times slower. The fallback still needs about 4 times more CPU than WebAssembly.
- Rules without graphics let me run many full matches. A player with a delay of 0.22 s is a better balance test than a perfect bot.
- In browser tests with software graphics, draw only one frame in 30.

## Balance (wins of a player with a delay of 0.22 s)
- Careful: 8 of 11. Reckless: 7 of 16. Uninsurable: 1 of 11. The samples are small. The Careful and Uninsurable runs were with small differences in the damage rules.
- Most matches take 60 to 120 seconds.
- The win rate is very sensitive to the damage factor of the player: 0.85 gave 1 of 14, 0.68 gave 11 of 16, 0.77 gave 7 of 16.
