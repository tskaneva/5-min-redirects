const { parseTree, getNodeValue, printParseErrorCode } = require('jsonc-parser');

function isSubjectId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(id) && id !== 'assets';
}

function normalizeTextUrl(address) {
  if (/[\s"<>\\]/.test(address)) return null;
  const bareDomain = /^(?:[\p{L}\d-]+\.)+[\p{L}\d-]+(?::\d+)?(?:[/?#]|$)/u;
  const url = bareDomain.test(address) ? `https://${address}` : address;
  return /^https?:\/\//i.test(url) && URL.canParse(url) ? url : null;
}

function readTextConfig(text) {
  const subjects = [];
  const extraLinks = [];
  const warnings = [];
  const seen = new Set();
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const warning = message => warnings.push(`subjects.txt:${index + 1}: ${message}`);
    const [head, ...title] = line.split('|').map(field => field.trim());
    const [id, inlineAddress] = head.split(/\s+(.*)/s);
    const address = inlineAddress ?? title.shift();
    if (!isSubjectId(id) || address === undefined) {
      warning('Очакван формат: код | адрес | заглавие (по избор)');
      continue;
    }
    const isOptional = id === 'temporary' || id === 'form';
    if (seen.has(id)) {
      warning(`Повторен код: ${id}`);
      continue;
    }
    seen.add(id);
    if (isOptional && !address) continue;
    const url = normalizeTextUrl(address);
    if (!url) {
      warning(`Невалиден HTTP(S) адрес за ${id}`);
      continue;
    }
    const links = isOptional ? extraLinks : subjects;
    links.push(withDefaultName({ id, url, name: title.join(' | ') }));
  }
  return { subjects, extraLinks, warnings };
}

function checkDuplicateKeys(node) {
  if (node.type === 'object') {
    const keys = new Set();
    for (const { children: [key] } of node.children) {
      if (keys.has(key.value)) throw new Error(`subjects.json: duplicate key "${key.value}"`);
      keys.add(key.value);
    }
  }
  for (const child of node.children ?? []) checkDuplicateKeys(child);
}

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
  const errors = [];
  const tree = parseTree(json, errors, { allowTrailingComma: true });
  if (errors.length || tree?.type !== 'object') {
    const error = errors[0];
    if (!error) throw new Error('subjects.json: expected an object');
    const line = json.slice(0, error.offset).split(/\r?\n/).length;
    throw new Error(`subjects.json, line ${line}: ${printParseErrorCode(error.error)}`);
  }
  checkDuplicateKeys(tree);
  const config = getNodeValue(tree);
  if (!config.subjects || typeof config.subjects !== 'object') {
    throw new Error('subjects.json: expected a subjects object or array');
  }
  const extraLinks = [
    optionalLink(config.temporary, 'temporary'),
    optionalLink(config.form, 'form'),
  ].filter(Boolean);
  const subjects = Array.isArray(config.subjects)
    ? config.subjects.map(link =>
      link && typeof link === 'object' && !Array.isArray(link) ? withDefaultName(link) : link
    )
    : Object.entries(config.subjects).map(([id, value]) => {
      const link = typeof value === 'string' ? { url: value } : value;
      if (!link || typeof link !== 'object' || Array.isArray(link)) {
        throw new Error(`subjects.json: expected a URL or link object for "${id}"`);
      }
      return withDefaultName({ ...link, id });
    });
  return { subjects, extraLinks };
}

module.exports = { isSubjectId, readSiteConfig, readTextConfig };
