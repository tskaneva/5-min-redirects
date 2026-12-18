function isSubjectId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(id) && id !== 'assets';
}

function normalizeTextUrl(address) {
  if (/[\s"<>\\]/.test(address)) return null;
  const bareDomain = /^(?:[\p{L}\d-]+\.)+[\p{L}\d-]+(?::\d+)?(?:[/?#]|$)/u;
  const url = bareDomain.test(address) ? `https://${address}` : address;
  return /^https?:\/\//i.test(url) && URL.canParse(url) ? url : null;
}

function parseScheduleTime(value) {
  const format = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-]\d{2}:\d{2})$/;
  if (!format.test(value)) return NaN;
  const timestamp = Date.parse(value);
  const day = value.slice(0, 10);
  return Number.isFinite(timestamp) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day
    ? timestamp
    : NaN;
}

function readTextConfig(text) {
  const subjects = [];
  const extraLinks = [];
  const warnings = [];
  const seen = new Set();
  const schedules = new Map();
  function saveSchedule(id, start, end, line, warning) {
    const startsAt = parseScheduleTime(start);
    const endsAt = end ? parseScheduleTime(end) : undefined;
    if (schedules.has(id)) {
      warning(`Повторен график за ${id}`);
    } else if (!Number.isFinite(startsAt) || (end && !Number.isFinite(endsAt))) {
      warning('Използвайте дата и час с часово отместване, например 2027-01-20T14:30+02:00');
    } else if (endsAt !== undefined && endsAt <= startsAt) {
      warning('Крайният час трябва да е след началния');
    } else {
      schedules.set(id, { startsAt, endsAt, line });
    }
  }

  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const warning = message => warnings.push(`subjects.txt:${index + 1}: ${message}`);
    const [head, ...title] = line.split('|').map(field => field.trim());
    if (head.startsWith('@')) {
      const id = head.slice(1);
      if (!isSubjectId(id)) {
        warning(`Невалиден код за график: ${head}`);
      } else if (title.length > 2) {
        warning(`Използвайте @${id} | начало | край (по избор), с часово отместване`);
      } else {
        saveSchedule(id, title[0], title[1], index + 1, warning);
      }
      continue;
    }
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
    if (/^\d{4}-\d{2}-\d{2}(?:T|\s|$)/.test(title[0] ?? '')) {
      saveSchedule(id, title.shift(), title.shift(), index + 1, warning);
    }
    if (isOptional && !address) continue;
    const url = normalizeTextUrl(address);
    if (!url) {
      warning(`Невалиден HTTP(S) адрес за ${id}`);
      continue;
    }
    const links = isOptional ? extraLinks : subjects;
    links.push(withDefaultName({ id, url, name: title.join(' | ') }));
  }
  const linksById = new Map([...subjects, ...extraLinks].map(link => [link.id, link]));
  for (const [id, schedule] of schedules) {
    const link = linksById.get(id);
    if (link) {
      link.availableAt = new Date(schedule.startsAt).toISOString();
      if (schedule.endsAt !== undefined) {
        link.availableUntil = new Date(schedule.endsAt).toISOString();
      }
    } else {
      warnings.push(`subjects.txt:${schedule.line}: задайте адрес за ${id} или премахнете графика`);
    }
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
  const { parseTree, getNodeValue, printParseErrorCode } = require('jsonc-parser');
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
