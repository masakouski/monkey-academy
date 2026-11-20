import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';

/** Lambda Function URLs use the API Gateway HTTP API payload format 2.0. */
export type FunctionUrlEvent = APIGatewayProxyEventV2;
export type FunctionUrlResult = APIGatewayProxyStructuredResultV2;

/** JSON response. CORS headers are added by the Function URL config, not here. */
export function json(
  statusCode: number,
  body: unknown,
  headers: Record<string, string> = {},
): FunctionUrlResult {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

/**
 * Returns the raw request body as a UTF-8 string, base64-decoding it when
 * `isBase64Encoded` is set (Function URLs do this for non-text content types).
 * The result is the exact bytes the client sent — required for Stripe signature checks.
 */
export function readBody(event: Pick<FunctionUrlEvent, 'body' | 'isBase64Encoded'>): string {
  if (event.body === undefined || event.body === null) return '';
  return event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
}

/** HTTP method of a Function URL request (upper-case). */
export function methodOf(event: FunctionUrlEvent): string {
  return event.requestContext.http.method.toUpperCase();
}
