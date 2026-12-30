# Originality check

The studio works from references, so before anything goes public it has to show that it
learned from them and didn't copy them. Run this in Phase 5, before the cold evaluator, and
again on any page redesigned late. It takes one agent
(brief in [agent-briefs.md](agent-briefs.md)).

It finds overlaps. It does not decide what is legal, so never write that something is
"plagiarism" or "cleared". When a name, logo or licence is in doubt, the user decides.

## 1. List what the studio looked at

Everything in `studio/references/` with its `CREDITS.md`, the mood-board picks, links the
user sent, and any site studied for technique. If a reference is missing, say so in the
report. A reference nobody could open is "not checked", never "fine".

## 2. Compare the shipped build with it

| Look at | A problem | Not a problem |
|---|---|---|
| Words | A sentence, slogan or unusual label from a reference | "Sign in", "Learn more" |
| Names and marks | Another company's name, logo or people, also in alt text and page titles | A competitor named in the research notes |
| Numbers | The same odd price, count or statistic | Round numbers |
| Pictures | The same file or crop, or its composition redrawn in new colours | A similar palette or grain |
| Fonts, icons, sound | No known licence or source | An open licence, noted in the credits |
| Layout and motion | Several distinctive choices together: the same unusual hero, section order and transition | A grid, a sticky header, a fade |

Check the rendered page and the code. Search the build for every reference's brand name.
Placeholder assets often survive under a new file name, so open the images too.

## 3. Report each overlap with two pieces of evidence

Where it is in our build, and where it is in the reference. Then one level:

- **Stop** - their file, code, name or text is in the build. Replace it before release.
- **Redo** - several of their distinctive choices survive together. Redesign that section.
- **Note** - same family, different work. Record it and move on.

The fix replaces the thing. Changing the colour of a copied composition leaves it copied.

## 4. Pass it on

Tell the user the result in one line, including what could not be checked. Keep the asset
list (file, source, licence) for the credits in the public README.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
