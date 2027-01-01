# Fireshare: our own video library on the PC

Every video or photo gets its own page and link, and the original plays back untouched.
Source: https://github.com/fireshare-app/fireshare (GPL-3.0). Pinned to 1.10.2, the small version.

## Start it (Windows, Mac, Linux)
1. Install Docker Desktop from https://www.docker.com/products/docker-desktop/ and open it. Free for personal use and small companies.
2. In this repository's folder, open a terminal and type `node scripts/fireshare/fireshare.mjs start`.
3. Open http://127.0.0.1:8317. The name is `dip`; the password is in `Fireshare/password.txt` in your home folder.
4. Put videos in `Fireshare/videos`. Stop with `node scripts/fireshare/fireshare.mjs stop`; files stay.

## Know this first
- It works on that computer only. Links do not open for other people.
- Opening it to the internet is a separate decision: ask DIP first. It would need the newest version (only that one gets security fixes), HTTPS and two-step login.
- "Private" means unlisted: in our test a private video still opened for anyone who had its link.
- To send a file to somebody today, use a Drive link (skill `big-files`).
- Live streaming and voice rooms are switched off.
