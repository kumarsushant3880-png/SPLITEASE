export function validateQuery(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      const error = new Error('Please check the query parameters.'); error.status = 400;
      error.details = result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
      return next(error);
    }
    request.validatedQuery = result.data;
    return next();
  };
}
