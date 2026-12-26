import mongoose from 'mongoose';
import { forbiddenError, notFoundError, validationError } from '../errors/AppError.js';
import { requireTenantId } from './scopedQuery.js';

const ALLOWED_OPERATORS = new Set(['$in', '$or', '$gt', '$lt', '$gte', '$lte', '$ne', '$and']);

function assertSafeObject(value, path = 'filter') {
  if (!value || typeof value !== 'object') {
    return;
  }

  for (const [key, nested] of Object.entries(value)) {
    if (key.startsWith('$') && !ALLOWED_OPERATORS.has(key)) {
      throw validationError([{ field: path, message: `Operator ${key} is not allowed` }]);
    }
    if (nested && typeof nested === 'object') {
      assertSafeObject(nested, path);
    }
  }
}

function pickProjection(allowed, requested) {
  if (!requested?.length && !allowed.length) {
    return undefined;
  }

  const projection = { tenantId: 1 };
  const fields = requested?.length ? requested : allowed;
  for (const field of fields) {
    if (field !== '_id' && allowed.length && !allowed.includes(field)) {
      throw validationError([{ field: 'fields', message: `Projection ${field} is not allowed` }]);
    }
    projection[field] = 1;
  }
  return projection;
}

export class TenantRepository {
  constructor(model, { allowedFilters = [], allowedSorts = ['createdAt'], allowedProjections = [] } = {}) {
    this.model = model;
    this.allowedFilters = allowedFilters;
    this.allowedSorts = allowedSorts;
    this.allowedProjections = allowedProjections;
  }

  scopeFilter(tenantId, extra = {}) {
    assertSafeObject(extra);
    if (extra.tenantId && String(extra.tenantId) !== String(tenantId)) {
      throw forbiddenError('Tenant scope cannot be overridden');
    }

    return {
      ...extra,
      tenantId: requireTenantId(tenantId),
    };
  }

  async find(tenantId, { filter = {}, sort = { createdAt: -1 }, limit = 25, projection, session } = {}) {
    const query = this.model
      .find(this.scopeFilter(tenantId, filter))
      .sort(sort)
      .limit(Math.min(limit, 101))
      .lean();

    const selected = pickProjection(this.allowedProjections, projection);
    if (selected) {
      query.select(selected);
    }

    if (session) {
      query.session(session);
    }

    return query;
  }

  async findById(tenantId, id, { session, projection } = {}) {
    if (!mongoose.isValidObjectId(id)) {
      throw notFoundError('Resource not found');
    }

    const query = this.model.findOne(this.scopeFilter(tenantId, { _id: id })).lean();
    const selected = pickProjection(this.allowedProjections, projection);
    if (selected) {
      query.select(selected);
    }
    if (session) {
      query.session(session);
    }

    const doc = await query;
    if (!doc) {
      throw notFoundError('Resource not found');
    }
    return doc;
  }

  async count(tenantId, filter = {}, session) {
    const query = this.model.countDocuments(this.scopeFilter(tenantId, filter));
    if (session) {
      query.session(session);
    }
    return query;
  }

  async create(tenantId, data, session) {
    const payload = { ...data, tenantId: requireTenantId(tenantId) };
    const created = await this.model.create(session ? [payload] : payload, session ? { session } : undefined);
    return Array.isArray(created) ? created[0] : created;
  }

  async updateById(tenantId, id, update, session) {
    assertSafeObject(update, 'update');
    if (update.tenantId) {
      throw forbiddenError('Tenant scope cannot be overridden');
    }

    const doc = await this.model.findOneAndUpdate(
      this.scopeFilter(tenantId, { _id: id }),
      { $set: update },
      { returnDocument: 'after', session },
    );
    if (!doc) {
      throw notFoundError('Resource not found');
    }
    return doc;
  }

  async aggregate(tenantId, pipeline = [], session) {
    if (!Array.isArray(pipeline) || pipeline.length > 8) {
      throw validationError([{ field: 'pipeline', message: 'Aggregation is not bounded' }]);
    }

    for (const stage of pipeline) {
      const name = Object.keys(stage || {})[0];
      if (!['$match', '$project', '$sort', '$limit', '$group'].includes(name)) {
        throw validationError([{ field: 'pipeline', message: `Stage ${name} is not allowed` }]);
      }
      if (name === '$match') {
        assertSafeObject(stage.$match);
        if (stage.$match.tenantId && String(stage.$match.tenantId) !== String(tenantId)) {
          throw forbiddenError('Tenant scope cannot be overridden');
        }
      }
    }

    const scoped = [{ $match: { tenantId: requireTenantId(tenantId) } }, ...pipeline, { $limit: 100 }];
    const aggregate = this.model.aggregate(scoped);
    if (session) {
      aggregate.session(session);
    }
    return aggregate;
  }

  async populateScoped(tenantId, docs, { path, model, select }) {
    const ids = docs.map((doc) => doc[path]).filter(Boolean);
    const related = await model
      .find({ _id: { $in: ids }, tenantId: requireTenantId(tenantId) })
      .select(select)
      .lean();
    const map = new Map(related.map((item) => [String(item._id), item]));
    return docs.map((doc) => ({
      ...doc,
      [path]: map.get(String(doc[path])) || null,
    }));
  }

  async bulkWrite(tenantId, operations, session) {
    const scoped = operations.map((operation) => {
      const type = Object.keys(operation)[0];
      const body = { ...operation[type] };
      if (body.filter) {
        body.filter = this.scopeFilter(tenantId, body.filter);
      }
      if (body.document) {
        body.document = { ...body.document, tenantId: requireTenantId(tenantId) };
      }
      if (body.update?.$set?.tenantId) {
        throw forbiddenError('Tenant scope cannot be overridden');
      }
      return { [type]: body };
    });

    return this.model.bulkWrite(scoped, { session });
  }
}
