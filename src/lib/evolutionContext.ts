import type {
  BodyMetric,
  EvolutionAiContext,
  FeelingType,
  UserProfile,
  WorkoutLog,
} from '../types/gym';

function round1(val: number): number {
  return Number(val.toFixed(1));
}

function getDateCutoffKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildEvolutionAiContext(
  metrics: BodyMetric[],
  logs: WorkoutLog[],
  profile: UserProfile,
): EvolutionAiContext {
  const sortedMetrics = [...metrics].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const latest = sortedMetrics[sortedMetrics.length - 1] || null;
  const first = sortedMetrics.length >= 2 ? sortedMetrics[0] : null;

  const effectiveHeight = latest?.heightCm || profile.heightCm || 0;
  const bmi =
    latest && effectiveHeight >= 100
      ? round1(latest.weightKg / ((effectiveHeight / 100) * (effectiveHeight / 100)))
      : undefined;

  const latestMeasurements = latest
    ? {
        weightKg: latest.weightKg,
        heightCm: effectiveHeight || undefined,
        bmi,
        bodyFatPct: latest.bodyFatPct,
        muscleMassKg: latest.muscleMassKg,
        chestCm: latest.chestCm,
        waistCm: latest.waistCm,
        hipCm: latest.hipCm,
        armCm: latest.armCm,
        thighCm: latest.thighCm,
        calfCm: latest.calfCm,
      }
    : undefined;

  const progressDeltas =
    latest && first
      ? {
          weightDeltaKg: round1(latest.weightKg - first.weightKg),
          muscleDeltaKg: round1(latest.muscleMassKg - first.muscleMassKg),
          bodyFatDeltaPct: round1(latest.bodyFatPct - first.bodyFatPct),
          waistDeltaCm: round1(latest.waistCm - first.waistCm),
        }
      : undefined;

  // Gather all meaningful observations written in Evolution (extra comorbidities, pains, health remarks)
  const seenNotes = new Set<string>();
  const evolutionNotes: string[] = [];
  for (let i = sortedMetrics.length - 1; i >= 0; i -= 1) {
    const rawNote = (sortedMetrics[i].notes || '').trim();
    if (!rawNote) continue;
    if (/^avalia[çc][ãa]o inicial \(peso e altura\)$/i.test(rawNote)) continue;
    const key = rawNote.toLowerCase();
    if (seenNotes.has(key)) continue;
    seenNotes.add(key);
    evolutionNotes.push(`[${sortedMetrics[i].dateKey}] ${rawNote.slice(0, 200)}`);
    if (evolutionNotes.length >= 6) break;
  }

  // Analyze real training rhythm from logs
  const cutoff30 = getDateCutoffKey(30);
  const sortedLogsDesc = [...logs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const recentLogs = sortedLogsDesc.filter((l) => l.dateKey >= cutoff30);
  const sampleLogs = recentLogs.length > 0 ? recentLogs : sortedLogsDesc.slice(0, 12);

  const avgWorkoutsPerWeek =
    recentLogs.length > 0 ? round1((recentLogs.length / 30) * 7) : 0;

  const avgDurationMinutes =
    sampleLogs.length > 0
      ? Math.round(
          sampleLogs.reduce((acc, l) => acc + (Number(l.durationMinutes) || 0), 0) /
            sampleLogs.length,
        )
      : null;

  const feelingCounts: Record<FeelingType, number> = {
    otimo: 0,
    bom: 0,
    intenso: 0,
    cansado: 0,
  };
  for (const log of sampleLogs) {
    if (log.feeling && log.feeling in feelingCounts) {
      feelingCounts[log.feeling] += 1;
    }
  }

  let predominantFeeling: FeelingType | null = null;
  let maxCount = 0;
  (Object.keys(feelingCounts) as FeelingType[]).forEach((feeling) => {
    if (feelingCounts[feeling] > maxCount) {
      maxCount = feelingCounts[feeling];
      predominantFeeling = feeling;
    }
  });

  const tiredOrIntenseCount = feelingCounts.cansado + feelingCounts.intenso;
  const tiredOrIntenseRatioPct =
    sampleLogs.length > 0 ? Math.round((tiredOrIntenseCount / sampleLogs.length) * 100) : 0;

  return {
    assessmentsCount: sortedMetrics.length,
    latestAssessmentDate: latest?.dateKey,
    latestMeasurements,
    progressDeltas,
    evolutionNotes,
    trainingRhythm: {
      totalWorkoutsLogged: logs.length,
      workoutsLast30Days: recentLogs.length,
      avgWorkoutsPerWeek,
      avgDurationMinutes,
      predominantFeeling,
      tiredOrIntenseRatioPct,
      lastWorkoutDate: sortedLogsDesc[0]?.dateKey,
    },
  };
}

export function formatEvolutionSyncLabel(ctx: EvolutionAiContext): string {
  const parts: string[] = [];
  if (ctx.assessmentsCount > 0) {
    parts.push(`${ctx.assessmentsCount} ${ctx.assessmentsCount === 1 ? 'avaliação' : 'avaliações'}`);
  }
  if (ctx.trainingRhythm.totalWorkoutsLogged > 0) {
    parts.push(
      `${ctx.trainingRhythm.totalWorkoutsLogged} ${
        ctx.trainingRhythm.totalWorkoutsLogged === 1 ? 'treino registrado' : 'treinos registrados'
      }`,
    );
  }
  if (ctx.evolutionNotes.length > 0) {
    parts.push(
      `${ctx.evolutionNotes.length} ${ctx.evolutionNotes.length === 1 ? 'observação' : 'observações'}`,
    );
  }
  if (parts.length === 0) {
    return 'Usando perfil e questionário atual';
  }
  return `Evolução lida: ${parts.join(' · ')}`;
}

/**
 * Composes general notes, stretching guidance, and optional pre/post cardio into a clean string
 * that fits safely inside Firestore's 400-character workout notes limit.
 */
export function composeWorkoutNotesWithGuides(
  baseNotes?: string,
  stretchingGuide?: string,
  optionalCardio?: string,
): string {
  const cleanBase = (baseNotes || '').trim().replace(/\s+/g, ' ');
  const cleanStretch = (stretchingGuide || '').trim().replace(/\s+/g, ' ');
  const cleanCardio = (optionalCardio || '').trim().replace(/\s+/g, ' ');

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

export interface ParsedWorkoutNotesGuides {
  generalNote: string;
  stretchingGuide: string;
  optionalCardio: string;
}

export function parseWorkoutNotesGuides(notes?: string): ParsedWorkoutNotesGuides {
  const raw = (notes || '').trim();
  if (!raw) {
    return { generalNote: '', stretchingGuide: '', optionalCardio: '' };
  }

  const parts = raw.split(/\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
  let generalNote = '';
  let stretchingGuide = '';
  let optionalCardio = '';

  for (const part of parts) {
    if (/^alongamento\s*:/i.test(part)) {
      stretchingGuide = part.replace(/^alongamento\s*:\s*/i, '').trim();
    } else if (/^c[áa]rdio\s*(?:opcional|simples)?\s*:/i.test(part)) {
      optionalCardio = part.replace(/^c[áa]rdio\s*(?:opcional|simples)?\s*:\s*/i, '').trim();
    } else {
      generalNote = generalNote ? `${generalNote} ${part}` : part;
    }
  }

  return { generalNote, stretchingGuide, optionalCardio };
}
