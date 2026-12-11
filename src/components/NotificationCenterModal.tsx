import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Dumbbell,
  Flame,
  Gift,
  MapPin,
  Settings2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  NotificationCategory,
  NotificationSettings,
  NotificationStyle,
  RotisserieNotification,
} from '../types/gym';
import {
  groupNotificationsForDisplay,
  type DisplayNotificationItem,
} from '../lib/notificationService';

interface NotificationCenterModalProps {
  open: boolean;
  onClose: () => void;
  notifications: RotisserieNotification[];
  settings: NotificationSettings | null;
  onMarkIdsRead: (ids: string[]) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onNavigateDeepLink: (deepLink: string) => void;
  onOpenSettings: () => void;
}

type FilterKey = 'all' | 'unread' | 'treinos' | 'social' | 'foguinho';

const TONE_LABELS: Record<NotificationStyle, { label: string; className: string }> = {
  ironico: {
    label: 'Irônico',
    className: 'bg-[#F59E0B]/15 text-amber-700 dark:text-[#F59E0B] border-[#F59E0B]/30',
  },
  motivacional: {
    label: 'Motivacional',
    className: 'bg-[#0D9488]/15 text-teal-700 dark:text-[#14B8A6] border-[#0D9488]/30',
  },
  divertido: {
    label: 'Divertido',
    className: 'bg-[#D94618]/15 text-[#D94618] border-[#D94618]/30',
  },
};

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'ontem';
  if (diffDays < 7) return `há ${diffDays}d`;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(
    new Date(ms),
  );
}

function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'workout_reminder':
    case 'workout_unfinished':
    case 'inactivity':
      return { Icon: Dumbbell, bg: 'bg-[#D94618]/15 text-[#D94618]' };
    case 'friend_activity':
      return { Icon: Users, bg: 'bg-[#0D9488]/15 text-[#0D9488]' };
    case 'rodizio':
      return { Icon: MapPin, bg: 'bg-[#D94618]/15 text-[#D94618]' };
    case 'referral':
      return { Icon: Gift, bg: 'bg-[#F59E0B]/15 text-amber-600 dark:text-[#F59E0B]' };
    case 'foguinho_achievement':
      return { Icon: Flame, bg: 'bg-[#F59E0B]/15 text-amber-600 dark:text-[#F59E0B]' };
    default:
      return { Icon: Sparkles, bg: 'bg-zinc-200/80 dark:bg-white/10 text-zinc-600 dark:text-zinc-300' };
  }
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  open,
  onClose,
  notifications,
  settings,
  onMarkIdsRead,
  onMarkAllRead,
  onNavigateDeepLink,
  onOpenSettings,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');

  const displayItems = useMemo(
    () => groupNotificationsForDisplay(notifications, settings),
    [notifications, settings],
  );

  const unreadCount = useMemo(
    () => displayItems.filter((item) => !item.read).length,
    [displayItems],
  );

  const filteredItems = useMemo(() => {
    switch (filter) {
      case 'unread':
        return displayItems.filter((item) => !item.read);
      case 'treinos':
        return displayItems.filter((item) =>
          ['workout_reminder', 'workout_unfinished', 'inactivity'].includes(item.category),
        );
      case 'social':
        return displayItems.filter((item) =>
          ['friend_activity', 'rodizio'].includes(item.category),
        );
      case 'foguinho':
        return displayItems.filter((item) =>
          ['foguinho_achievement', 'referral', 'missions'].includes(item.category),
        );
      default:
        return displayItems;
    }
  }, [displayItems, filter]);

  if (!open) return null;

  const handleItemClick = async (item: DisplayNotificationItem) => {
    if (!item.read) {
      await onMarkIdsRead(item.underlyingIds);
    }
    onClose();
    if (item.deepLink) {
      onNavigateDeepLink(item.deepLink);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D94618]/15 border border-[#D94618]/25 flex items-center justify-center text-[#D94618]">
              <Bell className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                  Central de Notificações
                </h2>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#D94618] text-white text-[10px] font-bold">
                    {unreadCount} {unreadCount === 1 ? 'nova' : 'novas'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Tom atual:{' '}
                <span className="text-[#111317] dark:text-zinc-100 font-semibold">
                  {settings?.personality === 'ironico'
                    ? 'Irônico'
                    : settings?.personality === 'motivacional'
                      ? 'Motivacional'
                      : 'Equilibrado'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              title="Configurar notificações"
              className="p-2 rounded-xl bg-zinc-100 dark:bg-white/5 hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar central de notificações"
              className="p-2 rounded-xl bg-zinc-100 dark:bg-white/5 hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter bar & Mark all read */}
        <div className="px-5 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-[#111317]/60">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'unread', label: 'Não lidas' },
                { id: 'treinos', label: 'Treinos' },
                { id: 'social', label: 'Social' },
                { id: 'foguinho', label: 'Foguinho' },
              ] as { id: FilterKey; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#D94618] text-white'
                    : 'bg-white dark:bg-white/5 border border-zinc-200/80 dark:border-transparent text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkAllRead()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] hover:underline transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Marcar tudo como lido
            </button>
          )}
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {filteredItems.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-white/5 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center mx-auto mb-3 text-zinc-400">
                <Bell className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                {filter === 'unread' ? 'Nenhuma notificação pendente' : 'Tudo tranquilo por aqui'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs mx-auto">
                Avisos de treino, atividades dos amigos, Rodízio, Foguinho e indicações aparecerão
                aqui com o estilo que você escolher.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-white/5 hover:bg-zinc-200 dark:hover:bg-white/10 border border-zinc-200/80 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100 transition-colors cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5 text-[#D94618]" />
                Personalizar tom e horários
              </button>
            </div>
          ) : (
            filteredItems.map((item) => {
              const { Icon, bg } = getCategoryIcon(item.category);
              const toneStyle = item.tone ? TONE_LABELS[item.tone] : null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleItemClick(item)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                    item.read
                      ? 'bg-zinc-50/70 dark:bg-[#111317]/60 border-zinc-200/70 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 opacity-80'
                      : 'bg-white dark:bg-[#1B1F2A] border-[#D94618]/35 hover:border-[#D94618]/60 shadow-xs'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${bg}`}>
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#111317] dark:text-zinc-100 leading-snug">
                        {item.title}
                      </p>
                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 shrink-0 font-medium">
                        {formatRelativeTime(item.createdAtMs)}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
                      {item.body}
                    </p>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {toneStyle && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${toneStyle.className}`}
                        >
                          {toneStyle.label}
                        </span>
                      )}
                      {item.groupedCount > 1 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-white/5 text-zinc-600 dark:text-zinc-400 text-[10px] font-semibold">
                          {item.groupedCount} atividades agrupadas
                        </span>
                      )}
                      {!item.read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D94618] ml-auto" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#111317]/80 flex items-center justify-between gap-2">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Máx. 3 lembretes comportamentais por dia • Sem spam
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="text-xs font-semibold text-[#D94618] hover:underline transition-colors cursor-pointer"
          >
            Configurar →
          </button>
        </div>
      </div>
    </div>
  );
};
