/** Opens the phone's share menu with the picture itself (WhatsApp, Messages…); elsewhere it downloads it. */
export const sendPicture = async (blob: Blob, name: string) => {
  const file = new File([blob], name, { type: blob.type });
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }); else save();
  } catch (e) { if ((e as Error).name !== 'AbortError') save(); /* AbortError: the visitor closed the share menu */ }
};
/** [data-send-pic="/path"] */
document.querySelectorAll<HTMLElement>('[data-send-pic]').forEach((b) => b.addEventListener('click', async () => {
  const url = b.dataset.sendPic!;
  try { await sendPicture(await (await fetch(url)).blob(), `bleedingdebts316-${url.split('/').pop()}`); } catch { location.href = url; }
}));
