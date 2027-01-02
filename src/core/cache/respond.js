import { sendSuccess } from '../response/apiResponse.js';
import { cachePolicies } from '../../config/cachePolicies.js';
import { requestVisibility } from './visibility.js';

export async function sendCached(req, res, cache, { domain, namespace, query, loader, metaFrom } = {}) {
  const result = await cache.getOrLoad({
    namespace,
    visibility: requestVisibility(req),
    query,
    policy: cachePolicies[domain],
    loader,
  });

  res.setHeader('x-cache', result.cache);
  const payload = result.value;
  if (metaFrom === 'page') {
    sendSuccess(res, { data: payload.items, meta: payload.meta });
    return;
  }

  sendSuccess(res, { data: payload });
}
