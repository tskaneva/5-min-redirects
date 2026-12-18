function withDefaultName(link) {
  if (link.name == null || (typeof link.name === 'string' && !link.name.trim())) {
    return { ...link, name: 'Липсва име' };
  }
  return link;
}

function optionalLink(value, id) {
  if (value == null) return null;
  const link = typeof value === 'string' ? { url: value } : value;
  if (typeof link !== 'object' || Array.isArray(link)) {
    throw new Error(`Invalid ${id} in subjects.json: expected a link object or URL string`);
  }
  if (link.url === undefined || (typeof link.url === 'string' && !link.url.trim())) {
    return null;
  }
  return withDefaultName({
    ...link,
    id: link.id === undefined ? id : link.id,
  });
}

function readSiteConfig(json) {
  const config = JSON.parse(json);
  if (!Array.isArray(config.subjects)) throw new Error('subjects must be an array');
  const extraLinks = [
    optionalLink(config.temporary, 'temporary'),
    optionalLink(config.form, 'form'),
  ].filter(Boolean);
  const subjects = config.subjects.map(link =>
    link && typeof link === 'object' && !Array.isArray(link) ? withDefaultName(link) : link
  );
  return { subjects, extraLinks };
}

module.exports = { readSiteConfig };
