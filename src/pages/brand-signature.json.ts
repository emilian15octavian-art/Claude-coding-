import type { APIRoute } from 'astro';
import cfg from '../content/settings/brand-signature.json';
import { sigHash } from '../../worker/brand.js';

/** The signature-logo config with its hash, for the admin compositor, the PC pipeline and the Courier's pre-publish gate. */
export const GET: APIRoute = async () => {
  const hash = await sigHash(cfg);
  return new Response(JSON.stringify({ ...cfg, hash }, null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
