import type { DifficultyLevel, WorkoutCoverKey } from '../types/gym';
import { EXPANDED_EXERCISE_LIBRARY } from './exerciseLibrary';
import heroGymImg from '../assets/images/hero_gym_training_1796766012646.jpg';
import upperBodyImg from '../assets/images/workout_upper_body_1796766013615.jpg';
import lowerBodyImg from '../assets/images/workout_lower_body_1796766015102.jpg';
import backCoreImg from '../assets/images/workout_back_core_1796766015625.jpg';
import trainerAvatarImg from '../assets/images/personal_trainer_avatar_1796766015882.jpg';

export const APP_IMAGES = {
  hero: heroGymImg,
  upper: upperBodyImg,
  lower: lowerBodyImg,
  back: backCoreImg,
  trainerAvatar: trainerAvatarImg,
} as const;

export function getCoverImage(coverKey: WorkoutCoverKey): string {
  return APP_IMAGES[coverKey] || APP_IMAGES.hero;
}

export interface ExerciseTemplate {
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  idealWeightKg: number;
  restSeconds: number;
  howTo: string;
  postureTip: string;
}

export interface StarterWorkoutTemplate {
  code: string;
  title: string;
  focus: string;
  daySchedule: string;
  notes: string;
  coverKey: WorkoutCoverKey;
  estimatedMinutes: number;
  difficulty: DifficultyLevel;
  exercises: ExerciseTemplate[];
}

export const STARTER_WORKOUTS: StarterWorkoutTemplate[] = [
  {
    code: 'A',
    title: 'Peito, Ombro e Tríceps',
    focus: 'Empurrar · Hipertrofia Superior',
    daySchedule: 'Segunda e Quinta',
    notes:
      'Faça 5 minutos de mobilidade de ombro antes de começar. Controle a fase excêntrica (descida) em 2 segundos em todos os exercícios.',
    coverKey: 'upper',
    estimatedMinutes: 50,
    difficulty: 'intermediario',
    exercises: [
      {
        name: 'Supino Reto com Barra',
        muscleGroup: 'Peitoral',
        sets: 4,
        reps: '8-10',
        idealWeightKg: 40,
        restSeconds: 90,
        howTo:
          'Deite-se no banco com os pés firmes no chão. Segure a barra um pouco além da largura dos ombros, desça de forma controlada até tocar levemente a linha média do peitoral e empurre de volta sem travar completamente os cotovelos.',
        postureTip: 'Mantenha as escápulas retraídas contra o banco e evite elevar o quadril.',
      },
      {
        name: 'Desenvolvimento com Halteres',
        muscleGroup: 'Ombros',
        sets: 3,
        reps: '10-12',
        idealWeightKg: 14,
        restSeconds: 75,
        howTo:
          'Sentado com as costas apoiadas no encosto a 85°, segure os halteres na altura das orelhas com cotovelos levemente à frente do tronco. Empurre verticalmente até quase unir os pesos no topo e desça devagar.',
        postureTip: 'Contraia o abdômen para não hiperestender a lombar durante a subida.',
      },
      {
        name: 'Tríceps Pulley com Corda',
        muscleGroup: 'Tríceps',
        sets: 3,
        reps: '12-15',
        idealWeightKg: 20,
        restSeconds: 60,
        howTo:
          'Em pé diante da polia alta, fixe os cotovelos colados ao tronco. Estenda os antebraços para baixo abrindo levemente as pontas da corda no final do movimento, segurando 1 segundo de contração.',
        postureTip: 'Mova apenas os antebraços; evite balançar os ombros para impulsionar a carga.',
      },
    ],
  },
  {
    code: 'B',
    title: 'Pernas e Glúteos',
    focus: 'Inferiores · Força e Estabilidade',
    daySchedule: 'Terça e Sexta',
    notes:
      'Priorize amplitude completa com coluna neutra. Respire fundo travando o core antes de cada repetição nos exercícios livres.',
    coverKey: 'lower',
    estimatedMinutes: 55,
    difficulty: 'intermediario',
    exercises: [
      {
        name: 'Agachamento Livre com Barra',
        muscleGroup: 'Quadríceps e Glúteos',
        sets: 4,
        reps: '8-10',
        idealWeightKg: 50,
        restSeconds: 120,
        howTo:
          'Apoie a barra sobre o trapézio, pés na largura dos ombros com pontas levemente abertas. Inicie levando o quadril para trás e flexionando os joelhos até as coxas ficarem paralelas ao solo; suba empurrando o chão pelo meio do pé.',
        postureTip: 'Alinhe os joelhos na direção das pontas dos pés e mantenha o olhar neutro à frente.',
      },
      {
        name: 'Leg Press 45°',
        muscleGroup: 'Quadríceps',
        sets: 4,
        reps: '10-12',
        idealWeightKg: 110,
        restSeconds: 90,
        howTo:
          'Posicione os pés no centro da plataforma na largura do quadril. Destrave o aparelho, desça a plataforma até formar cerca de 90° nos joelhos sem tirar a lombar do encosto e empurre sem estender totalmente os joelhos.',
        postureTip: 'Nunca tire o glúteo ou a lombar do banco no ponto mais baixo do movimento.',
      },
      {
        name: 'Stiff com Halteres',
        muscleGroup: 'Posterior de Coxa',
        sets: 3,
        reps: '10-12',
        idealWeightKg: 24,
        restSeconds: 75,
        howTo:
          'Em pé com joelhos levemente flexionados e halteres próximos às coxas, projete o quadril para trás mantendo a coluna reta até sentir alongar bem a parte posterior das coxas. Retorne contraindo os glúteos.',
        postureTip: 'Deslize os halteres rente às pernas e mantenha os ombros encaixados para trás.',
      },
    ],
  },
  {
    code: 'C',
    title: 'Costas, Bíceps e Core',
    focus: 'Puxar · Postura e Definição',
    daySchedule: 'Quarta e Sábado',
    notes:
      'Pense em puxar com os cotovelos, não apenas com as mãos. Faça pausa breve no pico de contração das puxadas.',
    coverKey: 'back',
    estimatedMinutes: 50,
    difficulty: 'intermediario',
    exercises: [
      {
        name: 'Puxada Frontal Aberta',
        muscleGroup: 'Dorsais',
        sets: 4,
        reps: '10-12',
        idealWeightKg: 45,
        restSeconds: 75,
        howTo:
          'Sentado com os joelhos presos sob o apoio, segure a barra em pegada pronada aberta. Puxe a barra em direção à parte superior do peito levando os cotovelos para baixo e para trás; retorne alongando os ombros.',
        postureTip: 'Incline o tronco apenas levemente (10°–15°) sem usar impulso da lombar.',
      },
      {
        name: 'Remada Curvada Unilateral',
        muscleGroup: 'Costas Médias',
        sets: 3,
        reps: '10-12',
        idealWeightKg: 18,
        restSeconds: 60,
        howTo:
          'Apoie uma mão e o joelho do mesmo lado no banco reto. Com a coluna paralela ao chão, puxe o halter em direção à linha do quadril mantendo o cotovelo próximo ao corpo e desça controladamente.',
        postureTip: 'Evite girar o tronco ao subir o peso; mantenha os ombros nivelados.',
      },
      {
        name: 'Rosca Direta com Halteres',
        muscleGroup: 'Bíceps',
        sets: 3,
        reps: '10-12',
        idealWeightKg: 12,
        restSeconds: 60,
        howTo:
          'Em pé com postura ereta e halteres ao lado do corpo, flexione os cotovelos elevando os pesos até a altura dos ombros com as palmas voltadas para cima. Desça em 2 segundos sem soltar a tensão.',
        postureTip: 'Mantenha os cotovelos estáveis ao lado do tronco sem projetá-los para frente.',
      },
    ],
  },
];

export const EXERCISE_LIBRARY: ExerciseTemplate[] = EXPANDED_EXERCISE_LIBRARY;

