# Total Loss (toy car derby)

Five soft-body cars, one arena, one policy. The last car that still works wins.

| File | For |
| --- | --- |
| `../toy-car-derby-pc.html` | Computer: keyboard or gamepad, bloom, large shadows, more smoke |
| `../toy-car-derby-phone.html` | Phone: touch controls, lighter mesh and effects, portrait and landscape |

Each file is complete. It needs no network and no install.

## Source

| File | Contents |
| --- | --- |
| `physics.c` | The physics of all cars (nodes, beams, joints, contacts). It becomes WebAssembly, and also JavaScript for browsers that block WebAssembly |
| `world.js` | Connects the car of the test lab to the physics. Materials |
| `match.js` | Rules, hazards and bot drivers. No graphics |
| `scene.js` | Stadium, cars, effects and camera |
| `words.js` | All the sentences of the game |
| `game.html`, `game.js` | Forms, controls, sound and the game loop |
| `build.sh` | Makes the two HTML files. The first lines tell you how |

## Tests

`WASM=<derby.wasm>` is the compiled `physics.c`.

- `node test.cjs zinc 1 4` runs matches with bots only.
- `node human.cjs normal 1 4` runs matches with a slow, human-like player.
- `node stretch.cjs 1 2` finds car parts that stretch too far.

## Licences

three.js: MIT. Fonts Dela Gothic One, Courier Prime and Archivo Narrow: SIL Open Font License 1.1.
Goose Mutual and all the sponsors are not real.
