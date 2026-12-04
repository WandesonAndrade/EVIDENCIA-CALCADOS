import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
  User, 
  Shield, 
  Lock, 
  Phone, 
  UserCheck, 
  Eye, 
  EyeOff, 
  ChevronRight, 
  ShoppingBag, 
  LogOut, 
  Sparkles, 
  CheckCircle2, 
  Loader2,
  Mail,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { UserProfile } from '../types';
import { emailLinkAuthService } from '../services/emailLinkAuthService';
import { 
  checkCpfPreRegistration, 
  isValidCpf, 
  getFriendlyAuthErrorMessage 
} from '../features/cpf-auth';

interface AuthScreenProps {
  mode?: 'customer' | 'admin';
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ mode = 'customer' }) => {
  const { 
    currentUser, 
    currentAdminUser, 
    loginWithCpf, 
    registerWithCpf, 
    activateErpAccount,
    requestPasswordReset,
    loginWithGoogle, 
    logout, 
    setCurrentView, 
    theme 
  } = useApp();

  const isDark = theme === 'dark';

  const activeUser = currentAdminUser || currentUser;
  const isUserCollaborator = (u: UserProfile | null): boolean => {
    if (!u) return false;
    return Boolean(u.role === 'admin' || u.role === 'seller' || u.isAuthorizedCollaborator);
  };

  const [authorizedUser, setAuthorizedUser] = useState<UserProfile | null>(activeUser);
  const [showChoiceScreen, setShowChoiceScreen] = useState<boolean>(isUserCollaborator(activeUser));

  // --- CPF PROGRESSIVE AUTH STATES ---
  const [step, setStep] = useState<'cpf' | 'password' | 'register' | 'first_access' | 'forgot_password'>('cpf');
  const [cpf, setCpf] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [name, setName] = useState('');
  const [emailReal, setEmailReal] = useState('');
  const [telefone, setTelefone] = useState('');
  const [dob, setDob] = useState('');
  const [maskedErpName, setMaskedErpName] = useState('');
  const [erpUnavailable, setErpUnavailable] = useState(false);
  const [isPreRegistered, setIsPreRegistered] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [identifiedUserName, setIdentifiedUserName] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessingLink, setIsProcessingLink] = useState(false);

  // Formatação em tempo real do CPF (000.000.000-00)
  const formatCPF = (val: string): string => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  };

  // Formatação em tempo real do Telefone (00) 00000-0000
  const formatPhone = (val: string): string => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 2) return digits;
    if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  };

  // Formatação em tempo real da Data de Nascimento (DD/MM/AAAA)
  const formatDOB = (val: string): string => {
    const digits = val.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  };

  const processPostAuth = (user: UserProfile | null) => {
    if (isUserCollaborator(user)) {
      setAuthorizedUser(user);
      setShowChoiceScreen(true);
    } else {
      setCurrentView('home');
    }
  };

  // Intercepta retorno silencioso caso o usuário abra um link de autenticação de e-mail
  useEffect(() => {
    if (typeof window !== 'undefined' && emailLinkAuthService.isAuthEmailLink()) {
      const handleEmailLinkReturn = async () => {
        try {
          setIsProcessingLink(true);
          setErrorMessage('');
          const user = await emailLinkAuthService.completeQuickAccessLogin();
          setSuccessMessage('Acesso realizado com sucesso! Redirecionando...');
          setTimeout(() => {
            processPostAuth(user);
          }, 600);
        } catch (error: any) {
          console.error("Erro no retorno de autenticação:", error);
          setErrorMessage(error.message || 'Falha ao autenticar.');
        } finally {
          setIsProcessingLink(false);
        }
      };

      handleEmailLinkReturn();
    }
  }, []);

  // 1. Etapa de Verificação Unificada do CPF
  const handleCheckCpf = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setErpUnavailable(false);

    const cpfLimpo = cpf.replace(/\D/g, '');
    if (!isValidCpf(cpfLimpo)) {
      setErrorMessage('Por favor, digite um CPF válido contendo 11 dígitos.');
      return;
    }

    try {
      setIsLoading(true);
      const checkResult = await checkCpfPreRegistration(cpfLimpo);

      if (checkResult.status === 'already_registered') {
        // Já tem cadastro no site -> Solicita senha
        setIdentifiedUserName(checkResult.name || '');
        setStep('password');
      } else if (checkResult.status === 'pre_registered_pending') {
        // Cliente pré-cadastrado no Firestore -> Pré-preenche o nome e pede e-mail real e senha
        setIdentifiedUserName(checkResult.name || '');
        setName(checkResult.name || '');
        setIsPreRegistered(true);
        setStep('register');
        setSuccessMessage('Cliente pré-cadastrado identificado! Confirme seu e-mail e crie sua senha.');
      } else if (checkResult.status === 'erp_first_access') {
        if (checkResult.locked) {
          setErrorMessage(
            checkResult.message || 'Por segurança, o acesso para este CPF está temporariamente suspenso.'
          );
          return;
        }
        // Cliente da loja física (MobLink ERP) -> Confirma data de nascimento + e-mail real + senha
        setMaskedErpName(checkResult.maskedName || 'Cliente Evidência');
        setDob('');
        setEmailReal('');
        setSenha('');
        setConfirmarSenha('');
        setStep('first_access');
      } else if (checkResult.erpUnavailable) {
        // ERP lento ou fora do ar -> Oferece tentar novamente ou seguir como novo cliente
        setErpUnavailable(true);
      } else {
        // Novo cliente do site -> Cadastra nome, e-mail e senha
        setIsPreRegistered(false);
        setName('');
        setStep('register');
      }
    } catch (error: any) {
      console.error("Erro ao verificar CPF:", error);
      setErrorMessage(error.message || 'Erro ao consultar o CPF informado. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  // 1b. Etapa de Primeiro Acesso (Cliente da Loja Física - MobLink ERP)
  const handleFirstAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const cpfLimpo = cpf.replace(/\D/g, '');
    const dobLimpo = dob.replace(/\D/g, '');
    if (dobLimpo.length !== 8) {
      setErrorMessage('Digite uma Data de Nascimento válida no formato DD/MM/AAAA.');
      return;
    }
    if (!emailReal || !emailReal.includes('@')) {
      setErrorMessage('Por favor, informe um e-mail real válido.');
      return;
    }
    if (!senha || senha.length < 6) {
      setErrorMessage('Crie uma senha com no mínimo 6 caracteres.');
      return;
    }
    if (senha !== confirmarSenha) {
      setErrorMessage('As senhas digitadas não coincidem.');
      return;
    }

    try {
      setIsLoading(true);
      const activatedUser = await activateErpAccount({
        cpf: cpfLimpo,
        dob,
        email: emailReal,
        password: senha,
        phone: telefone,
      });
      processPostAuth(activatedUser);
    } catch (error: any) {
      console.error("Erro ao ativar primeiro acesso:", error);
      setErrorMessage(error.message || 'Não foi possível ativar sua conta. Verifique os dados informados.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Etapa de Login com Senha (para quem já tem cadastro)
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const cpfLimpo = cpf.replace(/\D/g, '');
    if (!senha || senha.length < 6) {
      setErrorMessage('Sua senha deve conter no mínimo 6 caracteres.');
      return;
    }

    try {
      setIsLoading(true);
      const loggedUser = await loginWithCpf(cpfLimpo, senha);
      processPostAuth(loggedUser);
    } catch (error: any) {
      console.error("Erro no login com senha:", error);
      setErrorMessage(error.message || 'Senha incorreta. Verifique e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Etapa de Cadastro de Cliente (Onboarding pré-cadastrado ou novo)
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const cpfLimpo = cpf.replace(/\D/g, '');
    if (!name || name.trim().length < 2) {
      setErrorMessage('Por favor, informe seu nome completo.');
      return;
    }

    if (!emailReal || !emailReal.includes('@')) {
      setErrorMessage('Por favor, informe um e-mail válido.');
      return;
    }

    if (!senha || senha.length < 6) {
      setErrorMessage('Crie uma senha com no mínimo 6 caracteres.');
      return;
    }

    if (senha !== confirmarSenha) {
      setErrorMessage('As senhas digitadas não coincidem.');
      return;
    }

    try {
      setIsLoading(true);
      const newUser = await registerWithCpf(cpfLimpo, senha, name, telefone, emailReal);
      processPostAuth(newUser);
    } catch (error: any) {
      console.error("Erro ao criar cadastro:", error);
      setErrorMessage(error.message || 'Erro ao criar conta. Verifique os dados e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Etapa de Redefinição de Senha por CPF
  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const cpfLimpo = cpf.replace(/\D/g, '');
    if (!isValidCpf(cpfLimpo)) {
      setErrorMessage('Por favor, informe um CPF válido contendo 11 dígitos.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await requestPasswordReset(cpfLimpo);
      setSuccessMessage(res.message);
    } catch (error: any) {
      console.error("Erro ao recuperar senha:", error);
      setErrorMessage(error.message || 'Erro ao solicitar redefinição de senha.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Acesso Rápido com Google (exclusivo para contas já vinculadas ao CPF)
  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const user = await loginWithGoogle();
      if (user) {
        processPostAuth(user);
      }
    } catch (error: any) {
      console.error("Google login error", error);
      setErrorMessage(
        error.message || 'Esta conta Google não está vinculada a nenhum cadastro. Acesse com seu CPF e senha.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // --- SELETOR INTERMEDIÁRIO DE DESTINO PARA COLABORADORES AUTORIZADOS ---
  if (showChoiceScreen && authorizedUser) {
    return (
      <div id="collaborator-choice-page" className="max-w-2xl mx-auto px-4 py-12 sm:py-16 animate-in fade-in duration-300">
        <div className={`rounded-3xl border backdrop-blur-2xl shadow-2xl p-8 sm:p-10 space-y-8 text-center ${
          isDark ? 'bg-slate-900/90 border-slate-800 text-white shadow-black/60' : 'bg-white border-slate-200/90 text-slate-800 shadow-xl'
        }`}>
          
          <div className="space-y-3">
            <div className="flex justify-center pb-1">
              <BrandLogo size="md" />
            </div>

            <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-400/10 text-amber-500 dark:text-amber-300 border border-amber-400/30">
              <Shield className="h-3.5 w-3.5 text-amber-400" />
              <span>Colaborador Autorizado • Evidência Calçados</span>
            </div>

            <div className="space-y-1">
              <h2 className={`text-2xl sm:text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Olá, {authorizedUser.name || 'Colaborador'}! 👋
              </h2>
              <p className={`text-xs sm:text-sm max-w-md mx-auto leading-relaxed font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Sua conta possui autorização de equipe. Escolha como deseja navegar no sistema:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* CARD 1: ACESSAR A LOJA */}
            <div
              onClick={() => setCurrentView('home')}
              className={`p-6 rounded-3xl border text-left space-y-4 transition-all duration-300 cursor-pointer group hover:scale-[1.02] shadow-md ${
                isDark 
                  ? 'bg-slate-950/80 border-slate-800 hover:border-emerald-500/50 hover:shadow-emerald-500/10' 
                  : 'bg-slate-50 border-slate-200 hover:border-emerald-500/50 hover:bg-white hover:shadow-xl'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 group-hover:scale-110 transition-transform">
                  <ShoppingBag className="h-6 w-6 text-emerald-400" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  E-Commerce
                </span>
              </div>

              <div className="space-y-1">
                <h3 className={`text-base font-black tracking-tight group-hover:text-emerald-400 transition-colors ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}>
                  Acessar a Loja
                </h3>
                <p className={`text-xs leading-relaxed font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Navegue pela vitrine como cliente, consulte produtos, estoque e simule pedidos.
                </p>
              </div>

              <div className="pt-1 flex items-center text-xs font-black uppercase tracking-wider text-emerald-400 group-hover:translate-x-1 transition-transform">
                <span>Ir para a Loja</span>
                <ChevronRight className="h-4 w-4 ml-1" />
              </div>
            </div>

            {/* CARD 2: PAINEL ADMINISTRATIVO */}
            <div
              onClick={() => setCurrentView('admin')}
              className={`p-6 rounded-3xl border text-left space-y-4 transition-all duration-300 cursor-pointer group hover:scale-[1.02] shadow-md ${
                isDark 
                  ? 'bg-slate-950/80 border-slate-800 hover:border-amber-400/50 hover:shadow-amber-400/10' 
                  : 'bg-slate-50 border-slate-200 hover:border-amber-500/50 hover:bg-white hover:shadow-xl'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="p-3 rounded-2xl bg-amber-400/10 text-amber-400 border border-amber-400/20 group-hover:scale-110 transition-transform">
                  <Shield className="h-6 w-6 text-amber-400" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-400/10 text-amber-400 border border-amber-400/30">
                  Gestão Total
                </span>
              </div>

              <div className="space-y-1">
                <h3 className={`text-base font-black tracking-tight group-hover:text-amber-400 transition-colors ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}>
                  Painel Administrativo
                </h3>
                <p className={`text-xs leading-relaxed font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Gerencie produtos, estoque ERP, vendas, relatórios, crediário e equipe.
                </p>
              </div>

              <div className="pt-1 flex items-center text-xs font-black uppercase tracking-wider text-amber-400 group-hover:translate-x-1 transition-transform">
                <span>Abrir Painel Admin</span>
                <ChevronRight className="h-4 w-4 ml-1" />
              </div>
            </div>
          </div>

          <div className={`pt-4 border-t flex justify-center ${isDark ? 'border-slate-800/60' : 'border-slate-200'}`}>
            <button
              type="button"
              onClick={() => {
                logout();
                setShowChoiceScreen(false);
                setAuthorizedUser(null);
              }}
              className={`text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1.5 ${
                isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LogOut className="h-3.5 w-3.5 text-slate-400" />
              <span>Sair desta conta ({authorizedUser.name || 'Usuário'})</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- TELA DE CARREGAMENTO NO RETORNO DE LINK ---
  if (isProcessingLink) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className={`p-8 rounded-3xl border shadow-xl space-y-4 ${
          isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800'
        }`}>
          <Loader2 className="h-10 w-10 mx-auto text-amber-400 animate-spin" />
          <h3 className="text-lg font-black">Conectando...</h3>
          <p className="text-xs text-slate-400">Aguarde enquanto autenticamos sua sessão.</p>
        </div>
      </div>
    );
  }

  // --- INTERFACE UNIFICADA DE LOGIN DO SISTEMA (100% CENTRADA NO CPF) ---
  return (
    <div id="customer-auth-page" className="max-w-md mx-auto px-4 py-8 sm:py-12">
      <div className={`rounded-3xl border backdrop-blur-2xl shadow-2xl p-6 sm:p-8 space-y-6 ${
        isDark ? 'bg-slate-900/90 border-slate-800 text-white shadow-black/60' : 'bg-white border-slate-200/90 text-slate-800 shadow-xl'
      }`}>
        
        {/* Header Greeting */}
        <div className="space-y-3 text-center">
          <div className="flex justify-center pb-1">
            <BrandLogo size="md" />
          </div>

          <div className="space-y-1">
            <h2 className={`text-2xl sm:text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-[#003B73]'}`}>
              {step === 'cpf' && 'Acesse ou Crie sua Conta'}
              {step === 'password' && `Olá, ${identifiedUserName || 'Cliente'}!`}
              {step === 'register' && (isPreRegistered ? 'Finalizar Cadastro' : 'Criar Nova Conta')}
              {step === 'first_access' && 'Ativar Primeiro Acesso'}
              {step === 'forgot_password' && 'Recuperar Senha'}
            </h2>
            <p className={`text-xs sm:text-sm max-w-xs mx-auto leading-relaxed font-medium ${isDark ? 'text-slate-400' : 'text-[#52708F]'}`}>
              {step === 'cpf' && 'Digite seu CPF para continuar. Nós identificamos seu cadastro automaticamente.'}
              {step === 'password' && 'Digite sua senha para acessar sua conta:'}
              {step === 'register' && (isPreRegistered ? 'Identificamos seu cadastro na loja física! Confirme seu e-mail e crie sua senha.' : 'Preencha seus dados para criar sua conta no site:')}
              {step === 'first_access' && 'Localizamos seu cadastro da loja física! Confirme sua data de nascimento, informe seu e-mail e crie sua senha:'}
              {step === 'forgot_password' && 'Digite seu CPF para receber as instruções de redefinição de senha no seu e-mail:'}
            </p>
          </div>
        </div>

        {/* Mensagem de Erro */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold text-center animate-fade-in">
            {errorMessage}
          </div>
        )}

        {/* Mensagem de Sucesso */}
        {successMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold text-center animate-fade-in flex items-center justify-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* PASSO 1: APENAS O CAMPO CPF */}
        {step === 'cpf' && (
          <form onSubmit={handleCheckCpf} className="space-y-4 animate-fade-in">
            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                CPF <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <UserCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={14}
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(formatCPF(e.target.value))}
                  className={`w-full pl-10 pr-4 py-3.5 rounded-2xl border text-sm font-semibold transition-all outline-none font-mono ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 active:scale-[0.98] ${
                isDark
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-amber-400/10'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'
              }`}
            >
              {isLoading ? 'Consultando CPF...' : 'Continuar'}
            </button>

            {erpUnavailable && (
              <div className={`p-4 rounded-2xl border space-y-3 text-xs animate-fade-in ${
                isDark
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                  <p className="leading-relaxed font-medium">
                    Não foi possível verificar se você já possui cadastro na loja física no momento. O que deseja fazer?
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleCheckCpf()}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                      isDark
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'bg-amber-600 text-white hover:bg-amber-700'
                    }`}
                  >
                    Tentar novamente
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErpUnavailable(false);
                      setIsPreRegistered(false);
                      setName('');
                      setStep('register');
                    }}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                      isDark
                        ? 'border-amber-400/40 text-amber-200 hover:bg-amber-500/10'
                        : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100/60'
                    }`}
                  >
                    Seguir como novo cliente
                  </button>
                </div>
              </div>
            )}
          </form>
        )}

        {/* PASSO 1B: CLIENTE DA LOJA FÍSICA (PRIMEIRO ACESSO UNIFICADO) */}
        {step === 'first_access' && (
          <form onSubmit={handleFirstAccessSubmit} className="space-y-4 animate-fade-in">
            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">CPF: {formatCPF(cpf)}</span>
              <button
                type="button"
                onClick={() => {
                  setStep('cpf');
                  setDob('');
                  setEmailReal('');
                  setSenha('');
                  setConfirmarSenha('');
                  setTelefone('');
                  setErrorMessage('');
                }}
                className="text-amber-500 font-bold hover:underline cursor-pointer"
              >
                Trocar
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0071E3]/10 border border-[#0071E3]/25 text-[#003B73] dark:text-blue-200 text-xs flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-[#0071E3] dark:text-blue-400" />
              <span>
                <strong>Cliente da Loja Física:</strong> Olá, <span className="font-bold">{maskedErpName}</span>! Confirme sua data de nascimento e informe seu e-mail para ativar sua conta online.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Data de Nascimento <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={10}
                  inputMode="numeric"
                  placeholder="DD/MM/AAAA"
                  value={dob}
                  onChange={(e) => setDob(formatDOB(e.target.value))}
                  className={`w-full pl-10 pr-4 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none font-mono ${
                    isDark
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                E-mail <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="seu@email.com"
                  value={emailReal}
                  onChange={(e) => setEmailReal(e.target.value)}
                  className={`w-full pl-10 pr-4 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isDark
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Usado para confirmação de pedidos e recuperação de senha.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Crie sua Senha de Acesso <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className={`w-full pl-10 pr-10 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isDark
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Confirmar Senha <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Digite a senha novamente"
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  className={`w-full pl-10 pr-10 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isDark
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 active:scale-[0.98] ${
                isDark
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-amber-400/10'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'
              }`}
            >
              {isLoading ? 'Ativando Conta...' : 'Confirmar e Ativar Conta'}
            </button>
          </form>
        )}

        {/* PASSO 2: USUÁRIO JÁ POSSUI CADASTRO -> SOLICITA SENHA */}
        {step === 'password' && (
          <form onSubmit={handlePasswordSubmit} className="space-y-4 animate-fade-in">
            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">CPF: {formatCPF(cpf)}</span>
              <button
                type="button"
                onClick={() => {
                  setStep('cpf');
                  setSenha('');
                  setErrorMessage('');
                }}
                className="text-amber-500 font-bold hover:underline cursor-pointer"
              >
                Trocar
              </button>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Sua Senha <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  minLength={6}
                  placeholder="Digite sua senha"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className={`w-full pl-10 pr-10 py-3.5 rounded-2xl border text-sm font-semibold transition-all outline-none ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 active:scale-[0.98] ${
                isDark
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-amber-400/10'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'
              }`}
            >
              {isLoading ? 'Entrando...' : 'Entrar na Conta'}
            </button>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('forgot_password');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className="text-xs font-semibold text-amber-500 hover:text-amber-400 hover:underline cursor-pointer"
              >
                Esqueceu sua senha? Recuperar por CPF
              </button>
            </div>
          </form>
        )}

        {/* PASSO 3: CADASTRO DE CLIENTE (ONBOARDING PRÉ-CADASTRADO OU NOVO) */}
        {step === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-4 animate-fade-in">
            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">CPF: {formatCPF(cpf)}</span>
              <button
                type="button"
                onClick={() => {
                  setStep('cpf');
                  setName('');
                  setEmailReal('');
                  setTelefone('');
                  setSenha('');
                  setConfirmarSenha('');
                  setIsPreRegistered(false);
                  setErrorMessage('');
                }}
                className="text-amber-500 font-bold hover:underline cursor-pointer"
              >
                Trocar
              </button>
            </div>

            {isPreRegistered && (
              <div className="p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-500 dark:text-amber-300 text-xs flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Cliente Pré-Cadastrado:</strong> Localizamos seus dados da loja física. Confirme seu e-mail e defina sua senha para finalizar.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Nome Completo <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus={!isPreRegistered}
                  readOnly={isPreRegistered}
                  placeholder="Seu nome completo"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`w-full pl-10 pr-4 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isPreRegistered
                      ? 'bg-slate-100/90 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed select-none'
                      : isDark 
                        ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                        : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                E-mail <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  autoFocus={isPreRegistered}
                  placeholder="seu@email.com"
                  value={emailReal}
                  onChange={(e) => setEmailReal(e.target.value)}
                  className={`w-full pl-10 pr-4 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Necessário para confirmação de compras e recuperação de senha.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Telefone / WhatsApp <span className="text-slate-400 font-normal">(Opcional)</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  maxLength={15}
                  placeholder="(99) 99999-9999"
                  value={telefone}
                  onChange={(e) => setTelefone(formatPhone(e.target.value))}
                  className={`w-full pl-10 pr-4 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none font-mono ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Crie sua Senha de Acesso <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className={`w-full pl-10 pr-10 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Confirmar Senha <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Digite a senha novamente"
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  className={`w-full pl-10 pr-10 py-3 rounded-2xl border text-xs font-semibold transition-all outline-none ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 active:scale-[0.98] ${
                isDark
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-amber-400/10'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'
              }`}
            >
              {isLoading ? 'Finalizando Cadastro...' : (isPreRegistered ? 'Finalizar Cadastro' : 'Concluir Cadastro e Entrar')}
            </button>
          </form>
        )}

        {/* PASSO 4: REDEFINIÇÃO DE SENHA POR CPF */}
        {step === 'forgot_password' && (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 animate-fade-in">
            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                CPF Cadastrado <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <UserCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={14}
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(formatCPF(e.target.value))}
                  className={`w-full pl-10 pr-4 py-3.5 rounded-2xl border text-sm font-semibold transition-all outline-none font-mono ${
                    isDark 
                      ? 'bg-slate-950/80 border-slate-700 text-white focus:border-amber-400' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
                  }`}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Enviaremos um link seguro para o e-mail real associado a este CPF para você criar uma nova senha.
              </p>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-3.5 px-6 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 active:scale-[0.98] ${
                isDark
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-amber-400/10'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'
              }`}
            >
              {isLoading ? 'Enviando...' : 'Enviar Link de Redefinição'}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('password');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
              >
                ← Voltar para a tela de login
              </button>
            </div>
          </form>
        )}

        {/* Divisor Visual */}
        <div className="relative flex items-center justify-center my-2">
          <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
          <span className={`absolute px-3 text-[10px] font-black uppercase tracking-widest ${
            isDark ? 'bg-slate-900 text-slate-500' : 'bg-white text-slate-400'
          }`}>
            ou
          </span>
        </div>

        {/* Botão de Alternativa Rápida via Google (Apenas para contas com CPF previamente vinculadas) */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isLoading}
          className={`w-full flex items-center justify-center space-x-3 py-3 px-4 border rounded-2xl transition-all text-xs font-bold cursor-pointer disabled:opacity-50 active:scale-[0.98] ${
            isDark
              ? 'bg-slate-950/80 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-slate-700'
              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.15C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.28 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.39l3.99-3.15z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.61l3.99 3.15c.95-2.85 3.6-4.96 6.72-4.96z"/>
          </svg>
          <span>Acesso Rápido com Google</span>
        </button>

        {/* Security & Support Info Footer */}
        <div className="pt-3 border-t border-slate-800/40 space-y-1.5 text-center text-xs">
          <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
            Ao se conectar, você concorda com nossos Termos e Política de Privacidade.
          </p>
          <div>
            <button
              onClick={() => setCurrentView('support')}
              className={`font-bold hover:underline cursor-pointer transition-colors ${
                isDark ? 'text-amber-400 hover:text-amber-300' : 'text-slate-900 hover:text-slate-700'
              }`}
            >
              Precisa de ajuda com seu acesso? Fale com o Suporte
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
