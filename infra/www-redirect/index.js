// www.bleedingdebts316.com -> bleedingdebts316.com, same path and query, permanent (301).
export default {
  fetch(request) {
    const u = new URL(request.url);
    u.hostname = 'bleedingdebts316.com';
    u.protocol = 'https:';
    u.port = '';
    return Response.redirect(u.toString(), 301);
  },
};
