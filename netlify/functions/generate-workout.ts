import { handleGenerateWorkoutRequest } from '../../server/workoutGenerator.ts';

const MAX_BODY_BYTES = 64 * 1024;

export default async (request: Request): Promise<Response> => {
  if (request.method !== 'POST') {
    return Response.json(
      { error: 'Método não permitido.' },
      { status: 405, headers: { Allow: 'POST' } },
    );
  }

  let parsedBody: unknown = {};
  try {
    const rawText = await request.text();
    if (rawText.length > MAX_BODY_BYTES) {
      return Response.json(
        { error: 'Requisição muito grande.' },
        { status: 413 },
      );
    }
    parsedBody = rawText ? JSON.parse(rawText) : {};
  } catch {
    return Response.json(
      { error: 'Corpo da requisição inválido.' },
      { status: 400 },
    );
  }

  const result = await handleGenerateWorkoutRequest(
    request.headers.get('authorization'),
    parsedBody,
  );

  return Response.json(result.body, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
};

export const config = {
  path: '/api/ai/generate-workout',
};
