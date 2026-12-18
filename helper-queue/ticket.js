globalThis.pokoTicket = (href) => {
  try {
    const u = new URL(href);
    if (u.username || u.password || u.origin !== 'https://helper-pocket.vercel.app' || !['/mine', '/all', '/assigned', '/unassigned'].includes(u.pathname)) return null;
    const ids = u.searchParams.getAll('id');
    return ids.length === 1 && /^[A-Za-z0-9_-]{1,200}$/.test(ids[0]) ? ids[0] : null;
  } catch { return null; }
};
