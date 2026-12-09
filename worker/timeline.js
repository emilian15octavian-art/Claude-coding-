// BD316 timeline v1: the one edit format shared by the admin Studio, the music-video cutter, prompt editing,
// VID-STORY and the Resolve exporter. A strict subset of OpenTimelineIO JSON; spec: docs/plans/timeline-schema.md.
// validate(doc) returns { ok, errors[] }. Every writer calls it before saving; nothing invalid is ever stored.

export const SCHEMA = 1;
const TYPES = new Set(['Timeline.1', 'Stack.1', 'Track.1', 'Clip.1', 'Gap.1', 'Transition.1', 'ExternalReference.1', 'RationalTime.1', 'TimeRange.1']);
const MEDIA = /^(drive:\/\/[A-Za-z0-9_-]{10,80}|stock:\/\/(pexels|pixabay|coverr)\/[A-Za-z0-9_-]{1,40}|local:\/\/(?!\/)(?!.*\.\.)[^\0]{1,300})$/;
const KINDS = new Set(['raw', 'broll', 'ai', 'still', 'title']);

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const bd = (o) => (isObj(o?.metadata) && isObj(o.metadata.bd316) ? o.metadata.bd316 : {});

export const validate = (doc) => {
  const errors = [];
  const err = (where, msg) => { if (errors.length < 50) errors.push(`${where}: ${msg}`); };
  if (!isObj(doc) || doc.OTIO_SCHEMA !== 'Timeline.1') return { ok: false, errors: ['root: must be an OTIO Timeline.1'] };
  const meta = bd(doc);
  if (meta.schema !== SCHEMA) err('metadata.bd316.schema', `must be ${SCHEMA} (got ${JSON.stringify(meta.schema)})`);
  if (typeof meta.song !== 'string' || !/^[a-z0-9-]{2,60}$/.test(meta.song)) err('metadata.bd316.song', 'must be a content-lyrics song key (lowercase-dashed)');
  const fps = meta.canvas?.fps;
  if (![24, 25, 30, 50, 60].includes(fps)) err('metadata.bd316.canvas.fps', 'must be 24, 25, 30, 50 or 60');
  if (!(meta.canvas?.w > 0 && meta.canvas?.h > 0)) err('metadata.bd316.canvas', 'needs w and h');
  for (const k of ['beats']) if (meta[k] !== undefined && (!Array.isArray(meta[k]) || meta[k].some((t, i, a) => typeof t !== 'number' || t < 0 || (i && t < a[i - 1])))) err(`metadata.bd316.${k}`, 'must be ascending seconds');
  const credits = new Set((Array.isArray(meta.credits) ? meta.credits : []).filter((c) => c?.source && c?.id && c?.licence).map((c) => `${c.source}/${c.id}`));

  const time = (where, t) => {
    if (!isObj(t) || t.OTIO_SCHEMA !== 'RationalTime.1') return err(where, 'must be a RationalTime.1');
    if (t.rate !== fps) err(where, `rate ${t.rate} differs from canvas fps ${fps}`);
    if (!Number.isInteger(t.value) || t.value < 0) err(where, 'value must be a whole frame count ≥ 0');
  };
  const range = (where, r, needed = true) => {
    if (!r) return needed ? err(where, 'source_range missing') : undefined;
    if (r.OTIO_SCHEMA !== 'TimeRange.1') return err(where, 'must be a TimeRange.1');
    time(`${where}.start_time`, r.start_time); time(`${where}.duration`, r.duration);
    if (r.duration?.value === 0) err(where, 'zero-length');
  };
  const walk = (node, where) => {
    if (!isObj(node)) return err(where, 'not an object');
    if (!TYPES.has(node.OTIO_SCHEMA)) return err(where, `type ${JSON.stringify(node.OTIO_SCHEMA)} is outside the BD316 subset`);
    return node;
  };

  const stack = walk(doc.tracks, 'tracks');
  if (!stack || stack.OTIO_SCHEMA !== 'Stack.1' || !Array.isArray(stack.children)) { err('tracks', 'must be a Stack.1 with children'); return { ok: false, errors }; }
  let masters = 0;
  stack.children.forEach((track, ti) => {
    const tw = `track ${ti}`;
    if (!walk(track, tw) || track.OTIO_SCHEMA !== 'Track.1') return err(tw, 'must be a Track.1');
    if (!['Video', 'Audio'].includes(track.kind)) err(tw, 'kind must be Video or Audio');
    const name = String(track.name || '');
    if (!/^(V\d+|T\d+|A\d+)\b/.test(name)) err(tw, `name "${name}" must start with V<n>, T<n> or A<n>`);
    if (/^A1\b/.test(name)) masters++;
    const isText = /^T\d+/.test(name); const isPerf = /^V1\b/.test(name);
    (track.children || []).forEach((item, ii) => {
      const w = `${name || tw} item ${ii}`;
      if (!walk(item, w)) return;
      if (item.OTIO_SCHEMA === 'Transition.1') {
        if (item.transition_type !== 'SMPTE_Dissolve') err(w, 'only SMPTE_Dissolve transitions survive the EDL export');
        time(`${w}.in_offset`, item.in_offset); time(`${w}.out_offset`, item.out_offset);
        return;
      }
      range(`${w}.source_range`, item.source_range);
      if (item.OTIO_SCHEMA === 'Gap.1') return;
      if (item.OTIO_SCHEMA !== 'Clip.1') return err(w, `${item.OTIO_SCHEMA} cannot sit in a track`);
      const ref = item.media_reference;
      if (!isObj(ref) || ref.OTIO_SCHEMA !== 'ExternalReference.1') return err(w, 'media_reference must be an ExternalReference.1');
      const rm = bd(ref);
      if (!KINDS.has(rm.kind)) err(w, `media kind must be one of ${[...KINDS].join(', ')}`);
      if (rm.kind === 'title') {
        if (!isText) err(w, 'title clips belong on a T track');
        if (typeof bd(item).text !== 'string' || !bd(item).text.trim()) err(w, 'title clip has no text');
        return;
      }
      if (!MEDIA.test(String(ref.target_url || ''))) err(w, `target_url "${String(ref.target_url).slice(0, 60)}" must be drive://, stock://<pexels|pixabay|coverr>/ or local://`);
      const stock = String(ref.target_url || '').match(/^stock:\/\/(.+)$/);
      if (stock && !credits.has(stock[1])) err(w, `stock clip ${stock[1]} has no credits entry with a licence`);
      if (isPerf && rm.kind === 'raw' && typeof rm.syncOffset !== 'number') err(w, 'performance clip has no syncOffset (lip sync against the master)');
    });
  });
  if (masters !== 1) err('tracks', `exactly one A1 master audio track is required (found ${masters})`);
  return { ok: errors.length === 0, errors };
};
