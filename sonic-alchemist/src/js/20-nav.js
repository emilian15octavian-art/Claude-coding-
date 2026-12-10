/* =====================================================================
   CHAPTER NAVIGATION
   ===================================================================== */
function showChapter(n, noScroll) {
  n = clamp(+n || 1, 1, 8);
  S.chapter = n;
  document.querySelectorAll('section.chapter').forEach((s) => s.classList.toggle('active', s.id === 'ch' + n));
  document.querySelectorAll('#chapNav button').forEach((b) => b.setAttribute('aria-selected', String(+b.dataset.ch === n)));
  const btn = document.querySelector('#chapNav button[data-ch="' + n + '"]');
  if (btn && btn.scrollIntoView) btn.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (!noScroll) window.scrollTo({ top: 0 });
  if (n === 8) renderCurriculum();
  if (n === 7) renderSongMap();
  save();
}
