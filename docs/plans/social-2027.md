# Social overhaul (DIP, 23 Dec 2026: "rethink it, full roadmap, at least 8 out of 10")

Source: 85 Instagram posts of 30 Nov to 22 Dec read through the API on 23 Dec, Metricool's own post list, the hive's Studio list.

## What was wrong (evidence, not guesses)
| # | Finding | Evidence | Fix |
|---|---|---|---|
| 1 | The hive cut its best format | median reach: reel 60 (hive reels 110), photo 20, carousel 15. The Learner scored likes ÷ reach, so tiny posts won and reels were called "weak" | Score = reach + weighted actions, sends count most; reels lead; median, not mean (`scorePost`, `weekVolume`) |
| 2 | The quality score measured nothing | 23 scored carousels: rank correlation with reach 0.02 (exam) and -0.03 (grade); a 100/100 post reached 9 | Scripted reels answer to hard rules only; the score no longer blocks them |
| 3 | The same reel again and again | one caption five times: reach 250, then 45, 16, 44, 24 | One use per reel in 30 days; new series |
| 4 | Metricool's limit wasted | about 20 posts a month; one Studio item cost up to 3; empty by the 4th or 5th | One hand-off for TikTok + Shorts + Threads, 18 a month, reels only (GROW-12) |
| 5 | Stories never went out | the Composio route dropped them | GROW-11; one story a day from the day's first reel |
| 6 | People leave at once | reels: 70 % skip, 4.7 s watched. Vague questions with a fire emoji: 73-100 %. Plain "who we are" or "how to": 40-54 % | First card says exactly what it is and works without sound |
| 7 | Nobody sends the posts | 6 sends in 28 days; the same five "send this to" lines everywhere | Each script starts from the person you would send it to |
| 8 | Profile leaks | bio link is two Facebook links glued together (2 website clicks in 28 days); it follows thousands of accounts; the band's name is not in the name field | Only DIP can change these |
| 9 | Too many posts | up to 11 a day from three sources | At most 3 a day in total, 3 hours apart (`freeSlots`) |

"Shadow ban": no evidence of one. Hive reels reached 86 to 138 people until 19 Dec, mostly not followers. Account Status in the app is the only real proof.

## The new shtick: four series people recognise
Monkey news · Quiet / LOUD · Useful heavy · Guess. ("What it means" waits for footage we surely own: a burning page in the Gray Gatz Be video seems to carry another site's text.) Faceless, 7 to 9 seconds, our own videos, art and sounds.
Scripts `tools/shorts/scripts.mjs`, maker `scripts/tools/make-shorts.mjs`. Made: 11. One goes out each evening, so they last 11 days; 5 new ones a week keep it going.

## Rules for every reel
First card in 1.5 s, silent · one idea · one ask · 3 to 5 hashtags · first caption line in words people search · lyrics word for word · jokes on us, never on faith · at most 3 flashes a second (checked) · text clear of the app's buttons.

## Scorecard (system, judged by the critic; reach is judged by the numbers)
Goal by 31 January 2027, median of the new reels: reach 250 · skip under 55 % · 7 s watched · 1 send per 100 reached. Review every Monday by series; a series under half the median after 5 reels is replaced.

## Slices
- [x] S1 score, plan, caps, captions (worker/bots.js, viral.js)
- [x] S2 stories, extra fields, one Metricool hand-off (site session)
- [x] S3 reel maker + first 11 reels (two independent critics: 6/10, then a median of 5.7 on a scale where 5 is a typical small account and 7 beats the niche; their fixes are in; not scored a third time)
- [ ] S4 DIP: bio link, name field, Account Status, Threads login; stop the second poster on the hour
- [ ] S5 weekly batch of 5 new reels from what the numbers say
- [ ] S6 TikTok direct (HC-0: DIP's developer app), YouTube the same way
- [ ] S7 replies: answer every comment within a day, 10 honest comments a day on other small metal bands' posts (DIP or RUSH, by hand)
- [ ] S8 collaborations: one split reel a month with a real band
