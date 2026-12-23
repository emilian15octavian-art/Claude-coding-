/** [data-send-pic="/path"]: opens the phone's share menu with the picture itself (WhatsApp, Messages…); elsewhere it downloads it. */
document.querySelectorAll<HTMLElement>('[data-send-pic]').forEach((b) => b.addEventListener('click', async () => {
  const url = b.dataset.sendPic!, name = `bleedingdebts316-${url.split('/').pop()}`;
  const save = () => { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); };
  try {
    if (!navigator.canShare) { save(); return; }
    const blob = await (await fetch(url)).blob(), file = new File([blob], name, { type: blob.type });
    if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file] }); else save();
  } catch (e) { if ((e as Error).name !== 'AbortError') save(); /* AbortError: the visitor closed the share menu */ }
}));
export {};
