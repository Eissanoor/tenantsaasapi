import { randomUUID } from 'node:crypto';
import { REQUEST_ID_HEADER } from '../constants/http.js';
import { limits } from '../config/limits.js';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]+$/;

export function requestId(req, res, next) {
  const incoming = req.get(REQUEST_ID_HEADER);
  const isValidIncoming =
    typeof incoming === 'string' &&
    incoming.length >= 8 &&
    incoming.length <= limits.requestIdMaxLength &&
    REQUEST_ID_PATTERN.test(incoming);

  req.requestId = isValidIncoming ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, req.requestId);
  next();
}
