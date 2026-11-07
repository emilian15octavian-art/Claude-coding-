// Fan wall admin: post messages, photos, videos (with a simple editor) and reel links; delete posts
// and comments; site health; to-do list. The key is the ADMIN_KEY secret set in Cloudflare; it is only
// kept on this device if "Remember" is ticked.
(() => {
  const $ = (id) => document.getElementById(id);
  let key = '';
  try { key = localStorage.getItem('bd316-admin') || ''; } catch { key = ''; }
  const api = (path, opts = {}) => fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, ...(opts.headers || {}) } });
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const MAX_VIDEO = 24 * 1024 * 1024;
  const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

  // ---------- posts list ----------
  const load = async () => {
    const d = await (await api('/api/wall/admin/list', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    const box = $('posts');
    box.replaceChildren();
    if (!d.posts?.length) { box.append(el('p', 'No posts yet.', 'muted')); return; }
    for (const p of d.posts) {
      const card = el('article', null, 'post');
      const meta = el('small', new Date(p.date).toLocaleString(), 'muted');
      card.append(meta);
      const tags = el('div');
      if (p.onWall) tags.append(el('span', 'Fan wall', 'tag'));
      if (p.onVideos) tags.append(el('span', 'Videos page', 'tag'));
      if (p.embed) tags.append(el('span', `${p.embed.service} link`, 'tag'));
      if (p.video) tags.append(el('span', 'Video', 'tag'));
      card.append(tags);
      if (p.text) card.append(el('p', p.text));
      if (p.image) { const i = el('img'); i.src = p.image; i.alt = ''; card.append(i); }
      if (p.video) { const v = el('video'); v.src = p.video.src; v.controls = true; v.playsInline = true; v.preload = 'metadata'; card.append(v); }
      if (p.embed) { const a = el('a', `Open on ${p.embed.service}`); a.href = p.embed.url; a.target = '_blank'; a.rel = 'noopener'; card.append(a); }
      card.append(el('p', Object.entries(p.reactions).map(([e, n]) => `${e} ${n}`).join('   '), 'muted'));
      for (const c of p.comments) {
        const row = el('div', null, 'comment');
        row.append(el('span', `${c.name}: ${c.text}`));
        const del = el('button', 'Delete', 'ghost');
        del.type = 'button';
        del.addEventListener('click', async () => { if (confirm('Delete this comment?')) { await api(`/api/wall/admin/comment/${p.id}/${c.id}`, { method: 'DELETE' }); load(); } });
        row.append(del);
        card.append(row);
      }
      const delPost = el('button', 'Delete post', 'ghost');
      delPost.type = 'button';
      delPost.addEventListener('click', async () => { if (confirm('Delete this post and its comments?')) { await api(`/api/wall/admin/post/${p.id}`, { method: 'DELETE' }); load(); } });
      card.append(delPost);
      box.append(card);
    }
  };

  // ---------- site health ----------
  const showReport = (r, history = [], stats = null) => {
    const box = $('health');
    box.replaceChildren();
    if (!r) { box.append(el('p', 'No check has run yet. Tap "Run check now".', 'muted')); return; }
    const icon = { ok: '✅ All good', warnings: '🟡 Small things to look at', problems: '🔴 Something needs fixing' }[r.status] || r.status;
    box.append(el('p', icon), el('small', `Checked ${new Date(r.date).toLocaleString()}`, 'muted'));
    const ul = el('ul');
    [['Pages', r.pages], ['Profile links', r.links], ['Fan wall', r.wall], ['Mr. D.O.M.', r.dom], ['Photos', r.photos],
      ['Last build', r.builtAt ? new Date(r.builtAt).toLocaleString() : 'unknown']].forEach(([k, v]) => ul.append(el('li', `${k}: ${v ?? '—'}`)));
    if (stats) ul.append(el('li', `Comments this week: ${stats.comments} (blocked by Mr. D.O.M.: ${stats.blocked})`));
    if (r.lastWeek) ul.append(el('li', `Last week: ${r.lastWeek.comments} comments, ${r.lastWeek.blocked} blocked`));
    box.append(ul);
    for (const p of r.problems || []) box.append(el('p', `🔴 ${p}`));
    for (const w of r.warnings || []) box.append(el('p', `🟡 ${w}`, 'muted'));
    if (history.length > 1) box.append(el('small', `Last weeks: ${history.map((h) => ({ ok: '✅', warnings: '🟡', problems: '🔴' }[h.status] || '?')).join(' ')}`, 'muted'));
  };
  const loadReport = async () => {
    const d = await (await api('/api/wall/admin/report', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    showReport(d.report, d.history, d.stats);
  };
  $('run-check').addEventListener('click', async () => {
    $('check-msg').textContent = 'Checking… (about 20 seconds)';
    const r = await api('/api/wall/admin/report', { method: 'POST', body: JSON.stringify({ run: true }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { $('check-msg').textContent = ''; showReport(d.report); } else $('check-msg').textContent = d.error || 'Could not run the check.';
  });

  // ---------- to-do ----------
  const loadTodo = async () => {
    const d = await (await api('/api/wall/admin/todo', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    $('todo-kofi').checked = !!d.todo?.kofi;
  };
  $('todo-kofi').addEventListener('change', () => api('/api/wall/admin/todo', { method: 'POST', body: JSON.stringify({ key: 'kofi', done: $('todo-kofi').checked }) }));

  // ---------- login ----------
  const enter = async () => {
    const r = await api('/api/wall/admin/check', { method: 'POST', body: '{}' });
    if (r.ok) {
      $('login').hidden = true; $('panel').hidden = false;
      try { if ($('remember').checked) localStorage.setItem('bd316-admin', key); } catch { /* private mode */ }
      load(); loadReport(); loadTodo();
    } else {
      const d = await r.json().catch(() => ({}));
      $('login-msg').textContent = d.error || 'Could not log in.';
    }
  };
  $('enter').addEventListener('click', () => { key = $('key').value.trim(); enter(); });
  if (key) enter();

  // ---------- tabs ----------
  let tab = 'none';
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    document.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    if (tab === 'video' || tab === 'link') $('on-videos').checked = true;
  }));

  // ---------- photo: resized in the browser to max 1600 px JPEG (fast, small, no EXIF location) ----------
  let photo = null;
  $('photo').addEventListener('change', async () => {
    const f = $('photo').files[0];
    if (!f) { photo = null; $('preview').hidden = true; return; }
    const bmp = await createImageBitmap(f);
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    photo = c.toDataURL('image/jpeg', 0.82);
    $('preview').src = photo; $('preview').hidden = false;
  });

  // ---------- video editor (trim, crop to a format, caption, logo, mute, quality) ----------
  const vsrc = $('vsrc');
  let vfile = null; let edited = null; let editedVertical = false; let audio = null; let logoImg = null;
  const fmt = (t) => `${t.toFixed(1)} s`;
  const pickType = () => ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));

  // White band logo for the watermark (the site logo is an SVG <symbol>)
  fetch('/logo.svg').then((r) => r.text()).then((svg) => {
    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 1224 616';
    const inner = svg.replace(/^[\s\S]*?<symbol[^>]*>/, '').replace(/<\/symbol>[\s\S]*$/, '').replace(/currentColor/g, '#fff');
    const img = new Image();
    img.onload = () => { logoImg = img; };
    img.src = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`], { type: 'image/svg+xml' }));
  }).catch(() => {});

  $('vfile').addEventListener('change', () => {
    vfile = $('vfile').files[0] || null; edited = null; $('v-result').hidden = true; $('v-msg').textContent = '';
    if (!vfile) { $('editor').hidden = true; return; }
    vsrc.src = URL.createObjectURL(vfile);
    $('editor').hidden = false;
    $('v-msg').textContent = `${vfile.name} · ${mb(vfile.size)}${vfile.size > MAX_VIDEO ? ' · too big to post as it is: tap "Apply edits" (shorter or "Small file")' : ''}`;
  });
  vsrc.addEventListener('loadedmetadata', () => {
    const d = Math.floor(vsrc.duration * 10) / 10 || 0;
    for (const id of ['v-start', 'v-end']) $(id).max = String(d);
    $('v-start').value = '0'; $('v-end').value = String(Math.min(d, 90));
    $('o-start').textContent = fmt(0); $('o-end').textContent = fmt(Number($('v-end').value));
  });
  $('v-start').addEventListener('input', () => {
    if (Number($('v-start').value) > Number($('v-end').value) - 0.5) $('v-start').value = String(Math.max(0, Number($('v-end').value) - 0.5));
    $('o-start').textContent = fmt(Number($('v-start').value)); vsrc.currentTime = Number($('v-start').value);
  });
  $('v-end').addEventListener('input', () => {
    if (Number($('v-end').value) < Number($('v-start').value) + 0.5) $('v-end').value = String(Number($('v-start').value) + 0.5);
    $('o-end').textContent = fmt(Number($('v-end').value)); vsrc.currentTime = Number($('v-end').value);
  });
  $('v-pos').addEventListener('input', () => { const v = Number($('v-pos').value); $('o-pos').textContent = v === 50 ? 'centre' : v < 50 ? 'left / top' : 'right / bottom'; });

  // Output size and the part of the source frame to keep
  const layout = () => {
    const sw = vsrc.videoWidth, sh = vsrc.videoHeight;
    const f = $('v-format').value;
    const ratio = f === 'original' ? sw / sh : { '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9 }[f];
    let cw = sw, ch = sh;
    if (sw / sh > ratio) cw = sh * ratio; else ch = sw / ratio;
    const pos = Number($('v-pos').value) / 100;
    const cx = (sw - cw) * pos, cy = (sh - ch) * pos;
    const long = 1280; // longest side of the output
    const scale = Math.min(1, long / Math.max(cw, ch));
    const ow = Math.round(cw * scale / 2) * 2, oh = Math.round(ch * scale / 2) * 2;
    return { cx, cy, cw, ch, ow, oh };
  };

  $('v-render').addEventListener('click', async () => {
    const type = pickType();
    if (!type) { $('v-msg').textContent = 'This browser cannot edit videos. Use Chrome or Safari (up to date).'; return; }
    if (!vsrc.videoWidth) { $('v-msg').textContent = 'The video is still loading…'; return; }
    const start = Number($('v-start').value), end = Number($('v-end').value);
    const L = layout();
    const canvas = $('vcanvas'); canvas.width = L.ow; canvas.height = L.oh;
    const ctx = canvas.getContext('2d');
    const caption = $('v-caption').value.trim();
    const stream = canvas.captureStream(30);
    if (!$('v-mute').checked) {
      try {
        if (!audio) { const ac = new AudioContext(); audio = { ac, dest: ac.createMediaStreamDestination() }; ac.createMediaElementSource(vsrc).connect(audio.dest); }
        await audio.ac.resume();
        audio.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch { /* no audio track available: video only */ }
    }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Number($('v-quality').value), audioBitsPerSecond: 128000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });

    const draw = () => {
      ctx.drawImage(vsrc, L.cx, L.cy, L.cw, L.ch, 0, 0, L.ow, L.oh);
      if (logoImg && $('v-logo').checked) {
        const w = L.ow * 0.22, h = w * (logoImg.naturalHeight || 616) / (logoImg.naturalWidth || 1224);
        ctx.globalAlpha = 0.85; ctx.drawImage(logoImg, L.ow - w - L.ow * 0.04, L.oh * 0.03, w, h); ctx.globalAlpha = 1;
      }
      if (caption) {
        const size = Math.round(Math.min(L.ow, L.oh) * 0.065);
        ctx.font = `800 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.lineWidth = Math.max(2, size / 7); ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = '#fff';
        const y = L.oh - L.oh * (L.oh > L.ow ? 0.2 : 0.08); // reels: above the Instagram/TikTok buttons
        ctx.strokeText(caption, L.ow / 2, y, L.ow * 0.9); ctx.fillText(caption, L.ow / 2, y, L.ow * 0.9);
      }
    };
    $('v-render').disabled = true; $('v-progress').hidden = false; $('v-progress').value = 0;
    $('v-msg').textContent = 'Applying edits… keep this page open.';
    vsrc.pause(); vsrc.muted = false; vsrc.controls = false;
    vsrc.currentTime = start;
    await new Promise((r) => vsrc.addEventListener('seeked', r, { once: true }));
    draw();
    rec.start(1000);
    await vsrc.play();
    await new Promise((resolve) => {
      const tick = () => {
        draw();
        $('v-progress').value = Math.min(1, (vsrc.currentTime - start) / (end - start));
        if (vsrc.currentTime >= end || vsrc.ended) { vsrc.pause(); resolve(); return; }
        if (vsrc.requestVideoFrameCallback) vsrc.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
      };
      tick();
    });
    rec.stop(); await done;
    vsrc.controls = true;
    edited = new Blob(chunks, { type: type.split(';')[0] });
    editedVertical = L.oh > L.ow;
    const url = URL.createObjectURL(edited);
    $('vout').src = url;
    $('v-download').href = url;
    $('v-download').download = `bleedingdebts316-${Date.now()}.${edited.type === 'video/mp4' ? 'mp4' : 'webm'}`;
    $('v-result').hidden = false; $('v-progress').hidden = true; $('v-render').disabled = false;
    $('v-msg').textContent = `Done: ${mb(edited.size)}${edited.size > MAX_VIDEO ? ' · still over 24 MB: make it shorter or pick "Small file"' : ' · ready to post'}${edited.type === 'video/webm' ? ' · WebM: for Instagram, Safari on iPhone saves MP4' : ''}`;
  });

  // ---------- post ----------
  const msg = (t) => { $('post-msg').textContent = t; };
  $('post').addEventListener('click', async () => {
    const text = $('text').value.trim();
    const body = { text, onWall: $('on-wall').checked, onVideos: $('on-videos').checked };
    let video = null;
    if (tab === 'photo') { if (!photo) return msg('Choose a photo first.'); body.image = photo; }
    if (tab === 'link') { const l = $('link').value.trim(); if (!l) return msg('Paste the link to the reel or video first.'); body.link = l; }
    if (tab === 'video') {
      video = edited || vfile;
      if (!video) return msg('Choose a video first.');
      if (video.size > MAX_VIDEO) return msg(`The video is ${mb(video.size)}; the limit is 24 MB. Tap "Apply edits" with a shorter clip or "Small file".`);
      const t = (video.type || '').split(';')[0];
      if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(t)) return msg('Use an MP4, MOV or WebM video (or tap "Apply edits" first).');
      body.hasVideo = true;
      body.vertical = edited ? editedVertical : vsrc.videoHeight > vsrc.videoWidth;
    }
    if (!text && tab === 'none') return msg('Write something first.');
    if (!body.onWall && !body.onVideos) return msg('Choose where to show it (fan wall and/or Videos page).');
    if (body.onVideos && !body.link && !video) body.onVideos = false; // the Videos page only lists videos and reels
    $('post').disabled = true; msg('Posting…');
    try {
      const r = await api('/api/wall/admin/post', { method: 'POST', body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not post.');
      if (video) {
        msg(`Uploading the video (${mb(video.size)})…`);
        $('post-progress').hidden = false; $('post-progress').removeAttribute('value');
        const up = await fetch(`/api/wall/admin/media/${d.post.id}`, { method: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': (video.type || 'video/mp4').split(';')[0] }, body: video });
        $('post-progress').hidden = true;
        if (!up.ok) {
          const e = await up.json().catch(() => ({}));
          await api(`/api/wall/admin/post/${d.post.id}`, { method: 'DELETE' });
          throw new Error(e.error || 'The video upload failed. Try again.');
        }
      }
      msg('Posted ✅');
      $('text').value = ''; $('photo').value = ''; photo = null; $('preview').hidden = true; $('link').value = '';
      $('vfile').value = ''; vfile = null; edited = null; $('editor').hidden = true;
      load();
    } catch (e) { msg(String(e.message || e)); }
    $('post').disabled = false;
  });
})();
