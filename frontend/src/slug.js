export const schemePath = s => {
  const slug = String(s.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '');
  return `/scheme/${slug ? slug + '-' : ''}${s.id}`;
};
export const idFromPath = p => p.match(/([0-9a-f]{8}-[0-9a-f-]{27})\/?$/i)?.[1];
