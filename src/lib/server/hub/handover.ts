// The hand-over of a service to the hub, from a page of the online ClickTrack in a browser on the hub computer. The
// page comes from another origin and has no secret. What lets it in is that the request comes from this computer, and
// from a page of an origin in HUB_HANDOVER_ORIGINS.

import { getHubHandoverOrigins, isHubMode } from '../config';
import { HttpError, handleRoute } from '../http';
import { hubLimits } from './limits';
import { isLoopback } from './peer';

const METHODS = 'PUT, OPTIONS';

function allowedOrigin(request: Request): string | null {
  const origin = request.headers.get('origin');
  return origin && getHubHandoverOrigins().includes(origin) ? origin : null;
}

/**
 * Runs `fn` for a page that may hand over; 403 for any other, 404 outside hub mode. A page of an allowed origin may
 * read the response, also an error.
 */
export async function withHandover(request: Request, fn: () => Promise<Response>): Promise<Response> {
  const response = await handleRoute(async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    if (!isLoopback(request.headers) || !allowedOrigin(request))
      throw new HttpError(403, 'Origin or device not allowed');
    return fn();
  });
  if (!isHubMode()) return response;
  response.headers.append('Vary', 'Origin');
  const origin = allowedOrigin(request);
  if (!origin) return response;
  response.headers.set('Access-Control-Allow-Origin', origin);
  response.headers.set('Access-Control-Allow-Methods', METHODS);
  response.headers.set('Access-Control-Allow-Headers', 'content-type');
  response.headers.set('Access-Control-Allow-Private-Network', 'true');
  response.headers.set('Access-Control-Max-Age', String(hubLimits.preflightMaxAgeSeconds));
  return response;
}
