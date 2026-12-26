import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { apiReference } from '@scalar/express-api-reference';
import { limits } from './config/limits.js';
import { requestId } from './middleware/requestId.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiV1Router } from './routes/api.v1.routes.js';
import { createSystemRouter } from './routes/system.routes.js';
import { generateOpenApiDocument } from './docs/openapi.js';

function createHelmetMiddleware(config) {
  if (!config.DOCS_ENABLED) {
    return helmet();
  }

  const localApiOrigins = [
    `http://localhost:${config.PORT}`,
    `http://127.0.0.1:${config.PORT}`,
  ];

  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net', "'unsafe-inline'"],
        styleSrc: ["'self'", 'https://cdn.jsdelivr.net', "'unsafe-inline'", 'https://fonts.googleapis.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        connectSrc: ["'self'", ...localApiOrigins],
        workerSrc: ["'self'", 'blob:'],
      },
    },
  });
}

export function createApp({ config, logger, redisClients }) {
  const app = express();
  const openApiDocument = generateOpenApiDocument();

  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY ? 1 : false);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.requestId,
      customProps: (req) => ({ requestId: req.requestId }),
      serializers: {
        req(req) {
          return {
            id: req.id,
            method: req.method,
            url: req.url,
          };
        },
      },
    }),
  );
  app.use(createHelmetMiddleware(config));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }

        callback(null, false);
      },
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'x-tenant-id',
        'x-branch-id',
        'x-csrf-token',
        'x-request-id',
        'Idempotency-Key',
      ],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: limits.jsonBodyBytes }));
  app.use(express.urlencoded({ extended: false, limit: limits.urlEncodedBodyBytes }));
  app.use(cookieParser());

  app.use(createSystemRouter(redisClients));
  app.use(config.API_PREFIX, createApiV1Router({ config, redisClients, logger }));

  if (config.DOCS_ENABLED) {
    app.get('/openapi.json', (_req, res) => {
      res.json(openApiDocument);
    });
    app.use(
      '/docs',
      apiReference({
        url: '/openapi.json',
        pageTitle: 'tenantSaaS API — superadmin and business admin login',
        showDeveloperTools: 'never',
        authentication: {
          preferredSecurityScheme: 'bearerAuth',
        },
      }),
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler(logger));

  return app;
}
