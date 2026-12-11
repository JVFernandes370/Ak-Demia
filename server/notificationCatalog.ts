import type {
  NotificationCategory,
  NotificationPersonality,
  NotificationStyle,
} from '../src/types/gym';

export interface NotificationTemplateDef {
  templateId: string;
  category: NotificationCategory;
  eventKey: string;
  style: NotificationStyle;
  title: string;
  body: string;
  variables: string[];
  active: boolean;
  campaignTag?: string;
  isCustom?: boolean;
}

export interface InterpolationVariables {
  nome?: string;
  amigo?: string;
  pontos?: number | string;
  sequencia?: number | string;
  treino?: string;
  conquista?: string;
  nivel?: string;
}

export const SUPPORTED_TEMPLATE_VARIABLES = [
  'nome',
  'amigo',
  'pontos',
  'sequencia',
  'treino',
  'conquista',
  'nivel',
] as const;

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplateDef[] = [
  // =========================================================================
  // 1. LEMBRETES PARA TREINAR (workout_reminder)
  // =========================================================================
  {
    templateId: 'rem_iron_sofa',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'ironico',
    title: 'Disputa acirrada hoje',
    body: 'O sofá está vencendo essa disputa. Vai deixar mesmo?',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_iron_esperando',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'ironico',
    title: 'Hora do treino, {nome}',
    body: 'Seu treino está esperando. E não, ele não vai fazer sozinho.',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'rem_iron_promessa',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'ironico',
    title: 'Fiscalização do ForjaFit',
    body: 'Você prometeu que hoje ia treinar. Estamos apenas fiscalizando essa promessa.',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_iron_preguica',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'ironico',
    title: 'XP indo pro lado errado',
    body: 'A preguiça está ganhando experiência. Hora de reagir.',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_mot_futuro',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'motivacional',
    title: 'Hora de evoluir, {nome}',
    body: 'Seu futuro eu está contando com você.',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'rem_mot_comecar',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'motivacional',
    title: 'Só dê o primeiro passo',
    body: 'Você não precisa estar motivado. Só precisa começar.',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_mot_decisao',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'motivacional',
    title: 'Bora treinar hoje?',
    body: 'Sua evolução começa com uma decisão.',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_mot_passo',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'motivacional',
    title: 'Consistência gera resultado',
    body: 'Cada treino é um passo a mais na sua evolução.',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_div_esqueleto',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'divertido',
    title: 'Chamando {nome} pro ferro',
    body: 'Bora movimentar esse esqueleto?',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'rem_div_nao_morde',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'divertido',
    title: 'Pode vir sem medo',
    body: 'A academia não morde. Pode ir tranquilo.',
    variables: [],
    active: true,
  },
  {
    templateId: 'rem_div_foguinho_ceu',
    category: 'workout_reminder',
    eventKey: 'workout_reminder',
    style: 'divertido',
    title: 'Garanta seu foguinho hoje',
    body: 'O foguinho não cai do céu. Mas quase.',
    variables: [],
    active: true,
  },

  // =========================================================================
  // 2. TREINO INICIADO E NÃO FINALIZADO (workout_unfinished)
  // =========================================================================
  {
    templateId: 'unf_iron_suspense',
    category: 'workout_unfinished',
    eventKey: 'workout_unfinished',
    style: 'ironico',
    title: 'Treino {treino} em aberto',
    body: 'Abandonou o treino no meio? Que suspense!',
    variables: ['treino'],
    active: true,
  },
  {
    templateId: 'unf_iron_ano_novo',
    category: 'workout_unfinished',
    eventKey: 'workout_unfinished',
    style: 'ironico',
    title: 'Ficou pela metade, {nome}',
    body: 'Seu treino ficou pela metade. Igual promessa de ano novo.',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'unf_div_gran_finale',
    category: 'workout_unfinished',
    eventKey: 'workout_unfinished',
    style: 'divertido',
    title: 'Falta o ato final!',
    body: 'Ainda estamos esperando o gran finale.',
    variables: [],
    active: true,
  },
  {
    templateId: 'unf_div_creditos',
    category: 'workout_unfinished',
    eventKey: 'workout_unfinished',
    style: 'divertido',
    title: 'Sessão {treino} esperando',
    body: 'Você saiu antes dos créditos finais.',
    variables: ['treino'],
    active: true,
  },
  {
    templateId: 'unf_mot_campeao',
    category: 'workout_unfinished',
    eventKey: 'workout_unfinished',
    style: 'motivacional',
    title: 'Conclua seu {treino}',
    body: 'Termina o que começou, campeão.',
    variables: ['treino'],
    active: true,
  },

  // =========================================================================
  // 3. AUSÊNCIA DE TREINOS (inactivity_day1, inactivity_mid, inactivity_long)
  // =========================================================================
  {
    templateId: 'ina_d1_mot_futuro',
    category: 'inactivity',
    eventKey: 'inactivity_day1',
    style: 'motivacional',
    title: 'Hora de voltar ao ritmo, {nome}',
    body: 'Seu futuro eu está contando com você. Que tal garantir o treino de hoje?',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'ina_d1_mot_comecar',
    category: 'inactivity',
    eventKey: 'inactivity_day1',
    style: 'motivacional',
    title: 'Um passo de cada vez',
    body: 'Você não precisa estar motivado. Só precisa começar.',
    variables: [],
    active: true,
  },
  {
    templateId: 'ina_mid_iron_lembra',
    category: 'inactivity',
    eventKey: 'inactivity_mid',
    style: 'ironico',
    title: 'Saudades de você, {nome}',
    body: 'Você ainda lembra onde fica a academia?',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'ina_mid_iron_preguica',
    category: 'inactivity',
    eventKey: 'inactivity_mid',
    style: 'ironico',
    title: 'Alerta de preguiça',
    body: 'A preguiça está ganhando experiência. Hora de reagir.',
    variables: [],
    active: true,
  },
  {
    templateId: 'ina_mid_iron_sofa',
    category: 'inactivity',
    eventKey: 'inactivity_mid',
    style: 'ironico',
    title: 'Placar preocupante',
    body: 'O sofá está vencendo essa disputa. Vai deixar mesmo?',
    variables: [],
    active: true,
  },
  {
    templateId: 'ina_mid_div_esqueleto',
    category: 'inactivity',
    eventKey: 'inactivity_mid',
    style: 'divertido',
    title: 'Bora retomar, {nome}!',
    body: 'Bora movimentar esse esqueleto? A academia não morde. Pode ir tranquilo.',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'ina_mid_mot_ontem',
    category: 'inactivity',
    eventKey: 'inactivity_mid',
    style: 'motivacional',
    title: 'Retome sua sequência',
    body: 'Um pouco melhor do que ontem. É assim que funciona.',
    variables: [],
    active: true,
  },
  {
    templateId: 'ina_long_mot_acolhedor',
    category: 'inactivity',
    eventKey: 'inactivity_long',
    style: 'motivacional',
    title: 'Sempre é tempo de recomeçar, {nome}',
    body: 'Sua evolução começa com uma decisão. Um treino leve hoje já recoloca você nos trilhos.',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'ina_long_mot_passo',
    category: 'inactivity',
    eventKey: 'inactivity_long',
    style: 'motivacional',
    title: 'Sem pressão, só consistência',
    body: 'Cada treino é um passo a mais na sua evolução. Que tal voltar no seu ritmo hoje?',
    variables: [],
    active: true,
  },

  // =========================================================================
  // 4. ATIVIDADES DOS AMIGOS (friend_workout, friend_workout_grouped)
  // =========================================================================
  {
    templateId: 'frd_iron_desculpas',
    category: 'friend_activity',
    eventKey: 'friend_workout',
    style: 'ironico',
    title: '{amigo} já concluiu o treino!',
    body: 'Seus amigos estão acumulando foguinho enquanto você acumula desculpas.',
    variables: ['amigo'],
    active: true,
  },
  {
    templateId: 'frd_div_barato',
    category: 'friend_activity',
    eventKey: 'friend_workout',
    style: 'divertido',
    title: '{amigo} pagou o treino de hoje!',
    body: '{amigo} garantiu o foguinho em {treino}. Vai deixar barato?',
    variables: ['amigo', 'treino'],
    active: true,
  },
  {
    templateId: 'frd_mot_ritmo',
    category: 'friend_activity',
    eventKey: 'friend_workout',
    style: 'motivacional',
    title: '{amigo} treinou hoje',
    body: '{amigo} concluiu {treino} e manteve o ritmo. Que tal ir buscar o seu foguinho também?',
    variables: ['amigo', 'treino'],
    active: true,
  },
  {
    templateId: 'frd_grp_div',
    category: 'friend_activity',
    eventKey: 'friend_workout_grouped',
    style: 'divertido',
    title: 'A galera está pegando fogo!',
    body: '{amigo} já treinaram hoje. Bora entrar nessa disputa pelo foguinho!',
    variables: ['amigo'],
    active: true,
  },

  // =========================================================================
  // 5. FOGUINHO, RECORDES E CONQUISTAS
  // =========================================================================
  {
    templateId: 'fog_div_gabar',
    category: 'foguinho_achievement',
    eventKey: 'foguinho_earned',
    style: 'divertido',
    title: 'Foguinho garantido! ({pontos} pts)',
    body: 'Mais um treino, mais um motivo para se gabar. Sequência atual: {sequencia} dias!',
    variables: ['pontos', 'sequencia'],
    active: true,
  },
  {
    templateId: 'fog_div_ceu',
    category: 'foguinho_achievement',
    eventKey: 'foguinho_earned',
    style: 'divertido',
    title: 'Treino {treino} na conta!',
    body: 'O foguinho não cai do céu. Mas quase. Você soma {pontos} pontos de foguinho!',
    variables: ['treino', 'pontos'],
    active: true,
  },
  {
    templateId: 'fog_mot_ontem',
    category: 'foguinho_achievement',
    eventKey: 'foguinho_earned',
    style: 'motivacional',
    title: 'Evolução confirmada, {nome}!',
    body: 'Um pouco melhor do que ontem. É assim que funciona. Já são {pontos} foguinhos!',
    variables: ['nome', 'pontos'],
    active: true,
  },
  {
    templateId: 'fog_mot_conquista',
    category: 'foguinho_achievement',
    eventKey: 'achievement_unlocked',
    style: 'motivacional',
    title: 'Conquista desbloqueada: {conquista}!',
    body: 'Parabéns, {nome}! Cada treino é um passo a mais na sua evolução.',
    variables: ['conquista', 'nome'],
    active: true,
  },
  {
    templateId: 'fog_div_nivel',
    category: 'foguinho_achievement',
    eventKey: 'level_up',
    style: 'divertido',
    title: 'Você subiu para {nivel}!',
    body: 'Respeita a história, {nome}! Agora você é {nivel} com {pontos} foguinhos acumulados.',
    variables: ['nivel', 'nome', 'pontos'],
    active: true,
  },
  {
    templateId: 'fog_mot_pr',
    category: 'foguinho_achievement',
    eventKey: 'personal_record',
    style: 'motivacional',
    title: 'Novo recorde pessoal!',
    body: 'Você superou sua melhor marca em {treino}, {nome}! Continua voando.',
    variables: ['treino', 'nome'],
    active: true,
  },

  // =========================================================================
  // 6. RODÍZIO (rodizio_*)
  // =========================================================================
  {
    templateId: 'rod_div_invite',
    category: 'rodizio',
    eventKey: 'rodizio_invite',
    style: 'divertido',
    title: 'Convite de Rodízio: {treino}',
    body: 'Sofrer acompanhado é melhor. {amigo} chamou você para treinar junto no Rodízio!',
    variables: ['treino', 'amigo'],
    active: true,
  },
  {
    templateId: 'rod_mot_invite',
    category: 'rodizio',
    eventKey: 'rodizio_invite',
    style: 'motivacional',
    title: 'Novo Rodízio com {amigo}',
    body: '{amigo} convidou você para o Rodízio {treino}. Confirme sua vaga e multiplique seus foguinhos!',
    variables: ['amigo', 'treino'],
    active: true,
  },
  {
    templateId: 'rod_div_accepted',
    category: 'rodizio',
    eventKey: 'rodizio_accepted',
    style: 'divertido',
    title: '{amigo} confirmou no Rodízio!',
    body: 'O bonde está crescendo em {treino}. Mais gente presente, mais pontos de foguinho!',
    variables: ['amigo', 'treino'],
    active: true,
  },
  {
    templateId: 'rod_iron_declined',
    category: 'rodizio',
    eventKey: 'rodizio_declined',
    style: 'ironico',
    title: '{amigo} recusou o Rodízio',
    body: '{amigo} ficou de fora de {treino}. Uma vaga livre para quem quer foguinho de verdade!',
    variables: ['amigo', 'treino'],
    active: true,
  },
  {
    templateId: 'rod_div_reminder',
    category: 'rodizio',
    eventKey: 'rodizio_reminder',
    style: 'divertido',
    title: 'Rodízio {treino} começa em breve!',
    body: 'Prepare a garrafinha: seu treino coletivo está quase na hora. Não deixe a galera esperando!',
    variables: ['treino'],
    active: true,
  },
  {
    templateId: 'rod_mot_checkin',
    category: 'rodizio',
    eventKey: 'rodizio_checkin_open',
    style: 'motivacional',
    title: 'Check-in liberado no Rodízio!',
    body: 'O check-in de {treino} está aberto agora. Confirme presença no local para garantir seus foguinhos.',
    variables: ['treino'],
    active: true,
  },
  {
    templateId: 'rod_div_reward',
    category: 'rodizio',
    eventKey: 'rodizio_reward',
    style: 'divertido',
    title: '+{pontos} foguinhos no Rodízio!',
    body: 'O foguinho não cai do céu, mas quase! Presença validada em {treino} com a galera.',
    variables: ['pontos', 'treino'],
    active: true,
  },
  {
    templateId: 'rod_mot_updated',
    category: 'rodizio',
    eventKey: 'rodizio_updated',
    style: 'motivacional',
    title: 'Atualização no Rodízio {treino}',
    body: '{amigo} ajustou detalhes de horário ou local do encontro. Confira antes de sair!',
    variables: ['treino', 'amigo'],
    active: true,
  },
  {
    templateId: 'rod_mot_cancelled',
    category: 'rodizio',
    eventKey: 'rodizio_cancelled',
    style: 'motivacional',
    title: 'Rodízio {treino} cancelado',
    body: '{amigo} cancelou o encontro. Que tal manter o ritmo com um treino hoje mesmo?',
    variables: ['treino', 'amigo'],
    active: true,
  },
  {
    templateId: 'rod_iron_missed',
    category: 'rodizio',
    eventKey: 'rodizio_missed',
    style: 'ironico',
    title: 'Rodízio encerrado sem quórum',
    body: '{treino} não bateu o mínimo de check-ins. Na próxima, chame quem não foge do ferro!',
    variables: ['treino'],
    active: true,
  },

  // =========================================================================
  // 7. INDIQUE E GANHE (referral_reward, referral_nudge)
  // =========================================================================
  {
    templateId: 'ref_div_reward',
    category: 'referral',
    eventKey: 'referral_reward',
    style: 'divertido',
    title: '+1 Foguinho por indicação!',
    body: '{amigo} entrou no ForjaFit pelo seu link. O foguinho não cai do céu, mas com amigos quase cai!',
    variables: ['amigo'],
    active: true,
  },
  {
    templateId: 'ref_mot_reward',
    category: 'referral',
    eventKey: 'referral_reward',
    style: 'motivacional',
    title: 'Indicação confirmada: +1 Foguinho!',
    body: '{amigo} concluiu o cadastro com seu convite. Mais 1 ponto somado ao seu saldo de foguinho!',
    variables: ['amigo'],
    active: true,
  },
  {
    templateId: 'ref_div_nudge',
    category: 'referral',
    eventKey: 'referral_nudge',
    style: 'divertido',
    title: 'Ganhe foguinhos convidando amigos',
    body: 'Sofrer acompanhado é melhor. Chame seus amigos pelo Indique e Ganhe e receba +1 foguinho por cadastro!',
    variables: [],
    active: true,
  },

  // =========================================================================
  // 8. MISSÕES & NOVIDADES (default disabled)
  // =========================================================================
  {
    templateId: 'mis_mot_desafio',
    category: 'missions',
    eventKey: 'mission_available',
    style: 'motivacional',
    title: 'Novo desafio disponível, {nome}!',
    body: 'Complete mais um ciclo de treinos nesta semana e acelere sua subida no ranking da temporada.',
    variables: ['nome'],
    active: true,
  },
  {
    templateId: 'new_div_novidade',
    category: 'news',
    eventKey: 'app_news',
    style: 'divertido',
    title: 'Novidade no ForjaFit',
    body: 'Preparamos recursos novos para deixar seus treinos, seu Rodízio e seus foguinhos ainda melhores.',
    variables: [],
    active: true,
  },
];

const FALLBACK_VARIABLE_VALUES: Record<string, string> = {
  nome: 'atleta',
  amigo: 'seu amigo',
  pontos: '1',
  sequencia: '1',
  treino: 'de hoje',
  conquista: 'nova medalha',
  nivel: 'novo nível',
};

export function interpolateVariables(
  template: string,
  variables: InterpolationVariables = {},
): string {
  const replaced = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    const rawVal = (variables as Record<string, unknown>)[key];
    if (rawVal !== undefined && rawVal !== null && String(rawVal).trim().length > 0) {
      return String(rawVal).trim();
    }
    return FALLBACK_VARIABLE_VALUES[key] ?? '';
  });
  return replaced.replace(/\s{2,}/g, ' ').replace(/\s+([,!?.:])/g, '$1').trim();
}

export function extractTemplateVariables(title: string, body: string): string[] {
  const found = new Set<string>();
  const combined = `${title} ${body}`;
  const regex = /\{([a-zA-Z0-9_]+)\}/g;
  let match: RegExpExecArray | null = regex.exec(combined);
  while (match) {
    const key = match[1].toLowerCase();
    if ((SUPPORTED_TEMPLATE_VARIABLES as readonly string[]).includes(key)) {
      found.add(key);
    }
    match = regex.exec(combined);
  }
  return Array.from(found);
}

/**
 * Resolves preferred communication styles according to user personality AND event context.
 * Adaptive matrix:
 * - Day 1 absent -> motivacional (gentle encouragement)
 * - Days 2–3 absent -> irônico/divertido (unless user explicitly chose motivacional)
 * - 4+ days absent -> motivacional/acolhedor (supportive comeback, never harsh sarcasm)
 * - Workout completed / Achievement / PR -> comemorativo (divertido + motivacional)
 * - Friend activity -> competitivo/divertido (or motivacional if chosen)
 */
export function resolveAdaptiveStyles(
  personality: NotificationPersonality,
  eventKey: string,
): NotificationStyle[] {
  if (eventKey === 'inactivity_day1' || eventKey === 'inactivity_long') {
    return ['motivacional'];
  }

  if (eventKey === 'inactivity_mid') {
    if (personality === 'motivacional') return ['motivacional', 'divertido'];
    if (personality === 'ironico') return ['ironico', 'divertido'];
    return ['ironico', 'divertido'];
  }

  if (
    eventKey === 'foguinho_earned' ||
    eventKey === 'achievement_unlocked' ||
    eventKey === 'level_up' ||
    eventKey === 'personal_record'
  ) {
    if (personality === 'motivacional') return ['motivacional', 'divertido'];
    return ['divertido', 'motivacional'];
  }

  if (eventKey === 'friend_workout' || eventKey === 'friend_workout_grouped') {
    if (personality === 'motivacional') return ['motivacional', 'divertido'];
    if (personality === 'ironico') return ['ironico', 'divertido'];
    return ['divertido', 'ironico'];
  }

  if (personality === 'ironico') {
    return ['ironico', 'divertido'];
  }
  if (personality === 'motivacional') {
    return ['motivacional'];
  }
  // equilibrado (default): blends all 3 styles organically
  return ['divertido', 'ironico', 'motivacional'];
}

export interface SelectTemplateOptions {
  eventKey: string;
  personality: NotificationPersonality;
  variables?: InterpolationVariables;
  recentTemplateIds?: string[];
  templates?: NotificationTemplateDef[];
  randomFn?: () => number;
}

export interface RenderedNotificationCopy {
  templateId: string;
  category: NotificationCategory;
  eventKey: string;
  tone: NotificationStyle;
  title: string;
  body: string;
}

export function mergeTemplateCatalog(
  overrides: NotificationTemplateDef[] = [],
): NotificationTemplateDef[] {
  const byId = new Map<string, NotificationTemplateDef>();
  for (const tpl of DEFAULT_NOTIFICATION_TEMPLATES) {
    byId.set(tpl.templateId, { ...tpl, isCustom: false });
  }
  for (const ov of overrides) {
    const isDefault = byId.has(ov.templateId);
    byId.set(ov.templateId, {
      ...ov,
      isCustom: !isDefault,
    });
  }
  return Array.from(byId.values());
}

export function selectDynamicTemplate(
  options: SelectTemplateOptions,
): RenderedNotificationCopy | null {
  const catalog = options.templates ?? DEFAULT_NOTIFICATION_TEMPLATES;
  const activeForEvent = catalog.filter(
    (tpl) => tpl.active && tpl.eventKey === options.eventKey,
  );
  if (activeForEvent.length === 0) return null;

  const preferredStyles = resolveAdaptiveStyles(options.personality, options.eventKey);
  const styleMatched = activeForEvent.filter((tpl) => preferredStyles.includes(tpl.style));
  const candidatePool = styleMatched.length > 0 ? styleMatched : activeForEvent;

  const recentIds = options.recentTemplateIds ?? [];
  const lastSentId = recentIds[0] ?? '';

  // Strictly avoid repeating any recently sent template when alternatives exist
  let filtered = candidatePool.filter((tpl) => !recentIds.includes(tpl.templateId));
  if (filtered.length === 0) {
    // At minimum, avoid immediate consecutive repeat
    filtered = candidatePool.filter((tpl) => tpl.templateId !== lastSentId);
  }
  if (filtered.length === 0) {
    filtered = candidatePool;
  }

  const rand = options.randomFn ?? Math.random;
  const idx = Math.min(filtered.length - 1, Math.max(0, Math.floor(rand() * filtered.length)));
  const chosen = filtered[idx];

  const title = interpolateVariables(chosen.title, options.variables).slice(0, 100);
  const body = interpolateVariables(chosen.body, options.variables).slice(0, 300);

  return {
    templateId: chosen.templateId,
    category: chosen.category,
    eventKey: chosen.eventKey,
    tone: chosen.style,
    title: title.length >= 2 ? title : 'ForjaFit',
    body: body.length >= 2 ? body : 'Confira sua atualização no ForjaFit.',
  };
}
