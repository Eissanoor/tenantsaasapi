import { validationError } from '../core/errors/AppError.js';

function formatZodIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    try {
      if (body) {
        req.body = body.parse(req.body ?? {});
      }

      if (query) {
        req.query = query.parse(req.query ?? {});
      }

      if (params) {
        req.params = params.parse(req.params ?? {});
      }

      next();
    } catch (error) {
      if (error?.issues) {
        next(validationError(formatZodIssues(error.issues)));
        return;
      }

      next(error);
    }
  };
}
