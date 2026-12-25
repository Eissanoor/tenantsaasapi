import { sendSuccess, errorResponse } from '../../core/response/apiResponse.js';
import { ERROR_CODES } from '../../core/errors/errorCodes.js';
import { HTTP_STATUS } from '../../constants/http.js';
import { getLiveness, getReadiness } from './health.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export function createHealthController(redisClients) {
  return {
    live: asyncHandler(async (_req, res) => {
      const data = await getLiveness();
      sendSuccess(res, { data });
    }),
    ready: asyncHandler(async (req, res) => {
      const data = await getReadiness(redisClients);

      if (data.status !== 'ready') {
        res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json(
          errorResponse({
            code: ERROR_CODES.SERVICE_UNAVAILABLE,
            message: 'Service is not ready',
            details: data.checks,
            requestId: req.requestId,
          }),
        );
        return;
      }

      sendSuccess(res, { data });
    }),
  };
}
