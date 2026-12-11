import { handleReferralRequest } from '../../server/referralEngine.ts';

interface NetlifyEvent {
  httpMethod?: string;
  path?: string;
  rawUrl?: string;
  headers?: Record<string, string | undefined>;
  body?: string | null;
}

export const handler = async (event: NetlifyEvent) => {
  const jsonHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: jsonHeaders,
      body: JSON.stringify({ error: 'Método não permitido.' }),
    };
  }

  let parsedBody: unknown = {};
  if (event.body) {
    try {
      parsedBody = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        headers: jsonHeaders,
        body: JSON.stringify({ error: 'Corpo JSON inválido.' }),
      };
    }
  }

  const rawPath = event.path || '';
  const match = rawPath.match(/\/(?:api\/referrals|referrals-api)\/([a-z0-9-]+)\/?$/i);
  const bodyAction =
    parsedBody && typeof parsedBody === 'object' && 'action' in parsedBody
      ? String((parsedBody as { action?: unknown }).action || '')
      : '';
  const action = (match?.[1] || bodyAction).trim();

  const authHeader =
    event.headers?.authorization ||
    event.headers?.Authorization ||
    undefined;

  const clientIp =
    event.headers?.['x-nf-client-connection-ip'] ||
    event.headers?.['x-forwarded-for'] ||
    event.headers?.['X-Forwarded-For'] ||
    undefined;

  try {
    const result = await handleReferralRequest(action, authHeader, parsedBody, clientIp);
    return {
      statusCode: result.status,
      headers: jsonHeaders,
      body: JSON.stringify(result.body),
    };
  } catch (err) {
    console.error('Unhandled Netlify referrals-api error:', err);
    return {
      statusCode: 500,
      headers: jsonHeaders,
      body: JSON.stringify({
        error: 'Erro interno ao processar a indicação. Tente novamente em instantes.',
      }),
    };
  }
};
