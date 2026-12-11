const FEELING_LABELS_PT: Record<string, string> = {
  otimo: 'Ótimo ritmo',
  bom: 'Consistente',
  intenso: 'Muito intenso',
  cansado: 'Desgastante / cansado',
};

function cleanNum(val: unknown, min: number, max: number): number | null {
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Number(num.toFixed(1));
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

/**
 * Sanitizes evolutionContext sent from the client (sourced from the Evolução tab:
 * anthropometric measurements, deltas, extra observations/comorbidities, and training pace)
 * and formats structured Portuguese lines for Gemini prompts.
 */
export function formatEvolutionContextForPrompt(rawEvolution: unknown): {
  lines: string[];
  hasExtraEvolutionNotes: boolean;
} {
  if (!rawEvolution || typeof rawEvolution !== 'object') {
    return { lines: [], hasExtraEvolutionNotes: false };
  }

  const evo = rawEvolution as Record<string, unknown>;
  const lines: string[] = [];

  const assessmentsCount = cleanNum(evo.assessmentsCount, 0, 500) ?? 0;
  const latestDate = cleanStr(evo.latestAssessmentDate, 20);

  if (evo.latestMeasurements && typeof evo.latestMeasurements === 'object') {
    const m = evo.latestMeasurements as Record<string, unknown>;
    const metricParts: string[] = [];

    const weightKg = cleanNum(m.weightKg, 25, 300);
    const heightCm = cleanNum(m.heightCm, 100, 250);
    const bmi = cleanNum(m.bmi, 10, 70);
    const bodyFatPct = cleanNum(m.bodyFatPct, 3, 65);
    const muscleMassKg = cleanNum(m.muscleMassKg, 15, 150);
    const chestCm = cleanNum(m.chestCm, 40, 200);
    const waistCm = cleanNum(m.waistCm, 40, 200);
    const hipCm = cleanNum(m.hipCm, 40, 200);
    const armCm = cleanNum(m.armCm, 15, 80);
    const thighCm = cleanNum(m.thighCm, 25, 120);
    const calfCm = cleanNum(m.calfCm, 15, 80);

    if (weightKg !== null) metricParts.push(`Peso ${weightKg}kg`);
    if (heightCm !== null) metricParts.push(`Altura ${heightCm}cm`);
    if (bmi !== null) metricParts.push(`IMC ${bmi}`);
    if (bodyFatPct !== null) metricParts.push(`Gordura corporal ${bodyFatPct}%`);
    if (muscleMassKg !== null) metricParts.push(`Massa muscular ${muscleMassKg}kg`);
    if (chestCm !== null) metricParts.push(`Peito/Tórax ${chestCm}cm`);
    if (waistCm !== null) metricParts.push(`Cintura ${waistCm}cm`);
    if (hipCm !== null) metricParts.push(`Quadril ${hipCm}cm`);
    if (armCm !== null) metricParts.push(`Braço ${armCm}cm`);
    if (thighCm !== null) metricParts.push(`Coxa ${thighCm}cm`);
    if (calfCm !== null) metricParts.push(`Panturrilha ${calfCm}cm`);

    if (metricParts.length > 0) {
      lines.push(
        `Medidas antropométricas da aba Evolução (${assessmentsCount} avaliações${latestDate ? `, última em ${latestDate}` : ''}): ${metricParts.join(', ')}.`,
      );
    }
  }

  if (evo.progressDeltas && typeof evo.progressDeltas === 'object') {
    const d = evo.progressDeltas as Record<string, unknown>;
    const deltaParts: string[] = [];

    const weightDelta = cleanNum(d.weightDeltaKg, -150, 150);
    const muscleDelta = cleanNum(d.muscleDeltaKg, -80, 80);
    const fatDelta = cleanNum(d.bodyFatDeltaPct, -50, 50);
    const waistDelta = cleanNum(d.waistDeltaCm, -100, 100);

    const fmt = (v: number, unit: string) => `${v > 0 ? '+' : ''}${v}${unit}`;
    if (weightDelta !== null) deltaParts.push(`Peso ${fmt(weightDelta, 'kg')}`);
    if (muscleDelta !== null) deltaParts.push(`Massa muscular ${fmt(muscleDelta, 'kg')}`);
    if (fatDelta !== null) deltaParts.push(`Gordura ${fmt(fatDelta, '%')}`);
    if (waistDelta !== null) deltaParts.push(`Cintura ${fmt(waistDelta, 'cm')}`);

    if (deltaParts.length > 0) {
      lines.push(`Tendência registrada na Evolução (primeira vs última avaliação): ${deltaParts.join(', ')}.`);
    }
  }

  const rawNotes = Array.isArray(evo.evolutionNotes) ? evo.evolutionNotes : [];
  const cleanNotes = rawNotes
    .map((n) => cleanStr(n, 220))
    .filter(Boolean)
    .slice(0, 6);

  if (cleanNotes.length > 0) {
    lines.push(
      `OBSERVAÇÕES E COMORBIDADES EXTRAS ESCRITAS NA ABA EVOLUÇÃO (LEVAR EM CONTA COM PRIORIDADE DE SEGURANÇA E ADAPTAÇÃO): ${cleanNotes.join(' | ')}`,
    );
  }

  if (evo.trainingRhythm && typeof evo.trainingRhythm === 'object') {
    const r = evo.trainingRhythm as Record<string, unknown>;
    const totalLogged = cleanNum(r.totalWorkoutsLogged, 0, 5000) ?? 0;
    const last30 = cleanNum(r.workoutsLast30Days, 0, 120) ?? 0;
    const avgPerWeek = cleanNum(r.avgWorkoutsPerWeek, 0, 14) ?? 0;
    const avgDuration = cleanNum(r.avgDurationMinutes, 5, 240);
    const feelingKey = cleanStr(r.predominantFeeling, 20);
    const tiredRatio = cleanNum(r.tiredOrIntenseRatioPct, 0, 100) ?? 0;

    if (totalLogged > 0) {
      const rhythmParts: string[] = [
        `${totalLogged} treinos concluídos no histórico`,
        `${last30} nos últimos 30 dias (ritmo real de ~${avgPerWeek}x/semana)`,
      ];
      if (avgDuration !== null) rhythmParts.push(`duração média real de ${Math.round(avgDuration)} min`);
      if (feelingKey && FEELING_LABELS_PT[feelingKey]) {
        rhythmParts.push(`sensação predominante: ${FEELING_LABELS_PT[feelingKey]}`);
      }
      if (tiredRatio >= 45) {
        rhythmParts.push(
          `ATENÇÃO AO RITMO: ${Math.round(tiredRatio)}% dos treinos recentes foram sentidos como intensos/desgastantes — dosar volume e recuperação para não sobrecarregar o aluno`,
        );
      }
      lines.push(`Ritmo real de treinos na aba Evolução: ${rhythmParts.join('; ')}.`);
    }
  }

  return {
    lines,
    hasExtraEvolutionNotes: cleanNotes.length > 0,
  };
}
