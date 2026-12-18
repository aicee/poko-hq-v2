globalThis.pokoTicket = (href) => {
  try {
    const u = new URL(href);
    if (u.origin !== 'http://127.0.0.1:4318' || !['/mine', '/all', '/assigned', '/unassigned'].includes(u.pathname)) return null;
    const ids = u.searchParams.getAll('id');
    return ids.length === 1 && /^[A-Za-z0-9_-]{1,128}$/.test(ids[0]) ? ids[0] : null;
  } catch { return null; }
};
