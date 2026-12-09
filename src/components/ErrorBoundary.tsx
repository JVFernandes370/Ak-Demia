import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Ocorreu um erro inesperado ao processar os dados.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        if (String(parsed.error).includes('Quota exceeded')) {
          readable =
            'O limite diário de uso gratuito do banco de dados foi atingido. O limite será renovado automaticamente amanhã.';
        } else if (String(parsed.error).includes('Missing or insufficient permissions')) {
          readable =
            'Sem permissão para concluir esta operação. Verifique se sua conta está autenticada e com e-mail verificado.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B0D11] flex items-center justify-center p-5">
          <div className="w-full max-w-md bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200 dark:border-zinc-800 p-7 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#D94618]/10 text-[#D94618] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-[#111317] dark:text-zinc-100 mb-2">
              Algo interrompeu seu treino
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#1B1F26] dark:hover:bg-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
