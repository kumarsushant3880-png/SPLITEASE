export function validateBody(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      const error = new Error('Please check the submitted fields.');
      error.status = 400;
      error.details = result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
      return next(error);
    }
    request.validatedBody = result.data;
    return next();
  };
}
