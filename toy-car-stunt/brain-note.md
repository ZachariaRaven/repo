---
tags: [game-dev, physics, threejs, soft-body, mobile, wasm, lesson]
project: Toy car stunt
date: 2026-12-22
---
# Toy car stunt game

Put this note in the Brain vault. It is in the repository because the vault was not available in the cloud session.

## Decisions
- One physics engine for the lab and the game. The game adds forces through `sim.extra`. See [[Toy car test lab]].
- Drive forces act on all car nodes at the same time (field drive). They move the car, but they do not bend it. Only hits cause damage.
- Test time runs at 60% of real time. A small car then feels like a large car, and the processor load decreases.
- Damage = mean damage of the body + lost parts + falls. The value never decreases.

## Lessons
1. **Test the difficulty with a driver that has human limits.** The ideal autopilot finished each course with 0% damage. A driver with a 0.2 s delay and on/off keys could not finish one course. Make this test first.
2. **Steering help is necessary for keys and thumbs.** The input sets an angle to the road. With no input, the car goes parallel to the road. The angle must get smaller when the speed increases (limit: approximately 0.95 m/s of side speed).
3. **A soft body bounces after a jump.** The rebound was 75% of the landing speed. Add damping on contact, but only above solid road. If not, it also pulls the car down at the ramp.
4. **Limit the push-out speed of a contact** (0.45 m/s). A deep contact can throw the car more than 1 m.
5. **If an open road end is a wall, the landing must not be higher than the take-off.**
6. **Turn forces must act about the mass centre of the full car.** If not, they also push the car.
7. **To make old loops fast, move the arrays into WebAssembly memory** and keep the same views in JavaScript. The rest of the code does not change. Keep a JavaScript fallback.
8. **A test of touch must release one finger while the other finger stays down.**
9. Turn off the real shadow on a slow device, but show a simple shadow. If not, the car seems to float.

## Open points
- Not tested on a real phone or in Safari. Measure the frame rate there first.
- Ideas: more courses, a ghost of the best drive, tilt steering.
