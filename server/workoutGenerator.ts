import { Type } from '@google/genai';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  EXERCISE_CLASSES,
  EXPANDED_EXERCISE_LIBRARY,
  type LibraryExercise,
} from '../src/data/exerciseLibrary.ts';
import { formatEvolutionContextForPrompt } from './evolutionPromptHelper.ts';
import {
  formatGeminiErrorResponse,
  generateStructuredJsonWithFallback,
} from './geminiClient.ts';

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

function normalizeLookupName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const LIBRARY_BY_NORMALIZED_NAME = new Map<string, LibraryExercise>(
  EXPANDED_EXERCISE_LIBRARY.map((ex) => [normalizeLookupName(ex.name), ex]),
);

function getCompatibleLibraryExercises(environment: string): LibraryExercise[] {
  const strengthOnly = EXPANDED_EXERCISE_LIBRARY.filter((ex) => ex.classId !== 'cardio');
  if (environment === 'peso_corporal') {
    return strengthOnly.filter((ex) => ex.equipment === 'Peso Corporal');
  }
  if (environment === 'halteres_casa') {
    return strengthOnly.filter(
      (ex) => ex.equipment === 'Halteres' || ex.equipment === 'Peso Corporal',
    );
  }
  if (environment === 'academia_basica') {
    return strengthOnly.filter(
      (ex) =>
        ex.equipment === 'Halteres' ||
        ex.equipment === 'Peso Corporal' ||
        ex.equipment === 'Polia' ||
        ex.equipment === 'Barra',
    );
  }
  return strengthOnly;
}

function buildLibraryCatalogPrompt(environment: string): string {
  const allowed = getCompatibleLibraryExercises(environment);
  const byClass = new Map<string, string[]>();

  for (const ex of allowed) {
    const clsName = EXERCISE_CLASSES.find((c) => c.id === ex.classId)?.name || ex.classId;
    const list = byClass.get(clsName) || [];
    list.push(`${ex.name} [${ex.muscleGroup} · ${ex.equipment}]`);
    byClass.set(clsName, list);
  }

  const sections: string[] = [];
  for (const [clsName, items] of byClass.entries()) {
    sections.push(`- ${clsName}: ${items.join('; ')}`);
  }

  const cardioOptions = EXPANDED_EXERCISE_LIBRARY.filter((ex) => ex.classId === 'cardio')
    .map((ex) => ex.name)
    .join(', ');

  return [
    'BIBLIOTECA OFICIAL DE EXERCÍCIOS DO FORJAFIT (ESCOLHA OS EXERCÍCIOS EXATAMENTE DESTA LISTA, USANDO OS NOMES EXATOS):',
    ...sections,
    `OPÇÕES DE CÁRDIO SIMPLES PARA SUGERIR COMO OPCIONAL (PRÉ OU PÓS-TREINO): ${cardioOptions}, Caminhada leve na esteira, Bicicleta ergométrica em ritmo leve.`,
  ].join('\n');
}

function composeSafeNotes(
  baseNotes: string,
  stretchingGuide: string,
  optionalCardio: string,
): string {
  const cleanBase = baseNotes.trim().replace(/\s+/g, ' ');
  const cleanStretch = stretchingGuide.trim().replace(/\s+/g, ' ');
  const cleanCardio = optionalCardio.trim().replace(/\s+/g, ' ');

  const segments: string[] = [];
  if (cleanStretch) {
    segments.push(`Alongamento: ${cleanStretch.slice(0, 140)}`);
  }
  if (cleanCardio) {
    segments.push(`Cárdio opcional: ${cleanCardio.slice(0, 140)}`);
  }
  if (cleanBase && !cleanBase.toLowerCase().includes('alongamento:')) {
    const remaining = 395 - segments.join(' | ').length - (segments.length > 0 ? 3 : 0);
    if (remaining >= 24) {
      segments.unshift(cleanBase.slice(0, remaining));
    }
  }
  return segments.join(' | ').slice(0, 400);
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

  const evolutionPrompt = formatEvolutionContextForPrompt(body.evolutionContext);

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
      `COMORBIDADES / DORES / LIMITAÇÕES DO FORMULÁRIO (PRIORIDADE MÁXIMA DE SEGURANÇA): "${comorbiditiesText}"`,
    );
  } else {
    userContextLines.push('Comorbidades no formulário atual: Nenhuma relatada.');
  }

  if (evolutionPrompt.lines.length > 0) {
    userContextLines.push('--- DADOS DA ABA EVOLUÇÃO DO ALUNO ---');
    userContextLines.push(...evolutionPrompt.lines);
  }

  const libraryCatalogText = buildLibraryCatalogPrompt(environment);

  const systemInstruction = [
    'Você é um Personal Trainer e Educador Físico especialista em prescrição de treinamento resistido, biomecânica e reabilitação preventiva, escrevendo em Português do Brasil claro, humano e direto.',
    'REGRAS FUNDAMENTAIS DE PRESCRIÇÃO:',
    '1. BASE NA BIBLIOTECA OFICIAL: Escolha os exercícios ESTRITAMENTE a partir da "BIBLIOTECA OFICIAL DE EXERCÍCIOS DO FORJAFIT" fornecida no prompt, copiando o NOME EXATO do exercício da lista para que o aluno tenha demonstração visual garantida.',
    '2. EQUILÍBRIO E DESENVOLVIMENTO SEM SOBRECARGA: Escolha os melhores exercícios compostos e complementares para cada região visando desenvolvimento harmônico do corpo inteiro. NUNCA sobrecarregue o mesmo grupamento muscular na mesma ficha nem em dias consecutivos (ex.: evite empilhar vários exercícios redundantes para o mesmo músculo pequeno). Respeite a recuperação muscular e o ritmo real do aluno registrado na aba Evolução (se houver histórico de treinos intensos/desgastantes ou pouca frequência recente, ajuste o volume e as séries para um ritmo sustentável).',
    '3. LEITURA DA ABA EVOLUÇÃO E SEGURANÇA: Analise todas as medidas antropométricas, evolução de composição corporal e QUALQUER dor, lesão ou comorbidade extra escrita nas observações da aba Evolução ou no formulário. Substitua movimentos de risco por alternativas seguras da biblioteca, ajuste cargas iniciais de forma conservadora e explique as adaptações em adaptationNotes.',
    `4. ESTRUTURA: Crie exatamente ${splitCount} fichas rotativas distintas (códigos sequenciais como A, B, C...) com exatamente ${exercisesPerWorkout} exercícios da biblioteca em cada ficha.`,
    '5. ALONGAMENTO E CÁRDIO OPCIONAL EM TODA FICHA: Para cada ficha, preencha obrigatoriamente "stretchingGuide" (indicação prática de alongamento/mobilidade de 4-6 min voltada aos músculos trabalhados no dia) e "optionalCardio" (ideia de cárdio simples pré ou pós-treino, ex.: 10-15 min de caminhada inclinada ou bike leve, deixando claro que é opcional).',
    '6. DETALHES DE CADA EXERCÍCIO: Informe nome exato da biblioteca, grupo muscular, séries (2 a 4 para músculos menores, 3 a 4 para maiores — sem exageros), repetições (ex.: "10-12" ou "45s"), peso ideal sugerido em kg (0 quando peso corporal; valores realistas para o nível, peso e medidas do aluno), descanso em segundos (45 a 120), instrução prática de como fazer passo a passo (2 frases objetivas) e dica técnica de postura.',
    '7. COVERKEY: Use "upper" para peito/ombro/braços, "lower" para pernas/glúteos, "back" para costas/core e "hero" para corpo inteiro ou funcional.',
  ].join(' ');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: {
        type: Type.STRING,
        description:
          'Resumo direto da estratégia do plano montado em 1 ou 2 frases, mencionando como o plano respeita o ritmo e as medidas do aluno.',
      },
      adaptationNotes: {
        type: Type.STRING,
        description:
          'Explicação das adaptações de segurança para comorbidades (do formulário e da aba Evolução), controle de volume por músculo e recomendações de progressão.',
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
            notes: { type: Type.STRING, description: 'Orientação curta de aquecimento articular e ritmo para esta ficha (máx 100 caracteres)' },
            stretchingGuide: {
              type: Type.STRING,
              description:
                'Indicação prática de alongamento para os músculos trabalhados nesta ficha (ex.: "5 min de mobilidade de ombros e alongamento de peitoral na parede pós-treino").',
            },
            optionalCardio: {
              type: Type.STRING,
              description:
                'Ideia de cárdio simples opcional pré ou pós-exercícios (ex.: "Opcional: 10–15 min de caminhada moderada na esteira ou bike leve após a musculação").',
            },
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
            'stretchingGuide',
            'optionalCardio',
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

  const promptContents = [
    'Monte o plano personalizado de treino para o seguinte perfil:',
    ...userContextLines,
    '',
    libraryCatalogText,
  ].join('\n');

  try {
    const responseText = await generateStructuredJsonWithFallback({
      apiKey,
      systemInstruction,
      promptContents,
      responseSchema,
    });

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
        const rawName = clampString(ex.name, 80, 'Exercício');
        const matchedLib = LIBRARY_BY_NORMALIZED_NAME.get(normalizeLookupName(rawName));

        const finalName = matchedLib ? matchedLib.name : rawName;
        const finalMuscle = clampString(
          ex.muscleGroup,
          50,
          matchedLib?.muscleGroup || 'Geral',
        );
        const isBodyweight =
          environment === 'peso_corporal' || matchedLib?.equipment === 'Peso Corporal';

        return {
          name: finalName,
          muscleGroup: finalMuscle,
          sets: clampInt(ex.sets, 1, 6, matchedLib?.sets || 3),
          reps: clampString(ex.reps, 24, matchedLib?.reps || '10-12'),
          idealWeightKg: isBodyweight
            ? 0
            : clampFloat(ex.idealWeightKg, 0, 500, matchedLib?.idealWeightKg || 0),
          restSeconds: clampInt(ex.restSeconds, 15, 240, matchedLib?.restSeconds || 60),
          howTo: clampString(
            ex.howTo,
            800,
            matchedLib?.howTo ||
              'Execute o movimento de forma controlada mantendo postura alinhada e respiração constante.',
          ),
          postureTip: clampString(
            ex.postureTip,
            300,
            matchedLib?.postureTip || 'Mantenha o core firme e evite compensações articulares.',
          ),
        };
      });

      const stretchingGuide = clampString(
        w.stretchingGuide,
        220,
        'Faça 5 minutos de mobilidade articular leve antes e alongamento suave dos músculos treinados ao finalizar.',
      );
      const optionalCardio = clampString(
        w.optionalCardio,
        220,
        'Opcional: 10 a 15 minutos de caminhada leve na esteira ou bicicleta ergométrica após a musculação (ou 5 min leves antes para aquecer).',
      );
      const rawNotes = clampString(w.notes, 200, '');
      const composedNotes = composeSafeNotes(rawNotes, stretchingGuide, optionalCardio);

      return {
        code: clampString(w.code, 10, fallbackCode).toUpperCase(),
        title: clampString(w.title, 80, `Treino ${fallbackCode}`),
        focus: clampString(w.focus, 80, GOAL_TEXT[goal].slice(0, 80)),
        daySchedule: clampString(w.daySchedule, 60, `Rodízio ${fallbackCode}`),
        notes: composedNotes,
        stretchingGuide,
        optionalCardio,
        coverKey: sanitizeCoverKey(w.coverKey),
        estimatedMinutes: clampInt(w.estimatedMinutes, 10, 180, durationMinutes),
        difficulty: sanitizeDifficulty(w.difficulty, level),
        exercises: sanitizedExercises,
      };
    });

    return {
      status: 200,
      body: {
        summary: clampString(parsed.summary, 400, 'Plano personalizado gerado pelo Personal IA com base na biblioteca e na sua evolução.'),
        adaptationNotes: clampString(
          parsed.adaptationNotes,
          500,
          hasComorbidities || evolutionPrompt.hasExtraEvolutionNotes
            ? 'Os exercícios, cargas e volume foram adaptados considerando suas limitações e registros da aba Evolução.'
            : 'Volume equilibrado por região para evitar sobrecarga. Ajuste as cargas gradualmente conforme evoluir com boa execução técnica.',
        ),
        workouts: sanitizedWorkouts,
      },
    };
  } catch (err) {
    return formatGeminiErrorResponse(err, 'o treino com IA');
  }
}
