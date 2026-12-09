import { ZodError, z } from 'zod';

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const notFound = (req, res) => res.status(404).json({ error: 'Not found' });

// Express recognises an error handler by its four arguments, so keep `next`.
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Some fields are not valid',
      fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    });
  }
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
}

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const pages = (total, limit) => Math.max(1, Math.ceil(total / limit));

