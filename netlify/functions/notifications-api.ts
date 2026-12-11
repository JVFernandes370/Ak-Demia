import { handleNotificationRequest } from '../../server/notificationEngine.ts';

interface NetlifyEvent {
  httpMethod?: string;
  path?: string;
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

  let parsedBody: Record<string, unknown> = {};
  if (event.body) {
    try {
      const parsed = JSON.parse(event.body);
      parsedBody = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {
        statusCode: 400,
        headers: jsonHeaders,
        body: JSON.stringify({ error: 'Corpo JSON inválido.' }),
      };
    }
  }

  const rawPath = event.path || '';
  const match = rawPath.match(/\/(?:api\/notifications|notifications-api)\/([a-z0-9-]+)\/?$/i);
  const bodyAction =
    typeof parsedBody.action === 'string' ? parsedBody.action : '';
  const action = (match?.[1] || bodyAction).trim();

  const authHeader =
    event.headers?.authorization ||
    event.headers?.Authorization ||
    undefined;

  try {
    const result = await handleNotificationRequest(action, authHeader, parsedBody);
    return {
      statusCode: result.status,
      headers: jsonHeaders,
      body: JSON.stringify(result.body),
    };
  } catch (err) {
    console.error('Unhandled Netlify notifications-api error:', err);
    return {
      statusCode: 500,
      headers: jsonHeaders,
      body: JSON.stringify({
        error: 'Erro interno ao processar notificações. Tente novamente em instantes.',
      }),
    };
  }
};
