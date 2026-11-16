"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestContextMiddleware = requestContextMiddleware;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const httpLogger = new common_1.Logger('HTTP');
function isValidRequestId(value) {
    return /^[A-Za-z0-9._-]{1,100}$/.test(value);
}
function requestContextMiddleware(request, response, next) {
    const startedAt = Date.now();
    const incomingRequestId = request.header('x-request-id');
    const requestId = incomingRequestId && isValidRequestId(incomingRequestId)
        ? incomingRequestId
        : (0, node_crypto_1.randomUUID)();
    const contextualRequest = request;
    contextualRequest.requestId = requestId;
    response.setHeader('x-request-id', requestId);
    response.on('finish', () => {
        httpLogger.log({
            event: 'http_request',
            requestId,
            method: request.method,
            path: request.path,
            statusCode: response.statusCode,
            durationMs: Date.now() - startedAt,
        });
    });
    next();
}
