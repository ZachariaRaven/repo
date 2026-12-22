---
tags: [game-dev, physics, threejs, soft-body, lesson]
project: Toy car test lab
date: 2026-12-22
---
# Toy car test lab: lessons

Import this note into the Brain vault. The vault was not available when the lab was made.

## Decisions
- Use a [[mass-spring lattice]] and not rigid bodies. Real loads in the springs give the stress colours, the dents and the breaks.
- Make each car part a different lattice. Breakable joints hold the parts together, so parts can come off.
- Set the node mass in proportion to the node stiffness. Then one time step is stable for all nodes.
- Bind each surface point to eight nodes. Cut windows and wheel arches into the mesh as exact shapes.

## Lessons
- Free fall shortcut: give all nodes one speed. A long step with different node speeds makes the lattice unstable.
- Cells can turn inside out in a hard crash. Push opposite faces apart when a cell is too thin.
- Stop that push when the cell is torn. If not, loose nodes get energy from nothing.
- Internal forces must be equal and opposite. Do not scale them for each node.
- A round tool can go between nodes. Add contact points in the centre of each outer face.
- Do not put a closure in the hot loop. It makes the loop slower.
- Test the limits of all sliders without a browser. The usual settings did not show the errors.
