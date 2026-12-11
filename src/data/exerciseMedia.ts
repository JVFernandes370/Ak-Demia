import { EXPANDED_EXERCISE_LIBRARY, type ExerciseClassId } from './exerciseLibrary';

export const EXERCISE_IMAGE_BASE_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

// Verified 2-frame demonstration pairs (0.jpg = start position, 1.jpg = peak execution)
// sourced from the public-domain yuhonas/free-exercise-db catalog.
export const EXERCISE_MEDIA_BY_ID: Record<string, readonly [string, string]> = {
  // Peitoral
  peito_supino_reto_barra: [
    'Barbell_Bench_Press_-_Medium_Grip/0.jpg',
    'Barbell_Bench_Press_-_Medium_Grip/1.jpg',
  ],
  peito_supino_reto_halteres: ['Dumbbell_Bench_Press/0.jpg', 'Dumbbell_Bench_Press/1.jpg'],
  peito_supino_maquina: ['Machine_Bench_Press/0.jpg', 'Machine_Bench_Press/1.jpg'],
  peito_supino_inclinado_halteres: ['Incline_Dumbbell_Press/0.jpg', 'Incline_Dumbbell_Press/1.jpg'],
  peito_supino_inclinado_barra: [
    'Barbell_Incline_Bench_Press_-_Medium_Grip/0.jpg',
    'Barbell_Incline_Bench_Press_-_Medium_Grip/1.jpg',
  ],
  peito_supino_inclinado_smith: [
    'Smith_Machine_Incline_Bench_Press/0.jpg',
    'Smith_Machine_Incline_Bench_Press/1.jpg',
  ],
  peito_supino_declinado: [
    'Decline_Barbell_Bench_Press/0.jpg',
    'Decline_Barbell_Bench_Press/1.jpg',
  ],
  peito_paralelas: ['Dips_-_Chest_Version/0.jpg', 'Dips_-_Chest_Version/1.jpg'],
  peito_crucifixo_halteres: ['Dumbbell_Flyes/0.jpg', 'Dumbbell_Flyes/1.jpg'],
  peito_crossover_polia_alta: ['Cable_Crossover/0.jpg', 'Cable_Crossover/1.jpg'],
  peito_peck_deck: ['Butterfly/0.jpg', 'Butterfly/1.jpg'],
  peito_flexao_tradicional: ['Pushups/0.jpg', 'Pushups/1.jpg'],

  // Costas e Dorsais
  costas_puxada_frontal: ['Wide-Grip_Lat_Pulldown/0.jpg', 'Wide-Grip_Lat_Pulldown/1.jpg'],
  costas_puxada_triangulo: [
    'Close-Grip_Front_Lat_Pulldown/0.jpg',
    'Close-Grip_Front_Lat_Pulldown/1.jpg',
  ],
  costas_pulldown_corda: ['Straight-Arm_Pulldown/0.jpg', 'Straight-Arm_Pulldown/1.jpg'],
  costas_remada_curvada_barra: ['Bent_Over_Barbell_Row/0.jpg', 'Bent_Over_Barbell_Row/1.jpg'],
  costas_remada_baixa_polia: ['Seated_Cable_Rows/0.jpg', 'Seated_Cable_Rows/1.jpg'],
  costas_remada_cavalinho: ['T-Bar_Row_with_Handle/0.jpg', 'T-Bar_Row_with_Handle/1.jpg'],
  costas_remada_maquina: ['Leverage_Iso_Row/0.jpg', 'Leverage_Iso_Row/1.jpg'],
  costas_remada_serrote: ['One-Arm_Dumbbell_Row/0.jpg', 'One-Arm_Dumbbell_Row/1.jpg'],
  costas_remada_unilateral_polia: [
    'Seated_One-arm_Cable_Pulley_Rows/0.jpg',
    'Seated_One-arm_Cable_Pulley_Rows/1.jpg',
  ],
  costas_encolhimento_halteres: ['Dumbbell_Shrug/0.jpg', 'Dumbbell_Shrug/1.jpg'],
  costas_extensao_lombar: [
    'Hyperextensions_Back_Extensions/0.jpg',
    'Hyperextensions_Back_Extensions/1.jpg',
  ],
  costas_barra_fixa: ['Pullups/0.jpg', 'Pullups/1.jpg'],

  // Pernas
  pernas_agachamento_livre: ['Barbell_Squat/0.jpg', 'Barbell_Squat/1.jpg'],
  pernas_agachamento_smith: ['Smith_Machine_Squat/0.jpg', 'Smith_Machine_Squat/1.jpg'],
  pernas_agachamento_hack: ['Hack_Squat/0.jpg', 'Hack_Squat/1.jpg'],
  pernas_leg_press_45: ['Leg_Press/0.jpg', 'Leg_Press/1.jpg'],
  pernas_cadeira_extensora: ['Leg_Extensions/0.jpg', 'Leg_Extensions/1.jpg'],
  pernas_stiff_halteres: [
    'Stiff-Legged_Dumbbell_Deadlift/0.jpg',
    'Stiff-Legged_Dumbbell_Deadlift/1.jpg',
  ],
  pernas_terra_romeno: ['Romanian_Deadlift/0.jpg', 'Romanian_Deadlift/1.jpg'],
  pernas_mesa_flexora: ['Lying_Leg_Curls/0.jpg', 'Lying_Leg_Curls/1.jpg'],
  pernas_cadeira_flexora: ['Seated_Leg_Curl/0.jpg', 'Seated_Leg_Curl/1.jpg'],
  pernas_bulgaro: ['Split_Squat_with_Dumbbells/0.jpg', 'Split_Squat_with_Dumbbells/1.jpg'],
  pernas_afundo_halteres: ['Dumbbell_Lunges/0.jpg', 'Dumbbell_Lunges/1.jpg'],
  pernas_panturrilha_pe: ['Standing_Calf_Raises/0.jpg', 'Standing_Calf_Raises/1.jpg'],
  pernas_panturrilha_sentado: ['Seated_Calf_Raise/0.jpg', 'Seated_Calf_Raise/1.jpg'],

  // Glúteos e Quadril
  gluteos_elevacao_pelvica_barra: ['Barbell_Hip_Thrust/0.jpg', 'Barbell_Hip_Thrust/1.jpg'],
  gluteos_elevacao_pelvica_unilateral: [
    'Single_Leg_Glute_Bridge/0.jpg',
    'Single_Leg_Glute_Bridge/1.jpg',
  ],
  gluteos_coice_polia: ['Glute_Kickback/0.jpg', 'Glute_Kickback/1.jpg'],
  gluteos_abducao_polia: ['Side_Leg_Raises/0.jpg', 'Side_Leg_Raises/1.jpg'],
  gluteos_cadeira_abdutora: ['Thigh_Abductor/0.jpg', 'Thigh_Abductor/1.jpg'],
  gluteos_agachamento_sumo: ['Plie_Dumbbell_Squat/0.jpg', 'Plie_Dumbbell_Squat/1.jpg'],
  gluteos_step_up: ['Dumbbell_Step_Ups/0.jpg', 'Dumbbell_Step_Ups/1.jpg'],

  // Ombros e Deltoides
  ombros_desenvolvimento_halteres: ['Dumbbell_Shoulder_Press/0.jpg', 'Dumbbell_Shoulder_Press/1.jpg'],
  ombros_desenvolvimento_militar: ['Standing_Military_Press/0.jpg', 'Standing_Military_Press/1.jpg'],
  ombros_desenvolvimento_arnold: ['Arnold_Dumbbell_Press/0.jpg', 'Arnold_Dumbbell_Press/1.jpg'],
  ombros_elevacao_lateral_halteres: ['Side_Lateral_Raise/0.jpg', 'Side_Lateral_Raise/1.jpg'],
  ombros_elevacao_lateral_polia: [
    'Cable_Seated_Lateral_Raise/0.jpg',
    'Cable_Seated_Lateral_Raise/1.jpg',
  ],
  ombros_elevacao_frontal: ['Front_Dumbbell_Raise/0.jpg', 'Front_Dumbbell_Raise/1.jpg'],
  ombros_face_pull: ['Face_Pull/0.jpg', 'Face_Pull/1.jpg'],
  ombros_crucifixo_invertido: ['Reverse_Machine_Flyes/0.jpg', 'Reverse_Machine_Flyes/1.jpg'],

  // Braços
  bracos_rosca_direta_halteres: ['Dumbbell_Bicep_Curl/0.jpg', 'Dumbbell_Bicep_Curl/1.jpg'],
  bracos_rosca_direta_barra_w: ['EZ-Bar_Curl/0.jpg', 'EZ-Bar_Curl/1.jpg'],
  bracos_rosca_martelo: ['Hammer_Curls/0.jpg', 'Hammer_Curls/1.jpg'],
  bracos_rosca_scott: ['Preacher_Curl/0.jpg', 'Preacher_Curl/1.jpg'],
  bracos_rosca_inclinada: ['Incline_Dumbbell_Curl/0.jpg', 'Incline_Dumbbell_Curl/1.jpg'],
  bracos_triceps_pulley_corda: [
    'Triceps_Pushdown_-_Rope_Attachment/0.jpg',
    'Triceps_Pushdown_-_Rope_Attachment/1.jpg',
  ],
  bracos_triceps_pulley_barra: ['Triceps_Pushdown/0.jpg', 'Triceps_Pushdown/1.jpg'],
  bracos_triceps_testa: ['EZ-Bar_Skullcrusher/0.jpg', 'EZ-Bar_Skullcrusher/1.jpg'],
  bracos_triceps_frances: [
    'Cable_Rope_Overhead_Triceps_Extension/0.jpg',
    'Cable_Rope_Overhead_Triceps_Extension/1.jpg',
  ],
  bracos_rosca_punho: [
    'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench/0.jpg',
    'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench/1.jpg',
  ],

  // Abdômen e Core
  core_prancha_isometrica: ['Plank/0.jpg', 'Plank/1.jpg'],
  core_prancha_lateral: ['Side_Bridge/0.jpg', 'Side_Bridge/1.jpg'],
  core_roda_abdominal: ['Ab_Roller/0.jpg', 'Ab_Roller/1.jpg'],
  core_crunch_polia: ['Cable_Crunch/0.jpg', 'Cable_Crunch/1.jpg'],
  core_abdominal_supra: ['Crunches/0.jpg', 'Crunches/1.jpg'],
  core_elevacao_pernas_barra: ['Hanging_Leg_Raise/0.jpg', 'Hanging_Leg_Raise/1.jpg'],
  core_elevacao_pernas_solo: ['Flat_Bench_Lying_Leg_Raise/0.jpg', 'Flat_Bench_Lying_Leg_Raise/1.jpg'],
  core_russian_twist: ['Russian_Twist/0.jpg', 'Russian_Twist/1.jpg'],
  core_pallof_press: ['Pallof_Press_With_Rotation/0.jpg', 'Pallof_Press_With_Rotation/1.jpg'],

  // Cardio e HIIT
  cardio_caminhada_inclinada: ['Walking_Treadmill/0.jpg', 'Walking_Treadmill/1.jpg'],
  cardio_esteira_hiit: ['Running_Treadmill/0.jpg', 'Running_Treadmill/1.jpg'],
  cardio_bike_hiit: ['Bicycling_Stationary/0.jpg', 'Bicycling_Stationary/1.jpg'],
  cardio_remo_indoor: ['Rowing_Stationary/0.jpg', 'Rowing_Stationary/1.jpg'],
  cardio_kettlebell_swing: ['One-Arm_Kettlebell_Swings/0.jpg', 'One-Arm_Kettlebell_Swings/1.jpg'],
  cardio_mountain_climber: ['Mountain_Climbers/0.jpg', 'Mountain_Climbers/1.jpg'],
  cardio_pular_corda: ['Rope_Jumping/0.jpg', 'Rope_Jumping/1.jpg'],
  cardio_burpee: ['Frog_Hops/0.jpg', 'Frog_Hops/1.jpg'],

  // Funcional e Mobilidade
  func_terra_convencional: ['Barbell_Deadlift/0.jpg', 'Barbell_Deadlift/1.jpg'],
  func_agachamento_goblet: ['Goblet_Squat/0.jpg', 'Goblet_Squat/1.jpg'],
  func_farmers_walk: ['Farmers_Walk/0.jpg', 'Farmers_Walk/1.jpg'],
  func_mobilidade_ombro_toracica: ['Side-Lying_Floor_Stretch/0.jpg', 'Side-Lying_Floor_Stretch/1.jpg'],
  func_mobilidade_quadril_9090: ['90_90_Hamstring/0.jpg', '90_90_Hamstring/1.jpg'],
  func_gato_vaca: ['Cat_Stretch/0.jpg', 'Cat_Stretch/1.jpg'],
  func_alongamento_posterior: [
    'Seated_Floor_Hamstring_Stretch/0.jpg',
    'Seated_Floor_Hamstring_Stretch/1.jpg',
  ],
  func_alongamento_peitoral: [
    'Chest_Stretch_on_Stability_Ball/0.jpg',
    'Chest_Stretch_on_Stability_Ball/1.jpg',
  ],
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LIBRARY_BY_NORMALIZED_NAME = new Map(
  EXPANDED_EXERCISE_LIBRARY.map((ex) => [normalizeText(ex.name), ex.id]),
);

const KEYWORD_FALLBACK_RULES: Array<{ pattern: RegExp; libraryId: string }> = [
  // Peito
  { pattern: /supino.*inclinado.*smith/, libraryId: 'peito_supino_inclinado_smith' },
  { pattern: /supino.*inclinado.*barra/, libraryId: 'peito_supino_inclinado_barra' },
  { pattern: /supino.*inclinado/, libraryId: 'peito_supino_inclinado_halteres' },
  { pattern: /supino.*declinado/, libraryId: 'peito_supino_declinado' },
  { pattern: /supino.*maquina|chest press/, libraryId: 'peito_supino_maquina' },
  { pattern: /supino.*halter/, libraryId: 'peito_supino_reto_halteres' },
  { pattern: /supino/, libraryId: 'peito_supino_reto_barra' },
  { pattern: /crossover|cabo.*peito|polia.*peito/, libraryId: 'peito_crossover_polia_alta' },
  { pattern: /peck|voador|fly.*maquina/, libraryId: 'peito_peck_deck' },
  { pattern: /crucifixo.*invert/, libraryId: 'ombros_crucifixo_invertido' },
  { pattern: /crucifixo/, libraryId: 'peito_crucifixo_halteres' },
  { pattern: /paralela|mergulho/, libraryId: 'peito_paralelas' },
  { pattern: /flexao|push ?up/, libraryId: 'peito_flexao_tradicional' },

  // Costas
  { pattern: /barra fixa|pull ?up|chin ?up/, libraryId: 'costas_barra_fixa' },
  { pattern: /puxada.*triangulo|puxada.*neutra|puxada.*fechada/, libraryId: 'costas_puxada_triangulo' },
  { pattern: /pulldown|pullover/, libraryId: 'costas_pulldown_corda' },
  { pattern: /puxada|pulley costas/, libraryId: 'costas_puxada_frontal' },
  { pattern: /remada.*unilateral|serrote/, libraryId: 'costas_remada_serrote' },
  { pattern: /remada.*cavalinho|t bar/, libraryId: 'costas_remada_cavalinho' },
  { pattern: /remada.*baixa|remada.*polia|remada.*sentada/, libraryId: 'costas_remada_baixa_polia' },
  { pattern: /remada.*maquina|remada.*articulada/, libraryId: 'costas_remada_maquina' },
  { pattern: /remada/, libraryId: 'costas_remada_curvada_barra' },
  { pattern: /encolhimento|trapezio/, libraryId: 'costas_encolhimento_halteres' },
  { pattern: /lombar|hiperextensao|banco romano/, libraryId: 'costas_extensao_lombar' },

  // Pernas & Glúteos
  { pattern: /leg press/, libraryId: 'pernas_leg_press_45' },
  { pattern: /hack/, libraryId: 'pernas_agachamento_hack' },
  { pattern: /extensora/, libraryId: 'pernas_cadeira_extensora' },
  { pattern: /mesa flexora|flexora deitad/, libraryId: 'pernas_mesa_flexora' },
  { pattern: /flexora/, libraryId: 'pernas_cadeira_flexora' },
  { pattern: /bulgaro/, libraryId: 'pernas_bulgaro' },
  { pattern: /afundo|passada|avanco|lunge/, libraryId: 'pernas_afundo_halteres' },
  { pattern: /sumo/, libraryId: 'gluteos_agachamento_sumo' },
  { pattern: /goblet/, libraryId: 'func_agachamento_goblet' },
  { pattern: /agachamento.*smith/, libraryId: 'pernas_agachamento_smith' },
  { pattern: /agachamento|squat/, libraryId: 'pernas_agachamento_livre' },
  { pattern: /stiff/, libraryId: 'pernas_stiff_halteres' },
  { pattern: /terra romeno|rdl/, libraryId: 'pernas_terra_romeno' },
  { pattern: /levantamento terra|deadlift/, libraryId: 'func_terra_convencional' },
  { pattern: /panturrilha.*sentad|soleo/, libraryId: 'pernas_panturrilha_sentado' },
  { pattern: /panturrilha|gemeos/, libraryId: 'pernas_panturrilha_pe' },
  { pattern: /elevacao pelvica.*unilateral|ponte.*unilateral/, libraryId: 'gluteos_elevacao_pelvica_unilateral' },
  { pattern: /elevacao pelvica|hip thrust|ponte de gluteo/, libraryId: 'gluteos_elevacao_pelvica_barra' },
  { pattern: /abdutora/, libraryId: 'gluteos_cadeira_abdutora' },
  { pattern: /abducao/, libraryId: 'gluteos_abducao_polia' },
  { pattern: /coice|gluteo.*polia|gluteo.*cabo/, libraryId: 'gluteos_coice_polia' },
  { pattern: /step ?up|subida no banco/, libraryId: 'gluteos_step_up' },

  // Ombros
  { pattern: /arnold/, libraryId: 'ombros_desenvolvimento_arnold' },
  { pattern: /militar|desenvolvimento.*barra/, libraryId: 'ombros_desenvolvimento_militar' },
  { pattern: /desenvolvimento|shoulder press/, libraryId: 'ombros_desenvolvimento_halteres' },
  { pattern: /elevacao lateral.*polia|elevacao lateral.*cabo/, libraryId: 'ombros_elevacao_lateral_polia' },
  { pattern: /elevacao lateral/, libraryId: 'ombros_elevacao_lateral_halteres' },
  { pattern: /elevacao frontal/, libraryId: 'ombros_elevacao_frontal' },
  { pattern: /face pull/, libraryId: 'ombros_face_pull' },

  // Braços
  { pattern: /rosca.*martelo/, libraryId: 'bracos_rosca_martelo' },
  { pattern: /rosca.*scott/, libraryId: 'bracos_rosca_scott' },
  { pattern: /rosca.*inclinada/, libraryId: 'bracos_rosca_inclinada' },
  { pattern: /rosca.*punho|antebraco/, libraryId: 'bracos_rosca_punho' },
  { pattern: /rosca.*barra/, libraryId: 'bracos_rosca_direta_barra_w' },
  { pattern: /rosca|biceps/, libraryId: 'bracos_rosca_direta_halteres' },
  { pattern: /triceps.*testa|skullcrusher/, libraryId: 'bracos_triceps_testa' },
  { pattern: /triceps.*frances|overhead/, libraryId: 'bracos_triceps_frances' },
  { pattern: /triceps.*barra/, libraryId: 'bracos_triceps_pulley_barra' },
  { pattern: /triceps/, libraryId: 'bracos_triceps_pulley_corda' },

  // Core
  { pattern: /prancha lateral/, libraryId: 'core_prancha_lateral' },
  { pattern: /prancha|plank/, libraryId: 'core_prancha_isometrica' },
  { pattern: /roda abdominal|ab wheel/, libraryId: 'core_roda_abdominal' },
  { pattern: /crunch.*polia|abdominal.*polia/, libraryId: 'core_crunch_polia' },
  { pattern: /elevacao de pernas.*barra|hanging/, libraryId: 'core_elevacao_pernas_barra' },
  { pattern: /elevacao de pernas|infra/, libraryId: 'core_elevacao_pernas_solo' },
  { pattern: /russian|rotacao russa|obliquo/, libraryId: 'core_russian_twist' },
  { pattern: /pallof/, libraryId: 'core_pallof_press' },
  { pattern: /abdominal|crunch/, libraryId: 'core_abdominal_supra' },

  // Cardio & Funcional
  { pattern: /caminhada/, libraryId: 'cardio_caminhada_inclinada' },
  { pattern: /corrida|esteira/, libraryId: 'cardio_esteira_hiit' },
  { pattern: /bicicleta|bike|ergometrica/, libraryId: 'cardio_bike_hiit' },
  { pattern: /remo indoor|ergometro/, libraryId: 'cardio_remo_indoor' },
  { pattern: /kettlebell|swing/, libraryId: 'cardio_kettlebell_swing' },
  { pattern: /mountain|alpinista/, libraryId: 'cardio_mountain_climber' },
  { pattern: /corda/, libraryId: 'cardio_pular_corda' },
  { pattern: /burpee/, libraryId: 'cardio_burpee' },
  { pattern: /farmer|fazendeiro/, libraryId: 'func_farmers_walk' },
  { pattern: /gato|cat/, libraryId: 'func_gato_vaca' },
  { pattern: /quadril/, libraryId: 'func_mobilidade_quadril_9090' },
  { pattern: /mobilidade/, libraryId: 'func_mobilidade_ombro_toracica' },
  { pattern: /alongamento.*peito/, libraryId: 'func_alongamento_peitoral' },
  { pattern: /alongamento/, libraryId: 'func_alongamento_posterior' },
];

const CLASS_DEFAULT_MEDIA_ID: Record<ExerciseClassId, string> = {
  peito: 'peito_supino_reto_barra',
  costas: 'costas_puxada_frontal',
  pernas: 'pernas_agachamento_livre',
  gluteos: 'gluteos_elevacao_pelvica_barra',
  ombros: 'ombros_desenvolvimento_halteres',
  bracos: 'bracos_rosca_direta_halteres',
  core: 'core_prancha_isometrica',
  cardio: 'cardio_esteira_hiit',
  funcional: 'func_agachamento_goblet',
};

export interface ResolvedExerciseMedia {
  frames: [string, string];
  matchedLibraryId: string | null;
  videoSearchUrl: string;
}

export function buildExerciseVideoSearchUrl(exerciseName: string): string {
  const clean = exerciseName.trim() || 'exercício academia';
  const query = `como fazer ${clean} execução correta shorts`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function resolveExerciseMedia(
  exerciseName: string,
  muscleGroup?: string,
  libraryId?: string,
  classId?: ExerciseClassId,
): ResolvedExerciseMedia {
  let matchedId: string | null = null;

  if (libraryId && EXERCISE_MEDIA_BY_ID[libraryId]) {
    matchedId = libraryId;
  }

  if (!matchedId) {
    const normalized = normalizeText(exerciseName);
    const exactId = LIBRARY_BY_NORMALIZED_NAME.get(normalized);
    if (exactId && EXERCISE_MEDIA_BY_ID[exactId]) {
      matchedId = exactId;
    } else {
      for (const rule of KEYWORD_FALLBACK_RULES) {
        if (rule.pattern.test(normalized)) {
          matchedId = rule.libraryId;
          break;
        }
      }
    }
  }

  if (!matchedId && muscleGroup) {
    const normMuscle = normalizeText(muscleGroup);
    if (/peito|peitoral/.test(normMuscle)) matchedId = CLASS_DEFAULT_MEDIA_ID.peito;
    else if (/costa|dorsal|latissimo|trapezio|lombar/.test(normMuscle))
      matchedId = CLASS_DEFAULT_MEDIA_ID.costas;
    else if (/gluteo|quadril/.test(normMuscle)) matchedId = CLASS_DEFAULT_MEDIA_ID.gluteos;
    else if (/perna|quadriceps|posterior|coxa|panturrilha/.test(normMuscle))
      matchedId = CLASS_DEFAULT_MEDIA_ID.pernas;
    else if (/ombro|deltoide/.test(normMuscle)) matchedId = CLASS_DEFAULT_MEDIA_ID.ombros;
    else if (/biceps|triceps|braco|antebraco/.test(normMuscle))
      matchedId = CLASS_DEFAULT_MEDIA_ID.bracos;
    else if (/abdomen|core|obliquo/.test(normMuscle)) matchedId = CLASS_DEFAULT_MEDIA_ID.core;
    else if (/cardio|hiit|condicionamento/.test(normMuscle))
      matchedId = CLASS_DEFAULT_MEDIA_ID.cardio;
  }

  if (!matchedId && classId && CLASS_DEFAULT_MEDIA_ID[classId]) {
    matchedId = CLASS_DEFAULT_MEDIA_ID[classId];
  }

  const pair =
    (matchedId && EXERCISE_MEDIA_BY_ID[matchedId]) ||
    EXERCISE_MEDIA_BY_ID.peito_supino_reto_barra;

  return {
    frames: [`${EXERCISE_IMAGE_BASE_URL}${pair[0]}`, `${EXERCISE_IMAGE_BASE_URL}${pair[1]}`],
    matchedLibraryId: matchedId,
    videoSearchUrl: buildExerciseVideoSearchUrl(exerciseName),
  };
}
