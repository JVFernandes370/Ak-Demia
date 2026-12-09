import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const VALID_GOALS = new Set([
  'hipertrofia',
  'emagrecimento',
  'definicao',
  'forca',
  'resistencia',
  'saude',
]);

const VALID_BUDGETS = new Set(['economico', 'moderado', 'flexivel']);

const VALID_DIETARY_STYLES = new Set([
  'onivoro',
  'sem_carne_vermelha',
  'vegetariano',
  'vegano',
  'low_carb',
]);

const VALID_ALLERGIES = new Set([
  'lactose',
  'gluten',
  'ovo',
  'amendoim_castanhas',
  'frutos_do_mar',
  'soja',
  'peixe',
]);

const VALID_COMORBIDITIES = new Set([
  'diabetes',
  'hipertensao',
  'tireoide',
  'colesterol_alto',
  'gastrite_refluxo',
  'resistencia_insulina',
  'renal',
]);

const VALID_SUPPLEMENT_PREFS = new Set(['nenhum', 'basico', 'completo']);

const VALID_TRAINING_TIMES = new Set(['manha', 'tarde', 'noite', 'variavel']);

const GOAL_TEXT: Record<string, string> = {
  hipertrofia: 'Hipertrofia (superávit calórico controlado e alta ingestão proteica para ganho de massa muscular)',
  emagrecimento: 'Emagrecimento saudável (déficit calórico sustentável, saciedade com fibras e preservação de massa magra)',
  definicao: 'Recomposição corporal e definição muscular (balanço calórico ajustado com proteínas bem distribuídas)',
  forca: 'Ganho de força e performance (energia para treinos pesados e boa recuperação muscular)',
  resistencia: 'Resistência física e fôlego (carboidratos de boa qualidade, hidratação e recuperação)',
  saude: 'Saúde geral, disposição e constância nos treinos',
};

const BUDGET_TEXT: Record<string, string> = {
  economico:
    'Econômico / Custo-benefício (priorize alimentos brasileiros acessíveis de feira e supermercado: ovos, frango, sardinha, arroz, feijão, aveia, banana, mamão, batata-doce, mandioca, legumes da estação)',
  moderado:
    'Moderado (equilíbrio entre custo-benefício e variedade: carnes magras como patinho/tilápia/frango, ovos, laticínios naturais, frutas variadas, oleaginosas em porções controladas)',
  flexivel:
    'Flexível / Amplo (maior variedade de cortes magros, peixes como salmão/tilápia, frutas vermelhas, iogurtes proteicos, azeite extra virgem e praticidade no dia a dia)',
};

const DIETARY_STYLE_TEXT: Record<string, string> = {
  onivoro: 'Onívoro (come de tudo)',
  sem_carne_vermelha: 'Sem carne vermelha (aceita frango, peixes, ovos e laticínios)',
  vegetariano: 'Vegetariano (sem carnes/peixes; aceita ovos e laticínios se não houver alergia)',
  vegano: 'Vegano estrito (100% vegetal — leguminosas como feijão, lentilha, grão-de-bico, tofu, proteína de soja/ervilha, cereais e sementes)',
  low_carb: 'Low-carb moderado (carboidratos controlados e priorizados próximos ao treino, com foco em proteínas magras, verduras e gorduras boas)',
};

const ALLERGY_TEXT: Record<string, string> = {
  lactose: 'Intolerância à lactose / evitar leite e derivados tradicionais',
  gluten: 'Alergia ou intolerância ao glúten (evitar trigo, cevada, centeio e aveia contaminada)',
  ovo: 'Alergia a ovo (excluir completamente ovos e preparações com ovo)',
  amendoim_castanhas: 'Alergia a amendoim e oleaginosas/castanhas (excluir completamente)',
  frutos_do_mar: 'Alergia a frutos do mar e crustáceos (excluir completamente)',
  soja: 'Alergia à soja e derivados (excluir completamente)',
  peixe: 'Alergia a peixes (excluir completamente)',
};

const COMORBIDITY_TEXT: Record<string, string> = {
  diabetes:
    'Diabetes / Pré-diabetes (priorize carboidratos complexos de baixo/médio índice glicêmico combinados com fibras e proteínas, evite açúcares simples, doces e sucos coados, distribua carboidratos de forma equilibrada nas refeições)',
  hipertensao:
    'Hipertensão arterial (reduza rigorosamente o sódio: evite embutidos, conservas e temperos prontos; priorize temperos naturais e vegetais/frutas ricos em potássio no padrão DASH / Ministério da Saúde; EVITE pré-treinos estimulantes ou altas doses de cafeína)',
  tireoide:
    'Alteração de tireoide / Hipo ou Hipertireoidismo (mantenha dieta equilibrada rica em micronutrientes, evite estimulantes/termogênicos sem aval médico e oriente respeitar o horário de medicação em jejum quando aplicável)',
  colesterol_alto:
    'Colesterol ou triglicerídeos elevados (priorize fibras solúveis como aveia/feijão, azeite extra virgem, peixes e cortes bem magros; evite frituras, pele de aves e gorduras saturadas/trans)',
  gastrite_refluxo:
    'Gastrite ou refluxo gastroesofágico (evite excesso de cafeína, pré-treinos ácidos/estimulantes, frituras, pimenta excessiva e refeições volumosas muito perto de deitar)',
  resistencia_insulina:
    'Resistência à insulina (priorize carboidratos integrais ricos em fibras, boa distribuição proteica e evite picos glicêmicos de açúcares refinados)',
  renal:
    'Condição renal (mantenha ingestão proteica moderada e prudente, controle sódio e evite prescrever suplementação esportiva sem avaliação médica/nutricional)',
};

const SUPPLEMENT_TEXT: Record<string, string> = {
  nenhum:
    'NÃO deseja usar suplementos ou pré-treino. Monte estratégia 100% baseada em alimentação de verdade (café coado natural opcional como pré-treino alimentar se adequado) e retorne o array supplements vazio [].',
  basico:
    'Aberto apenas ao básico com alta evidência e bom custo-benefício (ex.: Creatina Monohidratada e, se útil para bater proteína com praticidade, Whey Protein ou proteína vegetal compatível com alergias).',
  completo:
    'Disposto a utilizar pré-treino e suplementação baseada em evidência científica (ex.: Creatina, Whey/Proteína vegetal, Cafeína ou pré-treino com atenção ao horário para preservar o sono, Beta-alanina ou Eletrólitos quando fizer sentido para o objetivo e orçamento).',
};

const TRAINING_TIME_TEXT: Record<string, string> = {
  manha: 'Treina pela manhã (entre 6h e 11h)',
  tarde: 'Treina à tarde / horário de almoço (entre 12h e 17h)',
  noite: 'Treina à noite (entre 18h e 22h — evite estimulantes fortes próximos ao sono)',
  variavel: 'Horário de treino variável ao longo da semana',
};

// Independent per-user sliding-window rate limiter (max 10 nutrition generations per 10 minutes)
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

export interface GenerateNutritionResult {
  status: number;
  body: Record<string, unknown>;
}

export async function handleGenerateNutritionRequest(
  authorizationHeader: string | null | undefined,
  rawBody: unknown,
): Promise<GenerateNutritionResult> {
  const authHeader = authorizationHeader || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedUser = await verifyFirebaseIdToken(token);

  if (!verifiedUser) {
    return {
      status: 401,
      body: {
        error: 'Sessão inválida ou expirada. Faça login novamente para gerar seu plano alimentar.',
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
  const goal =
    typeof body.goal === 'string' && VALID_GOALS.has(body.goal) ? body.goal : 'hipertrofia';
  const mealsPerDay = clampInt(body.mealsPerDay, 3, 6, 4);
  const budgetTier =
    typeof body.budgetTier === 'string' && VALID_BUDGETS.has(body.budgetTier)
      ? body.budgetTier
      : 'moderado';
  const monthlyBudgetBrl =
    body.monthlyBudgetBrl !== undefined && Number(body.monthlyBudgetBrl) > 0
      ? clampInt(body.monthlyBudgetBrl, 150, 20000, 0)
      : 0;
  const dietaryStyle =
    typeof body.dietaryStyle === 'string' && VALID_DIETARY_STYLES.has(body.dietaryStyle)
      ? body.dietaryStyle
      : 'onivoro';

  const rawAllergies = Array.isArray(body.allergies) ? body.allergies : [];
  const allergies = Array.from(
    new Set(
      rawAllergies
        .filter((item): item is string => typeof item === 'string' && VALID_ALLERGIES.has(item))
        .slice(0, 8),
    ),
  );
  const allergyNotes = clampString(body.allergyNotes, 240, '');

  const rawComorbidities = Array.isArray(body.comorbidities) ? body.comorbidities : [];
  const comorbidities = Array.from(
    new Set(
      rawComorbidities
        .filter((item): item is string => typeof item === 'string' && VALID_COMORBIDITIES.has(item))
        .slice(0, 8),
    ),
  );
  const comorbidityNotes = clampString(body.comorbidityNotes, 240, '');

  const supplementPreference =
    typeof body.supplementPreference === 'string' &&
    VALID_SUPPLEMENT_PREFS.has(body.supplementPreference)
      ? body.supplementPreference
      : 'basico';

  const trainingTime =
    typeof body.trainingTime === 'string' && VALID_TRAINING_TIMES.has(body.trainingTime)
      ? body.trainingTime
      : 'noite';

  const age = body.age !== undefined ? clampInt(body.age, 12, 100, 26) : null;
  const heightCm = body.heightCm !== undefined ? clampFloat(body.heightCm, 100, 250, 175) : null;
  const weightKg = body.weightKg !== undefined ? clampFloat(body.weightKg, 25, 300, 72) : null;
  const weeklyGoalDays =
    body.weeklyGoalDays !== undefined ? clampInt(body.weeklyGoalDays, 1, 7, 4) : 4;

  const userContextLines = [
    `Objetivo nutricional e físico: ${GOAL_TEXT[goal]}`,
    `Quantidade exata de refeições por dia: ${mealsPerDay} refeições`,
    `Orçamento / investimento mensal: ${BUDGET_TEXT[budgetTier]}${monthlyBudgetBrl > 0 ? ` (teto informado pelo aluno: ~R$ ${monthlyBudgetBrl}/mês)` : ''}`,
    `Estilo / preferência alimentar: ${DIETARY_STYLE_TEXT[dietaryStyle]}`,
    `Horário predominante de treino: ${TRAINING_TIME_TEXT[trainingTime]}`,
    `Frequência semanal de treinos: ${weeklyGoalDays} dias por semana`,
    `Postura sobre pré-treino e suplementação: ${SUPPLEMENT_TEXT[supplementPreference]}`,
  ];
  if (age) userContextLines.push(`Idade: ${age} anos`);
  if (heightCm) userContextLines.push(`Altura: ${heightCm} cm`);
  if (weightKg) userContextLines.push(`Peso corporal atual: ${weightKg} kg`);

  if (allergies.length > 0 || allergyNotes) {
    const allergyDescriptions = allergies.map((a) => ALLERGY_TEXT[a] || a);
    if (allergyNotes) allergyDescriptions.push(`Observação adicional: "${allergyNotes}"`);
    userContextLines.push(
      `ALERGIAS, INTOLERÂNCIAS OU RESTRIÇÕES OBRIGATÓRIAS (SEGURANÇA ABSOLUTA — NUNCA INCLUIR ESTES ALIMENTOS): ${allergyDescriptions.join('; ')}`,
    );
  } else {
    userContextLines.push('Alergias ou intolerâncias: Nenhuma relatada.');
  }

  if (comorbidities.length > 0 || comorbidityNotes) {
    const comorbDescriptions = comorbidities.map((c) => COMORBIDITY_TEXT[c] || c);
    if (comorbidityNotes) comorbDescriptions.push(`Outras condições/observações: "${comorbidityNotes}"`);
    userContextLines.push(
      `COMORBIDADES E CONDIÇÕES DE SAÚDE RELATADAS (PRIORIDADE MÁXIMA DE SEGURANÇA NUTRICIONAL): ${comorbDescriptions.join('; ')}`,
    );
  } else {
    userContextLines.push('Comorbidades ou condições de saúde: Nenhuma relatada.');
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
    'Você é um especialista em Nutrição Esportiva e Educação Alimentar escrevendo em Português do Brasil claro, acolhedor e profissional.',
    'Baseie rigorosamente suas recomendações no Guia Alimentar para a População Brasileira (Ministério da Saúde) — priorizando alimentos in natura e minimamente processados, combinações tradicionais brasileiras como arroz, feijão, carnes magras, ovos, frutas, legumes, verduras e raízes, evitando alimentos ultraprocessados — e nas diretrizes científicas de nutrição esportiva e educação física (SBMEE, ISSN, ACSM).',
    `Monte exatamente ${mealsPerDay} refeições diárias bem distribuídas ao longo do dia, ajustadas ao horário de treino (${TRAINING_TIME_TEXT[trainingTime]}) e ao orçamento informado.`,
    'RESPEITE RIGOROSAMENTE todas as alergias, intolerâncias, comorbidades e estilo alimentar: nunca inclua ingredientes proibidos e adapte rigorosamente índice glicêmico, sódio, gorduras, carga proteica e estimulantes às condições de saúde informadas.',
    'Se houver comorbidades (como diabetes, hipertensão, tireoide, gastrite ou condição renal), explique claramente os cuidados adotados no summary e inclua orientações específicas em healthGuidelines reforçando o acompanhamento médico e nutricional.',
    'Informe porções práticas em medidas caseiras e gramas (ex.: "120g de peito de frango grelhado (1 filé médio)", "150g de arroz cozido (4 colheres de sopa)").',
    'Inclua 2 a 3 opções inteligentes de substituição (swapOptions) em cada refeição para dar flexibilidade e manter o custo sob controle.',
    'Em healthGuidelines, traga 4 a 5 orientações educativas práticas citando claramente a referência (ex.: "Ministério da Saúde — Guia Alimentar para a População Brasileira", "SBMEE — Nutrição no Exercício", "ISSN — Proteína e Recuperação", "ACSM — Hidratação no Treino").',
    supplementPreference === 'nenhum'
      ? 'Como o usuário optou por NÃO usar suplementos, retorne o array supplements vazio [].'
      : 'Em supplements, inclua apenas suplementos com boa evidência científica compatíveis com a preferência e o orçamento escolhidos, com dose usual, melhor horário e observação de segurança.',
    'Em disclaimer, inclua um aviso claro e responsável de que este cardápio tem caráter educativo/orientativo e não substitui avaliação individualizada com nutricionista (CRN) ou médico.',
  ].join(' ');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: {
        type: Type.STRING,
        description:
          'Resumo direto da estratégia nutricional montada (2 a 3 frases), destacando foco, orçamento e aderência ao treino.',
      },
      dailyTargets: {
        type: Type.OBJECT,
        properties: {
          caloriesKcal: { type: Type.INTEGER },
          proteinG: { type: Type.INTEGER },
          carbsG: { type: Type.INTEGER },
          fatG: { type: Type.INTEGER },
          waterLiters: { type: Type.NUMBER },
          estimatedMonthlyCostLabel: {
            type: Type.STRING,
            description: 'Faixa estimada de custo mensal em reais, ex.: "R$ 650 a R$ 850/mês"',
          },
        },
        required: [
          'caloriesKcal',
          'proteinG',
          'carbsG',
          'fatG',
          'waterLiters',
          'estimatedMonthlyCostLabel',
        ],
      },
      meals: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Ex.: Café da Manhã, Almoço, Lanche Pré-Treino, Jantar' },
            suggestedTime: { type: Type.STRING, description: 'Ex.: 07:30' },
            purpose: { type: Type.STRING, description: 'Ex.: Energia matinal, Pré-treino, Pós-treino e recuperação' },
            approxCalories: { type: Type.INTEGER },
            proteinG: { type: Type.INTEGER },
            carbsG: { type: Type.INTEGER },
            fatG: { type: Type.INTEGER },
            foods: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Lista de alimentos com porções caseiras e gramas.',
            },
            swapOptions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 a 3 trocas equivalentes e econômicas.',
            },
            prepTip: {
              type: Type.STRING,
              description: 'Dica prática de preparo ou conservação em 1 frase.',
            },
          },
          required: [
            'name',
            'suggestedTime',
            'purpose',
            'approxCalories',
            'proteinG',
            'carbsG',
            'fatG',
            'foods',
            'swapOptions',
            'prepTip',
          ],
        },
      },
      supplements: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            dosage: { type: Type.STRING },
            timing: { type: Type.STRING },
            purpose: { type: Type.STRING },
            evidenceNote: { type: Type.STRING },
          },
          required: ['name', 'dosage', 'timing', 'purpose', 'evidenceNote'],
        },
      },
      healthGuidelines: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            guidance: { type: Type.STRING },
            reference: { type: Type.STRING },
          },
          required: ['title', 'guidance', 'reference'],
        },
      },
      shoppingList: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Lista semanal prática de compras (10 a 22 itens essenciais dentro do orçamento).',
      },
      disclaimer: {
        type: Type.STRING,
      },
    },
    required: [
      'summary',
      'dailyTargets',
      'meals',
      'supplements',
      'healthGuidelines',
      'shoppingList',
      'disclaimer',
    ],
  };

  const modelCandidates: { model: string; supportsThinkingLevel: boolean }[] = [
    { model: 'gemini-4-hydrogen', supportsThinkingLevel: true },
    { model: 'gemini-3.1-flash-lite', supportsThinkingLevel: true },
    { model: 'gemini-2.5-flash', supportsThinkingLevel: false },
  ];

  const promptContents = `Monte um cardápio e plano nutricional completo, prático e brasileiro para o seguinte perfil:\n${userContextLines.join('\n')}`;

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

    const parsed = JSON.parse(cleanedText) as Record<string, unknown>;
    const rawMeals = Array.isArray(parsed.meals) ? parsed.meals.slice(0, 6) : [];
    if (rawMeals.length === 0) {
      return {
        status: 502,
        body: {
          error: 'Não foi possível estruturar as refeições do cardápio. Tente gerar novamente.',
        },
      };
    }

    const rawTargets =
      parsed.dailyTargets && typeof parsed.dailyTargets === 'object'
        ? (parsed.dailyTargets as Record<string, unknown>)
        : {};

    const dailyTargets = {
      caloriesKcal: clampInt(rawTargets.caloriesKcal, 900, 6000, 2200),
      proteinG: clampInt(rawTargets.proteinG, 30, 400, 140),
      carbsG: clampInt(rawTargets.carbsG, 20, 800, 240),
      fatG: clampInt(rawTargets.fatG, 15, 250, 65),
      waterLiters: clampFloat(rawTargets.waterLiters, 1, 8, 2.8),
      estimatedMonthlyCostLabel: clampString(
        rawTargets.estimatedMonthlyCostLabel,
        80,
        budgetTier === 'economico'
          ? 'R$ 450 a R$ 650/mês'
          : budgetTier === 'moderado'
            ? 'R$ 700 a R$ 1.100/mês'
            : 'R$ 1.200+/mês',
      ),
    };

    const sanitizedMeals = rawMeals.map((item, idx) => {
      const m = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const foods = (Array.isArray(m.foods) ? m.foods : [])
        .map((f) => clampString(f, 160, ''))
        .filter(Boolean)
        .slice(0, 10);
      const swapOptions = (Array.isArray(m.swapOptions) ? m.swapOptions : [])
        .map((s) => clampString(s, 160, ''))
        .filter(Boolean)
        .slice(0, 5);

      return {
        name: clampString(m.name, 60, `Refeição ${idx + 1}`),
        suggestedTime: clampString(m.suggestedTime, 30, `${7 + idx * 3}:00`),
        purpose: clampString(m.purpose, 60, 'Refeição balanceada'),
        approxCalories: clampInt(m.approxCalories, 50, 2500, Math.round(dailyTargets.caloriesKcal / mealsPerDay)),
        proteinG: clampInt(m.proteinG, 0, 150, Math.round(dailyTargets.proteinG / mealsPerDay)),
        carbsG: clampInt(m.carbsG, 0, 300, Math.round(dailyTargets.carbsG / mealsPerDay)),
        fatG: clampInt(m.fatG, 0, 120, Math.round(dailyTargets.fatG / mealsPerDay)),
        foods: foods.length > 0 ? foods : ['Arroz, feijão, proteína magra e salada variada'],
        swapOptions,
        prepTip: clampString(
          m.prepTip,
          240,
          'Priorize preparos grelhados, cozidos ou assados com temperos naturais.',
        ),
      };
    });

    const rawSupplements =
      supplementPreference === 'nenhum'
        ? []
        : Array.isArray(parsed.supplements)
          ? parsed.supplements.slice(0, 8)
          : [];

    const sanitizedSupplements = rawSupplements
      .map((item) => {
        const s = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          name: clampString(s.name, 60, ''),
          dosage: clampString(s.dosage, 80, 'Conforme orientação do rótulo'),
          timing: clampString(s.timing, 80, 'Diariamente'),
          purpose: clampString(s.purpose, 220, 'Apoio à rotina de treinos'),
          evidenceNote: clampString(s.evidenceNote, 140, 'Uso opcional baseado em evidência esportiva'),
        };
      })
      .filter((s) => s.name.length > 0);

    const rawGuidelines = Array.isArray(parsed.healthGuidelines)
      ? parsed.healthGuidelines.slice(0, 8)
      : [];

    const sanitizedGuidelines = rawGuidelines
      .map((item) => {
        const g = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          title: clampString(g.title, 80, ''),
          guidance: clampString(g.guidance, 320, ''),
          reference: clampString(
            g.reference,
            120,
            'Ministério da Saúde — Guia Alimentar para a População Brasileira',
          ),
        };
      })
      .filter((g) => g.title.length > 0 && g.guidance.length > 0);

    if (sanitizedGuidelines.length === 0) {
      sanitizedGuidelines.push({
        title: 'Base em alimentos in natura',
        guidance:
          'Faça de alimentos in natura ou minimamente processados a base da alimentação diária e evite ultraprocessados.',
        reference: 'Ministério da Saúde — Guia Alimentar para a População Brasileira',
      });
    }

    const shoppingList = (Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [])
      .map((item) => clampString(item, 100, ''))
      .filter(Boolean)
      .slice(0, 35);

    return {
      status: 200,
      body: {
        goal,
        mealsPerDay,
        budgetTier,
        monthlyBudgetBrl,
        dietaryStyle,
        allergies,
        allergyNotes,
        comorbidities,
        comorbidityNotes,
        supplementPreference,
        trainingTime,
        summary: clampString(
          parsed.summary,
          600,
          'Cardápio estruturado com foco em alimentos de verdade, constância nos treinos e aderência ao seu orçamento.',
        ),
        dailyTargets,
        meals: sanitizedMeals,
        supplements: sanitizedSupplements,
        healthGuidelines: sanitizedGuidelines,
        shoppingList,
        disclaimer: clampString(
          parsed.disclaimer,
          450,
          'Este plano alimentar tem caráter informativo e educativo, inspirado no Guia Alimentar para a População Brasileira (Ministério da Saúde) e diretrizes esportivas, e não substitui acompanhamento individualizado com nutricionista (CRN) ou médico.',
        ),
      },
    };
  } catch (err) {
    const errStatus = (err as { status?: number })?.status;
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Gemini nutrition generation error:', errStatus || '', msg);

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
            'Chave da API Gemini inválida ou sem permissão. Confira o valor de GEMINI_API_KEY nas variáveis de ambiente do servidor.',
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
          error: 'Modelo Gemini indisponível para a chave configurada. Verifique se a Generative Language API está ativa.',
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `Não foi possível gerar o plano nutricional agora (código ${errStatus || 'erro interno'}). Tente novamente em instantes.`,
      },
    };
  }
}
