# Games

Load this only when the product is a game, or has a playable part. It changes the order of the
phases: something has to be fun in grey boxes before any screen is designed.

## Kickoff questions

- What does the player do every few seconds? One verb: dodge, stack, aim, guess.
- How long is one go, and where is it played: a sofa, a queue, a desk?
- Touch, keyboard, controller? One of them comes first.
- What brings them back tomorrow? "Nothing, it's a toy on a page" is a fine answer.

Don't promise a big game. Agree the smallest version that is fun, and what is left out.

## Order of work

1. **Toy.** The one verb, grey shapes, no menus. The user plays it and says whether to go on.
   This is the first gate.
2. **One full go.** Start, play, win or lose, again. Restart in under two seconds.
3. **Feel.** The timing work below.
4. **Look and sound**, on the same grid and timing.
5. **More of it.** Levels and enemies, once one is right.
6. **Around it.** Title, pause, settings, save. The usual design system applies here.

## The loop

Simulate in fixed steps and draw as often as the screen allows, or the game runs faster on a
120 Hz screen.

```js
const STEP = 1 / 60;
let last = performance.now(), owed = 0;
function tick(now) {
  owed += Math.min(.1, (now - last) / 1000); last = now;   // a paused tab never causes a jump
  while (owed >= STEP) { update(STEP); owed -= STEP; }
  draw(owed / STEP);                                       // blend between the last two states
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
```

Stop the loop when paused, over or hidden. The studio's "nothing loops" rule is about pages; a
game runs while it is played and rests when it isn't.

## Feel

Good starting numbers. Tune by playing.

- Input answers on the next frame. Remember a press for about 100 ms, so an early one still counts.
- Jumps: allow one about 80 ms after leaving an edge, cut it short on release, and fall faster
  than you rise.
- An attack has three parts: wind-up, strike, recovery. A player's wind-up is short (60 to 120 ms);
  an enemy's is long enough to read (400 ms or more) with its own pose and sound.
- When a hit lands, answer at once: freeze 40 to 100 ms, knock back, a sound, a mark on the target.
  Bigger hits get more, small ones stay small.
- Shake is short and small, and has a setting. No full-screen flashes.
- The camera leads slightly toward where the player is going, ignores small moves and never clips walls.
- When the player loses, they should know why. If they blame the game, fix the warning, not the damage.

## Screens and controls

- Touch: thumbs at the bottom corners, targets of 48px or more, and nothing important under them.
  Support two fingers at once, safe areas and both orientations without losing the game.
- `touch-action: none` on the play area only. The page around it still scrolls.
- Keep life, goal and danger in view; hide the rest. Read it at arm's length, over the brightest scene.
- Never signal by colour alone. Remappable keys, captions for sounds that matter, a pause that
  really pauses, reduced motion that removes shake and parallax.
- Sound starts after the first press, with separate volumes for music and effects. Vary the pitch
  of repeated sounds a little.
- Save on the device at every safe point, with a version number, and survive a broken save.

## Testing

Make the game testable from the first day: `?seed=7` for the same randomness, `?state=boss` to
start anywhere, and a `step(n)` hook in development builds that advances exactly n steps. QA can
then repeat a fight frame by frame. Afterwards, play it for real: a script can't tell if it's fun.

Test matrix: first launch, a full go, lose and retry, pause, leave the tab and return, rotate,
save and reload, sound off, slow phone, ten minutes without leaks. Give it to someone who has never
seen it, say nothing, and write down where they stop.

## Shipping

First playable moment within five seconds on a phone; the rest loads behind the title. Keep the
heaviest scene under 16 ms a frame on the target device, and drop decoration before clarity.
Credit every sprite, font and sound with its licence. Test the deployed build, not the local one.

A pixel-art action game has a specialist to borrow: see [outside-skills.md](outside-skills.md).

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
