import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const VALID_GOALS = new Set([
  'hipertrofia',
  'emagrecimento',
  'forca',
  'definicao',
  'resistencia',
  'condicionamento',
]);

const VALID_LEVELS = new Set(['iniciante', 'intermediario', 'avancado']);

const VALID_ENVIRONMENTS = new Set([
  'academia_completa',
  'academia_basica',
  'halteres_casa',
  'peso_corporal',
]);

const VALID_FOCUS_AREAS = new Set([
  'corpo_inteiro',
  'peito_bracos',
  'costas_postura',
  'pernas_gluteos',
  'core_abdomen',
]);

const GOAL_TEXT: Record<string, string> = {
  hipertrofia: 'Hipertrofia (ganho de massa muscular)',
  emagrecimento: 'Emagrecimento e gasto calórico preservando massa magra',
  forca: 'Ganho de força máxima e progressão de cargas',
  definicao: 'Definição muscular e recomposição corporal',
  resistencia: 'Resistência muscular e fôlego',
  condicionamento: 'Condicionamento físico geral e saúde',
};

const LEVEL_TEXT: Record<string, string> = {
  iniciante: 'Iniciante (pouca experiência com musculação, foco em técnica e cargas moderadas)',
  intermediario: 'Intermediário (já treina regularmente e domina os movimentos básicos)',
  avancado: 'Avançado (experiente, alta tolerância a volume e intensidade)',
};

const ENV_TEXT: Record<string, string> = {
  academia_completa: 'Academia completa (máquinas, polias, barras, halteres e racks)',
  academia_basica: 'Academia de condomínio / básica (halteres, banco regulável, polia simples e esteira)',
  halteres_casa: 'Treino em casa com halteres e peso corporal',
  peso_corporal: 'Treino sem equipamentos (apenas peso corporal / calistenia)',
};

const FOCUS_TEXT: Record<string, string> = {
  corpo_inteiro: 'Equilíbrio de corpo inteiro',
  peito_bracos: 'Peito, ombros e braços',
  costas_postura: 'Costas e postura',
  pernas_gluteos: 'Pernas e glúteos',
  core_abdomen: 'Abdômen e fortalecimento do core',
};

// In-memory per-user sliding-window rate limiter (max 10 generations per 10 minutes)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 10;

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(uid) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT) {
    rateBuckets.set(uid, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(uid, timestamps);
  return true;
}

async function verifyFirebaseIdToken(
  idToken: string,
): Promise<{ uid: string; emailVerified: boolean } | null> {
  const apiKey = firebaseConfig?.apiKey;
  if (!idToken || idToken.length > 4096 || !apiKey) {
    return null;
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: { localId?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return {
      uid: user.localId,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

function clampString(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, max) : fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.min(max, Math.max(min, num)).toFixed(1));
}

function sanitizeCoverKey(val: unknown): 'upper' | 'lower' | 'back' | 'hero' {
  if (val === 'upper' || val === 'lower' || val === 'back' || val === 'hero') {
    return val;
  }
  return 'hero';
}

function sanitizeDifficulty(val: unknown, fallback: 'iniciante' | 'intermediario' | 'avancado') {
  if (val === 'iniciante' || val === 'intermediario' || val === 'avancado') {
    return val;
  }
  return fallback;
}

export interface GenerateWorkoutResult {
  status: number;
  body: Record<string, unknown>;
}

export async function handleGenerateWorkoutRequest(
  authorizationHeader: string | null | undefined,
  rawBody: unknown,
): Promise<GenerateWorkoutResult> {
  const authHeader = authorizationHeader || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = await verifyFirebaseIdToken(token);

  if (!verifiedUser) {
    return {
      status: 401,
      body: {
        error: 'Sessão inválida ou expirada. Faça login novamente para gerar seu treino com IA.',
      },
    };
  }

  if (!checkRateLimit(verifiedUser.uid)) {
    return {
      status: 429,
      body: {
        error: 'Você atingiu o limite temporário de gerações. Aguarde alguns minutos e tente novamente.',
      },
    };
  }

  const rawApiKey = process.env.GEMINI_API_KEY || '';
  const apiKey = rawApiKey.trim().replace(/^['"]|['"]$/g, '');
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'Chave da API Gemini não configurada no servidor (variável GEMINI_API_KEY).',
      },
    };
  }

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const goal = typeof body.goal === 'string' && VALID_GOALS.has(body.goal) ? body.goal : 'hipertrofia';
  const level =
    typeof body.level === 'string' && VALID_LEVELS.has(body.level)
      ? (body.level as 'iniciante' | 'intermediario' | 'avancado')
      : 'intermediario';
  const daysPerWeek = clampInt(body.daysPerWeek, 2, 6, 3);
  const durationMinutes = [30, 45, 60, 75].includes(Number(body.durationMinutes))
    ? Number(body.durationMinutes)
    : 50;
  const environment =
    typeof body.environment === 'string' && VALID_ENVIRONMENTS.has(body.environment)
      ? body.environment
      : 'academia_completa';

  const rawFocus = Array.isArray(body.focusAreas) ? body.focusAreas : ['corpo_inteiro'];
  const focusAreas = rawFocus
    .filter((item): item is string => typeof item === 'string' && VALID_FOCUS_AREAS.has(item))
    .slice(0, 5);
  if (focusAreas.length === 0) focusAreas.push('corpo_inteiro');

  const hasComorbidities = body.hasComorbidities === true;
  const comorbiditiesText = hasComorbidities ? clampString(body.comorbiditiesText, 500, '') : '';

  const age = body.age !== undefined ? clampInt(body.age, 12, 100, 26) : null;
  const heightCm = body.heightCm !== undefined ? clampFloat(body.heightCm, 100, 250, 175) : null;
  const weightKg = body.weightKg !== undefined ? clampFloat(body.weightKg, 25, 300, 72) : null;

  const splitCount = Math.min(
    Math.max(
      daysPerWeek <= 2 ? 2 : daysPerWeek === 3 ? 3 : daysPerWeek === 4 ? 4 : daysPerWeek === 5 ? 5 : 3,
      2,
    ),
    5,
  );
  const exercisesPerWorkout = durationMinutes <= 30 ? 4 : durationMinutes <= 45 ? 5 : 6;

  const userContextLines = [
    `Objetivo principal: ${GOAL_TEXT[goal]}`,
    `Nível atual: ${LEVEL_TEXT[level]}`,
    `Frequência semanal: ${daysPerWeek} dias por semana`,
    `Duração desejada por sessão: cerca de ${durationMinutes} minutos`,
    `Ambiente e equipamentos: ${ENV_TEXT[environment]}`,
    `Áreas de foco prioritário: ${focusAreas.map((f) => FOCUS_TEXT[f]).join(', ')}`,
  ];
  if (age) userContextLines.push(`Idade do aluno: ${age} anos`);
  if (heightCm) userContextLines.push(`Altura: ${heightCm} cm`);
  if (weightKg) userContextLines.push(`Peso corporal atual: ${weightKg} kg`);
  if (hasComorbidities && comorbiditiesText) {
    userContextLines.push(
      `COMORBIDADES / DORES / LIMITAÇÕES RELATADAS PELO ALUNO (PRIORIDADE MÁXIMA DE SEGURANÇA): "${comorbiditiesText}"`,
    );
  } else {
    userContextLines.push('Comorbidades ou lesões: Nenhuma relatada.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const systemInstruction = [
    'Você é um Personal Trainer e Educador Físico especialista em prescrição de treinamento resistido e reabilitação preventiva, escrevendo em Português do Brasil claro e direto.',
    'Monte um plano de treinos dividido em fichas rotativas (ex.: A, B, C...) para o aluno alternar a cada dia sem repetir o mesmo grupamento muscular em dias seguidos.',
    `Crie exatamente ${splitCount} fichas distintas (códigos sequenciais como A, B, C...) com exatamente ${exercisesPerWorkout} exercícios bem escolhidos em cada ficha.`,
    'Se o aluno relatou qualquer comorbidade, dor articular, lesão ou doença, ADAPTE rigorosamente os exercícios: substitua movimentos de alto impacto/risco por alternativas seguras, reduza a carga inicial sugerida, inclua orientações de segurança específicas em adaptationNotes, notes da ficha e postureTip dos exercícios, e recomende acompanhamento médico quando apropriado.',
    'Para cada exercício informe: nome claro em português, grupo muscular, séries (2 a 5), repetições (ex.: "10-12" ou "45s"), peso ideal sugerido em kg (0 quando peso corporal; valores realistas para o nível e peso do aluno), descanso em segundos (30 a 150), instrução prática de como fazer passo a passo (2 frases objetivas) e dica técnica de postura.',
    'Use coverKey = "upper" para treinos focados em peito/ombro/braços, "lower" para pernas/glúteos, "back" para costas/core, e "hero" para corpo inteiro ou metabólico.',
  ].join(' ');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: {
        type: Type.STRING,
        description: 'Resumo direto da estratégia do plano montado em 1 ou 2 frases.',
      },
      adaptationNotes: {
        type: Type.STRING,
        description: 'Explicação das adaptações de segurança para comorbidades ou recomendações gerais de progressão.',
      },
      workouts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING, description: 'Letra curta da ficha, ex.: A, B, C' },
            title: { type: Type.STRING, description: 'Título da ficha, ex.: Peito, Ombro e Tríceps' },
            focus: { type: Type.STRING, description: 'Foco resumido da ficha' },
            daySchedule: { type: Type.STRING, description: 'Sugestão de rodízio, ex.: Rodízio 1 · Seg e Qui' },
            notes: { type: Type.STRING, description: 'Orientações de aquecimento e cuidados para esta ficha' },
            coverKey: { type: Type.STRING, description: 'upper, lower, back ou hero' },
            estimatedMinutes: { type: Type.INTEGER },
            difficulty: { type: Type.STRING, description: 'iniciante, intermediario ou avancado' },
            exercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  muscleGroup: { type: Type.STRING },
                  sets: { type: Type.INTEGER },
                  reps: { type: Type.STRING },
                  idealWeightKg: { type: Type.NUMBER },
                  restSeconds: { type: Type.INTEGER },
                  howTo: { type: Type.STRING },
                  postureTip: { type: Type.STRING },
                },
                required: [
                  'name',
                  'muscleGroup',
                  'sets',
                  'reps',
                  'idealWeightKg',
                  'restSeconds',
                  'howTo',
                  'postureTip',
                ],
              },
            },
          },
          required: [
            'code',
            'title',
            'focus',
            'daySchedule',
            'notes',
            'coverKey',
            'estimatedMinutes',
            'difficulty',
            'exercises',
          ],
        },
      },
    },
    required: ['summary', 'adaptationNotes', 'workouts'],
  };

  const modelCandidates: { model: string; supportsThinkingLevel: boolean }[] = [
    { model: 'gemini-4-hydrogen', supportsThinkingLevel: true },
    { model: 'gemini-3.1-flash-lite', supportsThinkingLevel: true },
    { model: 'gemini-2.5-flash', supportsThinkingLevel: false },
  ];

  const promptContents = `Monte o plano personalizado de treino para o seguinte perfil:\n${userContextLines.join('\n')}`;

  try {
    let responseText = '';
    let lastError: unknown = null;

    for (let i = 0; i < modelCandidates.length; i += 1) {
      const candidate = modelCandidates[i];
      try {
        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: promptContents,
          config: {
            systemInstruction,
            ...(candidate.supportsThinkingLevel
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
        responseText = (response.text || '').trim();
        lastError = null;
        break;
      } catch (candidateErr) {
        lastError = candidateErr;
        const errStatus = (candidateErr as { status?: number })?.status;
        const errMsg = candidateErr instanceof Error ? candidateErr.message : String(candidateErr);
        const isModelNotFound =
          errStatus === 404 || errMsg.includes('NOT_FOUND') || errMsg.includes('is not found');
        if (isModelNotFound && i < modelCandidates.length - 1) {
          continue;
        }
        throw candidateErr;
      }
    }

    if (lastError) {
      throw lastError;
    }

    const cleanedText = responseText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    if (!cleanedText) {
      return {
        status: 502,
        body: {
          error: 'O assistente de IA retornou uma resposta vazia. Tente novamente.',
        },
      };
    }

    const parsed = JSON.parse(cleanedText) as {
      summary?: unknown;
      adaptationNotes?: unknown;
      workouts?: unknown[];
    };

    const rawWorkouts = Array.isArray(parsed.workouts) ? parsed.workouts.slice(0, 6) : [];
    if (rawWorkouts.length === 0) {
      return {
        status: 502,
        body: {
          error: 'Não foi possível estruturar as fichas de treino. Tente gerar novamente.',
        },
      };
    }

    const sanitizedWorkouts = rawWorkouts.map((item, idx) => {
      const w = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const fallbackCode = String.fromCharCode(65 + idx);
      const rawExercises = Array.isArray(w.exercises) ? w.exercises.slice(0, 10) : [];
      const sanitizedExercises = rawExercises.map((exItem) => {
        const ex = (exItem && typeof exItem === 'object' ? exItem : {}) as Record<string, unknown>;
        return {
          name: clampString(ex.name, 80, 'Exercício'),
          muscleGroup: clampString(ex.muscleGroup, 50, 'Geral'),
          sets: clampInt(ex.sets, 1, 15, 3),
          reps: clampString(ex.reps, 24, '10-12'),
          idealWeightKg: environment === 'peso_corporal' ? 0 : clampFloat(ex.idealWeightKg, 0, 500, 0),
          restSeconds: clampInt(ex.restSeconds, 15, 300, 60),
          howTo: clampString(
            ex.howTo,
            800,
            'Execute o movimento de forma controlada mantendo postura alinhada e respiração constante.',
          ),
          postureTip: clampString(ex.postureTip, 300, 'Mantenha o core firme e evite compensações articulares.'),
        };
      });

      return {
        code: clampString(w.code, 10, fallbackCode).toUpperCase(),
        title: clampString(w.title, 80, `Treino ${fallbackCode}`),
        focus: clampString(w.focus, 80, GOAL_TEXT[goal].slice(0, 80)),
        daySchedule: clampString(w.daySchedule, 60, `Rodízio ${fallbackCode}`),
        notes: clampString(w.notes, 400, ''),
        coverKey: sanitizeCoverKey(w.coverKey),
        estimatedMinutes: clampInt(w.estimatedMinutes, 10, 180, durationMinutes),
        difficulty: sanitizeDifficulty(w.difficulty, level),
        exercises: sanitizedExercises,
      };
    });

    return {
      status: 200,
      body: {
        summary: clampString(parsed.summary, 400, 'Plano personalizado gerado pelo Personal IA.'),
        adaptationNotes: clampString(
          parsed.adaptationNotes,
          500,
          hasComorbidities
            ? 'Os exercícios foram adaptados considerando as limitações informadas.'
            : 'Ajuste as cargas gradualmente conforme evoluir com boa execução técnica.',
        ),
        workouts: sanitizedWorkouts,
      },
    };
  } catch (err) {
    const errStatus = (err as { status?: number })?.status;
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Gemini workout generation error:', errStatus || '', msg);

    if (
      errStatus === 401 ||
      errStatus === 403 ||
      msg.includes('API_KEY_INVALID') ||
      msg.includes('API key not valid') ||
      msg.includes('PERMISSION_DENIED')
    ) {
      return {
        status: 502,
        body: {
          error:
            'Chave da API Gemini inválida ou sem permissão. Confira o valor de GEMINI_API_KEY nas variáveis de ambiente do servidor (sem espaços extras).',
        },
      };
    }
    if (errStatus === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return {
        status: 429,
        body: {
          error: 'Limite de requisições da chave Gemini atingido momentaneamente. Aguarde 1 minuto e tente novamente.',
        },
      };
    }
    if (errStatus === 404 || msg.includes('NOT_FOUND')) {
      return {
        status: 502,
        body: {
          error: 'Modelo Gemini indisponível para a chave configurada. Verifique se a Generative Language API está ativa na sua conta.',
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `Não foi possível gerar o treino com IA agora (código ${errStatus || 'erro interno'}). Tente novamente em instantes.`,
      },
    };
  }
}
