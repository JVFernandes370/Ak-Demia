import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { APP_IMAGES } from '../data/starterProgram';
import { BrandLogo } from './BrandLogo';
import { ResilientImage } from './ResilientImage';

interface AuthScreenProps {
  unverifiedUser: User | null;
  onVerificationChecked: () => Promise<void>;
  hasPendingRodizioInvite?: boolean;
  pendingReferralCode?: string | null;
}

type AuthMode = 'login' | 'register' | 'reset';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Confira seus dados e tente novamente.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.';
    case 'auth/weak-password':
      return 'Escolha uma senha com pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Digite um endereço de e-mail válido.';
    case 'auth/popup-closed-by-user':
      return 'A janela de login do Google foi fechada antes da conclusão. Tente novamente.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou o pop-up do Google. Permita pop-ups para este site e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O provedor E-mail/Senha ainda precisa ser ativado no Firebase Console (Authentication → Sign-in method → E-mail/senha). Use o botão "Entrar com Google" acima para acessar imediatamente.';
    case 'auth/unauthorized-domain':
      return 'Domínio não autorizado no Firebase. No Firebase Console, acesse Authentication → Settings → Authorized domains e adicione o domínio atual do site.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    default:
      return 'Não foi possível concluir a autenticação. Tente entrar com Google ou tente novamente.';
  }
}

export function AuthScreen({
  unverifiedUser,
  onVerificationChecked,
  hasPendingRodizioInvite = false,
  pendingReferralCode = null,
}: AuthScreenProps) {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [mode, setMode] = useState<AuthMode>(pendingReferralCode ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim();
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice('Enviamos um link de redefinição de senha para o seu e-mail.');
        setMode('login');
      } else if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
        }
        await sendEmailVerification(cred.user);
        setNotice('Conta criada! Enviamos um link de confirmação para o seu e-mail.');
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(unverifiedUser);
      setNotice('Link de verificação reenviado. Confira sua caixa de entrada e spam.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B0D11] flex items-center justify-center p-5 transition-colors">
        <div className="w-full max-w-md bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <div className="mb-6">
            <BrandLogo
              size="md"
              wordmarkClassName="font-display text-lg font-bold tracking-tight text-[#111317] dark:text-zinc-100"
            />
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#111317] dark:text-zinc-100 mb-2">
            Confirme seu e-mail
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed mb-5">
            Enviamos um link de verificação para{' '}
            <span className="font-medium text-[#111317] dark:text-zinc-100">{unverifiedUser.email}</span>. Confirme seu
            endereço para sincronizar seus treinos com segurança na nuvem.
          </p>

          {pendingReferralCode && (
            <div className="mb-4 rounded-xl border border-[#D94618]/30 bg-[#D94618]/10 px-4 py-3 text-xs text-[#111317] dark:text-zinc-100">
              <p className="font-semibold text-[#D94618]">
                Indicação preservada ({pendingReferralCode}) 🔥
              </p>
              <p className="mt-0.5 text-zinc-600 dark:text-zinc-300">
                Assim que você confirmar seu e-mail, a indicação será validada automaticamente.
              </p>
            </div>
          )}

          {notice && (
            <div className="mb-4 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-4 py-3 text-xs text-teal-800 dark:text-teal-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError(null);
                try {
                  await onVerificationChecked();
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-4 h-4" />
              Já verifiquei meu e-mail
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleResendVerification}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              Reenviar e-mail de confirmação
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full min-h-[44px] px-4 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              Voltar para outra conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B0D11] flex flex-col lg:grid lg:grid-cols-12 items-stretch transition-colors">
      {/* Editorial Hero Column (Compact header on mobile, full height split on desktop) */}
      <div className="relative h-[230px] sm:h-[280px] lg:h-auto lg:min-h-screen lg:col-span-6 xl:col-span-7 shrink-0 overflow-hidden bg-[#111317]">
        <ResilientImage
          src={APP_IMAGES.hero}
          alt="Academia moderna equipada com barras e kettlebells sob iluminação natural"
          fallbackTitle="ForjaFit Studio"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/25" />

        <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-8 lg:p-14 text-white">
          <div className="flex items-center justify-between">
            <BrandLogo
              size="md"
              wordmarkClassName="font-display text-xl sm:text-2xl font-bold tracking-tight text-white"
            />
            <span className="text-[11px] sm:text-xs text-zinc-300 tracking-wide">
              Personal IA · Evolução Física
            </span>
          </div>

          <div className="max-w-xl">
            <h1
              className="font-display text-2xl sm:text-3xl lg:text-5xl font-semibold tracking-tight leading-[1.12] text-white mb-2 sm:mb-4"
              style={{ textWrap: 'balance' }}
            >
              Treinos sob medida com IA, rodízio diário e evolução antropométrica.
            </h1>
            <p className="text-xs sm:text-base text-zinc-200 leading-relaxed max-w-lg">
              Monte fichas inteligentes respeitando seu objetivo e limitações físicas, acompanhe sua
              frequência semanal e monitore cada medida corporal.
            </p>
            <div className="hidden lg:flex mt-6 pt-5 border-t border-white/15 flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-300">
              <span>Assistente Personal IA</span>
              <span aria-hidden="true">·</span>
              <span>Rodízio inteligente de treinos</span>
              <span aria-hidden="true">·</span>
              <span>Avaliação antropométrica periódica</span>
            </div>
          </div>
        </div>
      </div>

      {/* Authentication Column */}
      <div className="flex-1 -mt-5 lg:mt-0 relative z-20 lg:col-span-6 xl:col-span-5 flex items-start lg:items-center justify-center px-4 pb-8 sm:p-8 lg:p-12">
        <div className="w-full max-w-md bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-8 shadow-xs">
          <div className="mb-5">
            {hasPendingRodizioInvite && (
              <div className="mb-4 rounded-2xl border border-[#D94618]/35 bg-[#D94618]/10 px-4 py-3 text-xs text-[#111317] dark:text-zinc-100">
                <p className="font-bold text-[#D94618]">Convite para Rodízio 🔥</p>
                <p className="mt-0.5 text-zinc-600 dark:text-zinc-300">
                  Entre ou crie sua conta no ForjaFit para ver os detalhes do encontro e confirmar sua vaga!
                </p>
              </div>
            )}
            {pendingReferralCode && (
              <div className="mb-4 rounded-2xl border border-[#0D9488]/35 bg-[#0D9488]/10 px-4 py-3 text-xs text-[#111317] dark:text-zinc-100">
                <p className="font-bold text-[#0D9488]">
                  Você foi convidado para o ForjaFit 🔥
                </p>
                <p className="mt-0.5 text-zinc-600 dark:text-zinc-300">
                  Código de indicação{' '}
                  <span className="font-mono font-bold text-[#111317] dark:text-white">
                    {pendingReferralCode}
                  </span>{' '}
                  ativo. Crie sua conta com Google ou e-mail para concluir a indicação.
                </p>
              </div>
            )}
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#111317] dark:text-zinc-100 tracking-tight">
              Acesse sua conta
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Entre em um toque com sua conta Google para sincronizar seus treinos no celular e no computador.
            </p>
          </div>

          {notice && (
            <div className="mb-4 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-4 py-3 text-xs text-teal-800 dark:text-teal-200">
              {notice}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 leading-relaxed">
              {error}
            </div>
          )}

          {/* Primary Instant Google Login (Active out-of-the-box in Firebase) */}
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-60"
          >
            <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
                />
                <path
                  fill="#34A853"
                  d="M3.3 7.5l3.2 2.3C7.4 7.7 9.5 6.2 12 6.2c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2c-3.8 0-7.1 2.1-8.7 5.3z"
                />
                <path
                  fill="#FBBC05"
                  d="M12 21.8c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.8-5.6-4.2l-3.2 2.5c1.6 3.3 5 5.5 8.8 5.5z"
                />
                <path
                  fill="#4285F4"
                  d="M21.4 12.2c0-.7-.1-1.3-.2-2H12v3.9h5.4c-.3 1.4-1.1 2.5-2.1 3.2l3 2.5c1.8-1.7 3.1-4.3 3.1-7.6z"
                />
              </svg>
            </span>
            <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
          </button>

          <div className="relative my-5 flex items-center justify-center">
            <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
            <button
              type="button"
              onClick={() => {
                setShowEmailForm((prev) => !prev);
                setError(null);
              }}
              className="bg-white dark:bg-[#14171E] px-3 text-xs text-zinc-500 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
            >
              <span>ou usar e-mail e senha</span>
              {showEmailForm ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
          </div>

          {showEmailForm && (
            <div className="space-y-4">
              {mode !== 'reset' && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-[#1B1F29] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white dark:bg-[#14171E] text-[#111317] dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white dark:bg-[#14171E] text-[#111317] dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                    }`}
                  >
                    Criar conta
                  </button>
                </div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Nome completo
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex.: Mariana Oliveira"
                        className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      maxLength={120}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618]"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Senha
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setError(null);
                          }}
                          className="text-xs font-medium text-[#D94618] hover:underline cursor-pointer"
                        >
                          Esqueci minha senha
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo de 6 caracteres"
                        className="w-full min-h-[44px] pl-10 pr-12 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618]"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#111317] dark:bg-zinc-100 hover:bg-[#1B1F26] dark:hover:bg-white active:scale-[0.99] text-white dark:text-[#111317] text-sm font-medium flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {loading
                      ? 'Aguarde...'
                      : mode === 'login'
                        ? 'Entrar com e-mail'
                        : mode === 'register'
                          ? 'Cadastrar e começar'
                          : 'Enviar link de recuperação'}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className="w-full min-h-[40px] text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 cursor-pointer"
                  >
                    Voltar ao login
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
