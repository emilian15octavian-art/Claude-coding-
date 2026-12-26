# Pictures and clips

Read this in steps 2 and 3. Tool and parameter names change: check them with the connector's
`models_explore` before the first job. What is written here worked with Kling 4.5 and GPT Image
through the Higgsfield connector in December 2026.

## The look, in one paragraph

Write it once and paste it word for word into every prompt. Say how things are drawn, not which
work they resemble.

> Hand-drawn 2D anime. Bold ink line, flat fills, one hard shadow, large solid blacks. Ink blue,
> white, black, warm yellow. No gradients, no texture, no writing.

Flat colour is also a technical choice: the frames weigh less than a painted look, and mistakes
show less than on shaded skin.

## Key frames

1. **Sheets first**: the hero from four sides with the object in hand, the enemy, the empty place.
2. **Frame**: attach the sheets that appear in it as references and say what each one is
   ("image 1 is the same woman, image 2 the same square"). Then: who, doing what, camera, what is
   near the lens, what is far, where it is empty.
3. **Wide set**: attach the tall frame. "Redraw image 1 as a wide 16:9 frame of the same film",
   then place everything again: right of centre, lower left quarter simple.
4. Put them all on one sheet at thumbnail size. Same face? Same colours? Does each still say its
   sentence without the words? Is the text area free in both shapes?

If a safety filter stops a picture, make the scene milder. Don't reword it to slip through.

## Clips

One clip per passage: `start_image` = key frame k, `end_image` = key frame k + 1. About 5 seconds.
The prompt has three blocks:

```
SOUND. No music of any kind. Only effects: <two or three>. Nobody speaks.

ONE SHOT, no cuts: a 5-second shot with one continuous camera move. The first frame comes
alive. 0-1.2s: <what is still happening>. 1.2-2.4s: <the door: what fills the whole frame>.
2.4-5s: <what we find behind it, and how it settles>. It ends exactly on the last frame.
Nothing else happens: <what must stay still>.

LOOK. <the look paragraph>. Fast moves are smears. Hair and cloth always moving. No text.
```

What makes the difference:

- **Times.** Without them the model spends four seconds on the first idea and jumps at the end.
- **The door fills the whole frame.** Brown skin of a bean, white foam, solid black. The change of
  place happens there, and nobody sees it.
- **Settle early.** Ask for the last pose by second 4. The page rests there while people read.
- **Name again who is behind the door.** "The grinder" came back as a harmless kitchen grinder;
  "the grinder monster of the last frame, tall as a house, red eyes" came back as itself.
- **Describe surfaces that come close.** A black knob filling the frame grew fur until the prompt
  said "a perfectly smooth polished black ball with one clean outline".
- **Say what does not happen.** The model fills silence with extra people and extra swings.

## Drafts, then finals

- Draft everything at the lowest resolution first. A draft costs well under half of a final.
- Sheet of three frames a second: `ffmpeg -i clip.mp4 -vf "fps=3,scale=220:-1,tile=8x2" -frames:v 1 sheet.jpg`
- Judge: same character in every frame, no cut, door closed, last frame equals the key frame,
  nothing broken in a frame where somebody might stop.
- Redo only the clips that fail, and change only the sentence that failed.
- Make the final **from the draft**, when the model allows it, so the approved motion stays.
- Write down every job id, cost and prompt. They are the guide, the credits page and the way back.

## Budget to tell the user first

Count: sheets + 2 × scenes pictures, 2 × passages × seconds of drafts, a quarter more for
retakes, 2 × passages × seconds of finals. Get each price from the connector, show one total, and
stop at it.

---

Part of Ghost Scroll by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
