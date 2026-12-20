export function cacheable(res, seconds) {
  res.set('Cache-Control', `public, s-maxage=${seconds}`);
}
