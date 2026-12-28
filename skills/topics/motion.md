# Motion

Readyish components bring their own motion. Add more only where it explains something.

- Move what changed: a new row, an opened panel, a number that counts up. Leave the rest still.
- Small controls take 120 to 200 ms. Panels and pages take 250 to 500 ms.
- Things that enter slow down at the end. The curve `[0.22, 1, 0.36, 1]` fits the library.
- For things that follow the hand, such as a drag or a switch, use a spring: stiffness 500, damping 38.
- Animate `transform` and `opacity`. Avoid width, height and shadows on large areas.
- A loop needs a reason, such as work in progress. Stop it off screen.
- Respect `prefers-reduced-motion`: show the finished state at once. `useReducedMotion` from `motion/react` tells you.
- Never make someone wait for an animation before they can press the next thing.
