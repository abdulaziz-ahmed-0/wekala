const multer = require('multer');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

function notFound(req, res, next) {
  next(ApiError.notFound(`No route for ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';
  let details = err.details;

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      status = 413;
      message = `That image is larger than ${Math.round(env.uploadMaxBytes / (1024 * 1024))} MB`;
    } else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      status = 422;
      message = 'Upload one image at a time';
    } else {
      status = 422;
      message = 'That upload could not be read';
    }
    details = [{ field: 'image', message }];
  } else if (err.name === 'ValidationError' && err.errors) {
    status = 422;
    message = 'Some fields need attention';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'That identifier is not valid';
  } else if (err.code === 11000) {
    status = 409;
    message = 'That value is already in use';
    details = Object.keys(err.keyValue || {}).map((field) => ({ field, message: 'already taken' }));
  } else if (err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Invalid session';
  }

  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[api error]', err);
  }

  // A 500 is our bug, not the caller's: never hand back the driver's message or a stack.
  // An ApiError is different: it was raised on purpose, and its wording ("Card payments
  // are not open yet, choose cash on delivery") is the one the customer needs to read.
  if (status >= 500 && !(err instanceof ApiError)) {
    message = 'Something went wrong on our side, try again in a moment';
    details = undefined;
  }

  const body = { error: { message } };
  if (details) body.error.details = details;
  if (env.nodeEnv === 'development' && status >= 500) body.error.stack = err.stack;

  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
