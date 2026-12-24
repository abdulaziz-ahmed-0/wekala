class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
    this.expose = status < 500;
  }

  static badRequest(message = 'Bad request', details) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = 'Sign in to continue') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'You do not have access to this resource') {
    return new ApiError(403, message);
  }

  static notFound(message = 'Not found') {
    return new ApiError(404, message);
  }

  static conflict(message = 'Already exists') {
    return new ApiError(409, message);
  }

  static unprocessable(message = 'Validation failed', details) {
    return new ApiError(422, message, details);
  }

  static unavailable(message = 'This is not available right now') {
    return new ApiError(503, message);
  }
}

module.exports = ApiError;
