const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const stripNullBytes = (str) => str.replace(/\0/g, "");

/**
 * Recursively removes MongoDB query operator keys (`$...`, keys with `.`)
 * and prototype-pollution keys, and strips null bytes from strings.
 */
const sanitizeValue = (value) => {
  if (typeof value === "string") {
    return stripNullBytes(value);
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }

  if (value && typeof value === "object" && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    const clean = {};
    for (const key of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
        continue;
      }
      clean[key] = sanitizeValue(value[key]);
    }
    return clean;
  }

  return value;
};

/**
 * Mutates an existing object in-place (required for Express 5 read-only req.query).
 */
const sanitizeObjectInPlace = (obj) => {
  if (!obj || typeof obj !== "object") return;

  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
      delete obj[key];
      continue;
    }
    obj[key] = sanitizeValue(obj[key]);
  }
};

const sanitizeText = (value, { maxLength } = {}) => {
  if (typeof value !== "string") return "";
  let cleaned = stripNullBytes(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .trim();

  if (maxLength && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength);
  }
  return cleaned;
};

const sanitizeInputs = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === "object") {
    sanitizeObjectInPlace(req.params);
  }
  if (req.query && typeof req.query === "object") {
    sanitizeObjectInPlace(req.query);
  }
  next();
};

module.exports = {
  sanitizeInputs,
  sanitizeValue,
  sanitizeText,
};
