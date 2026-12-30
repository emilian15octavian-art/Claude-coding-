---
name: code-cartoon
description: Makes a short hand-drawn style cartoon (15 to 40 s, upright 1080x1920) from code only, as one web page that can be recorded to video. Use when DIP asks for a cartoon, a comic that moves, an animated joke, a drawn explainer or a reel without filming or paid AI video.
---

# Cartoon from code

Free: SVG shapes and a little JavaScript. No image or video credits. Learned from a guide DIP bought (his copy is in Drive, "code-cartoon"); these are our own words.

## Do it in five steps, and stop after 1 and 3 to look
1. **Idea.** One person, one problem, one turn. Who watches (skill `target-audience`)? What question stays in their head?
2. **Script.** 6 to 10 beats. One picture and at most 12 words each. The first beat already moves and already has the problem in it.
3. **Design sheet.** Draw every character and prop once as SVG: front, side, two moods. Fix 4 or 5 colours and one line width. Later scenes only reuse these parts, so nobody changes face between shots.
4. **Shot list.** For each beat: start and end time, camera (still, push in, cut), who moves, sound.
5. **Animate** in one HTML file.

## Settings that make it look drawn
- Canvas 1080x1920, 12 drawings a second. Hold a pose, then snap to the next. Smooth sliding looks cheap.
- Lines shake a little: change the wobble every third drawing, from a fixed seed so each recording is the same.
- Before a big move, a small one the other way. After it, a short overshoot.
- Captions of 2 to 4 words, inside the middle 80 % of the width, clear of the top 14 % and bottom 20 %.
- One function `draw(frame)` paints any frame from its number alone. Buttons: Play, Replay, frame slider. This makes recording exact.
- `prefers-reduced-motion`: show the last frame.

## Record
Open the page in Playwright, call `draw(n)` for each frame, take a screenshot, join with ffmpeg at 12 drawings shown as 24 fps. Then add the sound. Check with `viral-gate`.

## Band rules
- The joke is on us, never on faith. Facts are true. Lyrics word for word. Song titles as they are.
- Mr. D.I.P. and RUSH may be drawn, not faked as photos. Say "drawn with code" if anyone asks. The music is always played by people.
- Real film feeling instead of a drawing: the `signal-run` template in DIP's Drive (3D film, 12.7 s). It has no licence file, so never publish its code.
