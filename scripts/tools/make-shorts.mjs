// Scripted reels (DIP, 23 Dec 2026): faceless, funny, made only from the band's own art, videos, songs and sound bank.
// Series: Monkey news · Quiet / LOUD · What it means · Useful heavy · Guess. Scripts: tools/shorts/scripts.mjs
//   node scripts/tools/make-shorts.mjs --videos <folder with the 4 music videos> [--only b1,a2] [--draft]
// Writes public/reels/<id>.mp4 + poster, and the entry (with its own caption and series) in src/lib/reels.json.
// Every frame is drawn in Chromium from the time alone, so a reel is the same on every run.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { SHORTS } from '../../tools/shorts/scripts.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; };
const videos = arg('videos'), only = arg('only')?.split(','), draft = process.argv.includes('--draft');
const FPS = draft ? 10 : 30, out = draft ? path.join(root, 'reports/drafts') : path.join(root, 'public/reels'); fs.mkdirSync(out, { recursive: true });
const b64 = (f, m) => `data:${m};base64,${fs.readFileSync(path.join(root, f)).toString('base64')}`;
const F = 'node_modules/@fontsource-variable/', D = 'sofia-sans-extra-condensed';
const face = (n, f) => `@font-face{font-family:${n};font-weight:1 1000;src:url(${b64(f, 'font/woff2')})}`;
const dom = fs.readFileSync(path.join(root, 'public/play/dom-full.svg'), 'utf8').replace(/width="480" height="800"/, '');
const logo = fs.readFileSync(path.join(root, 'public/logo.svg'), 'utf8').match(/<symbol[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/);
const src = fs.readFileSync(path.join(root, 'src/pages/comics/[panel].jpg.ts'), 'utf8'), at = src.indexOf('const catSvg');
const cat = new Function(`${src.slice(at, src.indexOf('const rushArt')).replace('(mood: string)', '(mood)').replace('const eyes: Record<string, string>', 'const eyes')}; return catSvg;`)();
const css = `${face('D', `${F}${D}/files/${D}-latin-wght-normal.woff2`)}${face('N', `${F}nunito/files/nunito-latin-wght-normal.woff2`)}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;overflow:hidden;background:#0b0a0a;color:#f4f0ea;font:800 54px/1.2 N}
.b{position:absolute;inset:0;overflow:hidden}.d{font-family:D;font-weight:900;line-height:.9;letter-spacing:-.015em}
.t{position:absolute;left:80px;right:150px;top:300px}.t .w{display:inline-block;white-space:pre}
.paper{background:#efe9dd;color:#0b0a0a}.night{background:#0d1626;color:#c9d6ef}.gold{background:#f2b62b;color:#0b0a0a}.stop{background:#d8232a;color:#fff}.ink{background:#0b0a0a}
.vid{position:absolute;inset:-4%;width:108%;height:108%;object-fit:cover}.shade{position:absolute;inset:0;background:linear-gradient(to top,rgb(11 10 10/.75),rgb(11 10 10/0) 55%,rgb(11 10 10/.45))}
.lyric{position:absolute;left:70px;right:140px;bottom:370px;font-size:210px;text-wrap:balance;text-shadow:0 6px 40px rgb(0 0 0/.6)}
.news{background:radial-gradient(circle at 50% 34%,#c42a30,#5c0f14 68%,#2a0709)}.news .dm{position:absolute;left:50%;top:330px;width:640px}.news .dm svg{width:100%;display:block}
.news .bar{position:absolute;left:0;right:0;top:1130px;bottom:0;background:#141211;border-top:12px solid #f4f0ea}.kick{position:absolute;left:70px;top:1090px;background:#f4f0ea;color:#0b0a0a;padding:.15em .5em;font-size:44px;font-weight:1000}
.head{position:absolute;left:70px;right:150px;top:1200px;font-size:150px;text-wrap:balance}.tick{position:absolute;left:0;top:225px;width:100%;white-space:nowrap;font-size:0;color:#ffd9a0}
.live{position:absolute;left:70px;top:270px;background:#0b0a0a;padding:.2em .6em;font-size:40px}.mark{position:absolute;right:150px;top:270px;width:200px;fill:#f4f0ea}
.opt{border:7px solid #f4f0ea;padding:26px 36px;margin-top:26px;font-size:112px;background:rgb(11 10 10/.72)}.opt.on{background:#3df0c0;color:#0b0a0a;border-color:#3df0c0}
.chat{background:#efe9dd;color:#0b0a0a}.chat .top{position:absolute;left:0;right:0;top:230px;padding:26px 70px;display:flex;align-items:center;gap:30px;border-bottom:4px solid #0b0a0a22;font-size:56px;font-weight:1000}.chat .top i{width:104px;height:104px;border-radius:50%;background:#0b0a0a;color:#efe9dd;display:grid;place-items:center;font-style:normal}.chat .top small{display:block;font-size:36px;opacity:.6}
.msg{position:absolute;max-width:800px;padding:38px 48px;border-radius:56px;font-size:88px;font-weight:900;line-height:1.12;transform-origin:0 100%}.msg.in{left:60px;background:#fff;border-bottom-left-radius:12px}.msg.me{right:130px;background:#0b0a0a;color:#fff;border-bottom-right-radius:12px;transform-origin:100% 100%}
.msg.big{font-size:132px;max-width:890px;padding:50px 60px}.note.big span{font-size:112px;line-height:1.08}.note.big b{font-size:52px}.total{background:#d8232a;color:#fff;font-size:180px;padding:26px 40px;margin-top:40px;display:inline-block}.lock{background:linear-gradient(#0a1020,#1b2744)}.lock .clock{position:absolute;left:0;right:0;top:330px;text-align:center;font-size:400px;color:#dbe6ff}.lock .day{position:absolute;left:0;right:0;top:270px;text-align:center;font-size:48px;color:#9fb0d6}.note{position:absolute;left:60px;right:60px;background:rgb(219 230 255/.16);border-radius:48px;padding:38px 46px;color:#eef3ff}.note b{display:block;font-size:42px;opacity:.75}.note span{font-size:78px;font-weight:900;line-height:1.15}
.num{position:absolute;left:70px;top:250px;font-size:420px;color:#3df0c0}.dim{position:absolute;inset:0;background:rgb(11 10 10/.62)}.bill{display:flex;justify-content:space-between;border-bottom:6px dashed #0b0a0a;padding:22px 0;font-size:104px}.small{font-size:58px;font-weight:800;opacity:.75;margin-bottom:26px}`;
const page$ = `<html><style>${css}</style><body></body><script>
const ease=(x)=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
const words=(s,k,p=0)=>s.split('\\n').map((l)=>l.split(' ').map((w)=>{const e=ease((k-p*1)/.16);p+=.055;return '<span class="w" style="opacity:'+Math.min(1,e*1.6)+';transform:translateY('+(1-e)*36+'px)">'+w+' </span>'}).join('')).join('<br>');
const cx=document.createElement('canvas').getContext('2d'); // written line breaks are kept: the size gives way, never the line
const fit=(t,size,force)=>{if(!t.includes('\\n')&&!force)return size;cx.font='900 100px D';return Math.min(size,Math.floor(845/Math.max(...t.split('\\n').map((l)=>cx.measureText(l).width))*100))};
window.draw=(b,k,t,A)=>{ // b beat, k seconds into it, t seconds into the reel
 let h=''; const z=1+k*(b.zoom??.02), shake=(b.hit&&k<.35)?(1-k/.35)*22:0, sx=Math.sin(t*71)*shake, sy=Math.cos(t*83)*shake;
 if(b.kind==='card')h='<div class="b '+b.bg+'"><div class="t" style="top:'+(b.top??520)+'px">'+(b.small?'<p class="small" style="font-size:'+(b.ssize??58)+'px">'+b.small+'</p>':'')+'<p class="d" style="font-size:'+fit(b.text,b.size??190)+'px">'+words(b.text,k+(b.first?.9:.1))+'</p>'+(b.cat?'<div style="width:520px;margin:60px auto 0;transform:rotate('+Math.sin(t*3)*3+'deg)">'+A.cat[b.cat]+'</div>':'')+(b.bills?b.bills.map((x,i)=>{const e=ease((k-i*(b.step??.3))/.12);return '<div class="bill d" style="opacity:'+e+';transform:translateX('+(1-e)*90+'px)"><span>'+x[0]+'</span><span>'+x[1]+'</span></div>'}).join(''):'')+(b.total?(()=>{const e=ease((k-(b.bills.length*b.step+.15))/.15);return '<p class="total d" style="opacity:'+e+';transform:scale('+(1.5-.5*e)+') rotate(-3deg)">'+b.total+'</p>'})():'')+'</div></div>';
 if(b.kind==='chat'){h='<div class="b chat"><div class="top"><i>'+b.who[0]+'</i><div>'+b.who+'<small>'+(b.status??'online')+'</small></div></div>'+b.msgs.map((m)=>{const e=ease((k-(m.at??0)+(m.old?9:0))/.14);return '<div class="msg '+(m.me?'me':'in')+(m.big?' big':'')+'" style="top:'+m.y+'px;opacity:'+Math.min(1,e*2)+';transform:scale('+(.7+.3*e)+')">'+m.t+'</div>'}).join('')+'</div>'}
 if(b.kind==='lock'){h='<div class="b lock"><p class="day">'+b.day+'</p><p class="clock d">'+b.clock+'</p>'+(b.notes??[]).map((m)=>{const e=ease((k-(m.at??0)+(m.old?9:0))/.18);return '<div class="note'+(m.big?' big':'')+'" style="top:'+m.y+'px;opacity:'+e+';transform:translateY('+(1-e)*-60+'px)"><b>'+m.from+'</b><span>'+m.t+'</span></div>'}).join('')+'</div>'}
 if(b.kind==='news'){const lean=b.still?0:Math.sin(t*2.2)*1.6,up=b.zoomface?1+Math.min(1,k/1.2)*.45:1;h='<div class="b news"><div class="dm" style="transform:translate(-50%,'+(b.still?0:Math.abs(Math.sin(t*5))*-10)+'px) rotate('+lean+'deg) scale('+up+');transform-origin:50% 25%">'+(b.sad?A.sad:A.dom.replace('class="mouth"','class="mouth" style="transform-origin:32px 42px;transform:scaleY('+(k<1.1&&!b.still?.55+.6*Math.abs(Math.sin(t*17)):1)+')"'))+'</div><div class="bar"></div><p class="kick">'+(b.kick??'MONKEY NEWS')+'</p><p class="head d" style="font-size:'+fit(b.text,b.size??150)+'px">'+words(b.text,k+(b.first?.9:.1))+'</p><p class="tick" style="transform:translateX('+(200-t*170)+'px)">'+A.tick+'</p><p class="live d"><span style="color:#ff5a5f;opacity:'+(Math.floor(t*1.6)%2?1:.35)+'">●</span> LIVE</p><svg class="mark" viewBox="'+A.logo[0]+'">'+A.logo[1]+'</svg></div>'}
 if(b.kind==='video')h='<div class="b ink"><img class="vid" src="'+A.frame+'" style="transform:translate('+sx+'px,'+sy+'px) scale('+(z+(b.punch??[]).filter((p)=>p<=k).length*.07)+')"><div class="shade"></div>'+(b.dim?'<div class="dim"></div>':'')+(b.num?'<p class="num d">'+b.num+'</p>':'')+(b.lyric?'<p class="lyric d" style="font-size:'+(b.size??210)+'px">'+words((b.lyric.filter((l)=>l[0]<=k).at(-1)??[0,''])[1],k-(b.lyric.filter((l)=>l[0]<=k).at(-1)??[0])[0]+.05)+'</p>':'')+(b.text?'<div class="t" style="top:'+(b.top??330)+'px"><p class="d" style="font-size:'+fit(b.text,b.tsize??b.size??180,b.options)+'px;text-shadow:0 6px 40px rgb(0 0 0/.7)">'+words(b.text,k+(b.first||b.steady?.9:.1))+'</p></div>':'')+(b.options?'<div class="t" style="top:'+(b.otop??600)+'px">'+b.options.map((o,i)=>{const e=ease((k-i*.18+(b.steady?9:0))/.15);return '<p class="opt d'+(b.right===i?' on':'')+'" style="opacity:'+e+'">'+o+'</p>'}).join('')+(b.count?'<p class="d" style="font-size:260px;margin-top:40px;transform:scale('+(1.25-ease((k%1)/.3)*.25)+');transform-origin:0 50%">'+Math.max(1,b.count-Math.floor(k))+'</p>':'')+'</div>':'')+'</div>';
 document.body.innerHTML=h; const im=document.querySelector('.vid'); return im?im.decode():0;}
</script></html>`;
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const VID = { k: 'killer-maze', c: 'cornucopium', g: 'gray-gatz-be', i: 'insurrexion-mania' };
const sfx = (n) => path.join(root, `public/admin/banks/sfx/${n}.mp3`);
async function make(s) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'short-')), beats = []; let t = 0;
  for (const b of s.beats) { beats.push({ ...b, at: t }); t += b.for; } const total = t;
  for (const [i, b] of beats.entries()) if (b.kind === 'video') { // the lower strip with the video's own small subtitles is cropped away
    const w = Math.round(950 * 9 / 16); execFileSync('ffmpeg', ['-v', 'error', '-ss', String(b.ss), '-t', String(b.freeze ? 0.1 : b.for + 0.1), '-i', path.join(videos, `${VID[b.v]}.mp4`), '-vf', `fps=${FPS},crop=${w}:950:${Math.round((1350 - w) * (b.x ?? 0.5))}:0,scale=1080:1920:flags=lanczos,eq=gamma=${b.gamma ?? 1.25}:contrast=1.08:saturation=1.15,unsharp=5:5:0.6`, '-q:v', '3', path.join(tmp, `v${i}-%04d.jpg`)]);
  }
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } }); await page.setContent(page$); await page.evaluate(() => document.fonts.ready);
  const sad = dom.replace(/<g class="mouth">[\s\S]*?<\/g>/, '<g class="mouth"><path d="M24 47 Q32 40 40 47" stroke="#3a1d12" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>'); if (sad === dom) throw new Error('The monkey has no mouth to change: see public/play/dom-full.svg');
  const A = { dom, sad, cat: Object.fromEntries(['deadpan', 'smug', 'cry', 'shock', 'love'].map((m) => [m, cat(m)])), logo: [logo[1], logo[2]], tick: Array(4).fill(s.ticker ?? 'RUSH says “again” for the 38th time  ···  Weather: heavy  ···  Local neighbour now knows the riff  ···  ').join('') };
  await page.evaluate((x) => { window.A = x; }, A);
  const file = path.join(out, `${s.id}.mp4`), vf = path.join(tmp, 'v.mp4');
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '26' : '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), vf], { stdio: ['pipe', 'inherit', 'inherit'] });
  const N = Math.round(total * FPS);
  for (let n = 0; n < N; n++) {
    const now = n / FPS, i = beats.findLastIndex((b) => b.at <= now + 1e-6), b = beats[i], k = now - b.at;
    let frame = ''; if (b.kind === 'video') { const fs_ = fs.readdirSync(tmp).filter((f) => f.startsWith(`v${i}-`)).length, f = b.freeze ? 1 : Math.min(fs_, Math.floor(k * FPS + 1e-6) + 1); frame = `data:image/jpeg;base64,${fs.readFileSync(path.join(tmp, `v${i}-${String(f).padStart(4, '0')}.jpg`)).toString('base64')}`; }
    await page.evaluate(([b, k, t, frame]) => window.draw(b, k, t, { ...window.A, frame }), [b, k, now, frame]);
    const shot = await page.screenshot({ type: 'jpeg', quality: 93 }); if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r));
    if (n === Math.round((s.poster ?? 0.6) * FPS)) fs.writeFileSync(path.join(out, `${s.id}.jpg`), shot);
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await page.close();
  // sound: room tone, effects from the band's own sound bank, and the song straight from the video (so lips stay in sync)
  const ins = ['-f', 'lavfi', '-t', String(total), '-i', 'anoisesrc=color=brown:amplitude=0.02:r=44100'], fc = ['[0]lowpass=f=420,volume=2.2[a0]']; let c = 1;
  const add = (f, o) => { if (o.ss != null) ins.push('-ss', String(o.ss)); if (o.dur) ins.push('-t', String(o.dur)); ins.push('-i', f); const d = Math.round(o.at * 1000); fc.push(`[${c}]aresample=44100,aformat=channel_layouts=stereo${o.low ? `,lowpass=f=${o.low}` : ''},volume=${o.gain ?? 1}${o.dur ? `,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, o.dur - 0.06)}:d=0.06` : ''},adelay=${d}|${d}[a${c}]`); c++; };
  for (const b of beats) {
    if (b.kind === 'video' && !b.mute) add(path.join(videos, `${VID[b.v]}.mp4`), { ss: b.ss, dur: b.for, at: b.at, gain: b.gain ?? 1.15, low: b.low });
    for (const x of b.sound ?? []) add(x.v ? path.join(videos, `${VID[x.v]}.mp4`) : sfx(x.fx), { at: b.at + (x.at ?? 0), ss: x.ss, dur: x.v ? (x.dur ?? b.for) : x.dur, gain: x.gain ?? 0.7, low: x.low });
  }
  fc.push(`${Array.from({ length: c }, (_, i) => `[a${i}]`).join('')}amix=inputs=${c}:normalize=0:duration=first,alimiter=limit=0.95:level=false[o]`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...ins, '-i', vf, '-filter_complex', fc.join(';'), '-map', `${c}:v`, '-map', '[o]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(total), '-movflags', '+faststart', file]);
  // Instagram and TikTok level everything to about -14 LUFS: arrive there ourselves, so the loud part keeps its punch
  const lufs = Number(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/I:\s+(-?[\d.]+) LUFS/)?.[1] ?? -14);
  const lev = path.join(tmp, 'l.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'copy', '-af', `volume=${(-13.5 - lufs).toFixed(1)}dB,alimiter=limit=0.89:level=false`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', lev]); fs.copyFileSync(lev, file);
  fs.rmSync(tmp, { recursive: true, force: true });
  return { id: s.id, theme: s.series, series: s.series, url: `/reels/${s.id}.mp4`, seconds: +total.toFixed(1), from: [`/reels/${s.id}.jpg`], says: s.says, caption: s.caption };
}
const jobs = SHORTS.filter((s) => !only || only.includes(s.id)), done = [];
await Promise.all([1, 2, 3].map(async () => { while (jobs.length) { const s = jobs.shift(); const e = await make(s); done.push(e); console.log(`${s.id}  ${e.seconds}s  ${(fs.statSync(path.join(out, `${s.id}.mp4`)).size / 1e6).toFixed(1)} MB`); } }));
await browser.close();
if (!draft) { const f = path.join(root, 'src/lib/reels.json'), have = JSON.parse(fs.readFileSync(f, 'utf8')).filter((r) => !done.some((d) => d.id === r.id)); fs.writeFileSync(f, `${JSON.stringify([...have, ...done.sort((a, b) => a.id.localeCompare(b.id))], null, 2)}\n`); }
