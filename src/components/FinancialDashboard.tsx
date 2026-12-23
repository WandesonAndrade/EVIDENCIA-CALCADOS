import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  DollarSign, CheckCircle2, Clock, AlertTriangle, MessageSquare, 
  Search, Filter, CheckSquare, Square, RefreshCw, Calendar, 
  User, ChevronDown, ChevronUp, ArrowUpRight, ShieldCheck, 
  Smartphone, FileText, Sparkles, AlertCircle, ExternalLink
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { 
  moblinkClientesService, 
  MoblinkContaReceber, 
  getInstallmentAmount, 
  getParcelId,
  getCarneNumber
} from '../services/moblinkClientesService';
import { pixFirestoreService, PixTransacaoFirestore } from '../services/pixFirestoreService';

import { parseValor } from '../utils/numberUtils';

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface ReceivedPayment {
  id: string | number;
  payment_id: number;
  clientName: string;
  clientCpf?: string;
  clientEmail?: string;
  clientPhone?: string;
  parcelDescription: string;
  amount: number;
  paymentDate: string;
  method: string;
  audited: boolean;
  auditedBy?: string;
  auditedAt?: string;
}

export interface OverdueInstallment {
  id: string;
  saleKey: string;
  parcelNum: string;
  carneNumber?: string | null;
  description: string;
  dueDate: string;
  originalAmount: number;
  displayAmount: number;
  daysOverdue: number;
  hasInterest: boolean;
  hasPenalty?: boolean;
  penaltyAmount?: number;
  penaltyPercentage?: number;
  isWithinGracePeriod?: boolean;
  graceDays?: number;
}

export interface OverdueClientGroup {
  moblinkId: string;
  clientName: string;
  clientCpf?: string;
  clientPhone?: string;
  clientEmail?: string;
  totalOverdueAmount: number;
  installments: OverdueInstallment[];
}

// ─── Auxiliary Helper ─────────────────────────────────────────────────────────

const formatCurrency = (val: number) =>
  val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDate = (dateStr?: string) => {
  if (!dateStr) return 'N/A';
  try {
    const trimmed = String(dateStr).trim();
    if (/^\d{2}\/\d{2}\/\d{4}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    const clean = trimmed.split('T')[0].split(' ')[0];
    if (clean.includes('-')) {
      const parts = clean.split('-');
      if (parts.length === 3 && parts[0].length === 4) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
    }
    const d = new Date(trimmed);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('pt-BR');
  } catch {
    return dateStr;
  }
};

const cleanPhone = (phone?: string) => {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
};

// ─── Component ───────────────────────────────────────────────────────────────

export const FinancialDashboard: React.FC = () => {
  const { theme, installmentDiscountConfig } = useApp();
  const isDark = theme === 'dark';

  // ── Tab State ──
  const [activeTab, setActiveTab] = useState<'received' | 'overdue'>('received');
  const [searchTerm, setSearchTerm] = useState('');
  const [auditFilter, setAuditFilter] = useState<'all' | 'audited' | 'pending'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // ── Data States ──
  const [receivedPayments, setReceivedPayments] = useState<ReceivedPayment[]>([]);
  const [overdueClientGroups, setOverdueClientGroups] = useState<OverdueClientGroup[]>([]);
  const [expandedClientIds, setExpandedClientIds] = useState<Set<string>>(new Set());
  const [syncStatusMessage, setSyncStatusMessage] = useState<string>('');
  const [pixLoadError, setPixLoadError] = useState<string | null>(null);
  const [isLoadingOverdue, setIsLoadingOverdue] = useState<boolean>(false);

  // ── Load Financial Data ──
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Carrega transações Pix diretamente do Firestore (coleção 'pix_transacoes') e da API local
      let pixTxs: any[] = [];
      setPixLoadError(null);
      try {
        const firestoreDocs = await pixFirestoreService.fetchAllPixTransacoes();
        if (firestoreDocs.length > 0) {
          pixTxs = firestoreDocs;
        } else {
          const res = await fetch('/listar-pix-transacoes');
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            const data = await res.json();
            if (data.success && Array.isArray(data.transactions)) {
              pixTxs = data.transactions;
            }
          }
        }
      } catch (pixErr) {
        console.warn('Falha ao carregar transações Pix recebidas:', pixErr);
        setPixLoadError('Não foi possível consultar as transações Pix no momento. Tente atualizar novamente.');
      }

      // Recupera preferências de auditoria salvas localmente e remove eventuais IDs fictícios antigos
      const localAuditRaw = localStorage.getItem('evidencia_pix_audits');
      const localAudits: Record<string, { audited: boolean; auditedAt?: string }> = localAuditRaw
        ? JSON.parse(localAuditRaw)
        : {};
      const legacyMockIds = ['203599781', '203599782', '203599783'];
      let cleanedLegacyAudits = false;
      for (const mockId of legacyMockIds) {
        if (mockId in localAudits) {
          delete localAudits[mockId];
          cleanedLegacyAudits = true;
        }
      }
      if (cleanedLegacyAudits) {
        localStorage.setItem('evidencia_pix_audits', JSON.stringify(localAudits));
      }

      // Mapeia apenas transações Pix verdadeiramente recebidas/aprovadas pelo Mercado Pago (status === 'approved')
      const approvedPixTxs = pixTxs.filter((t: any) => t.status === 'approved');

      const mappedReceived: ReceivedPayment[] = approvedPixTxs.map((t: any) => {
        const key = String(t.payment_id);
        const isAuditedLocal = localAudits[key]?.audited ?? t.audited;

        const rawCpf = String(t.cpfCliente || t.cpf || '').replace(/\D/g, '');
        const formattedCpf = rawCpf.length === 11 
          ? rawCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
          : (t.cpfCliente || t.cpf);

        const clientName = t.nomeCliente || (t.emailCliente ? t.emailCliente.split('@')[0].replace(/\./g, ' ') : 'Cliente Crediário');
        const amount = parseValor(t.transaction_amount ?? t.valor ?? t.transactionAmount);

        return {
          id: t.payment_id,
          payment_id: t.payment_id,
          clientName,
          clientCpf: formattedCpf,
          clientEmail: t.emailCliente,
          parcelDescription: t.descricao || `Parcela Pix #${t.payment_id}`,
          amount,
          paymentDate: t.createdAt ? new Date(t.createdAt).toLocaleDateString('pt-BR') + ' ' + new Date(t.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Hoje',
          method: 'Pix Mercado Pago',
          audited: Boolean(isAuditedLocal),
          auditedBy: t.auditedBy || 'Administrador',
          auditedAt: localAudits[key]?.auditedAt || t.auditedAt,
        };
      });

      setReceivedPayments(mappedReceived);

      // 2. Carrega Clientes com Mensalidades em Atraso (Inadimplentes) Dinamicamente do MobLink ERP
      try {
        setIsLoadingOverdue(true);
        setSyncStatusMessage('Consultando inadimplência em tempo real no MobLink ERP...');

        // 2.1 Busca clientes direto da API MobLink
        const allClients = await moblinkClientesService.fetchMoblinkClientesDirect();

        // 2.2 Filtra clientes que possuem valor vencido informado no cadastro do ERP
        const overdueCandidates = allClients.filter(c => {
          const anyC = c as any;
          const vVencido = parseValor(c.valor_vencido ?? anyC.valor_vencido);
          return vVencido > 0;
        });

        // 2.3 Para cada cliente com débito, consulta faturas detalhadas no MobLink ERP
        const groups: OverdueClientGroup[] = [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        for (const client of overdueCandidates) {
          const moblinkId = client.moblinkId || (client as any).id;
          if (!moblinkId) continue;

          try {
            const rawInvoices = await moblinkClientesService.fetchClienteContasReceber(String(moblinkId));

            const overdueInstallments: OverdueInstallment[] = [];

            for (const inv of rawInvoices) {
              // Verifica se a parcela já foi quitada via Pix no site
              const isPaidInPix = pixFirestoreService.checkIfParcelIsPaidInFirestore(inv, pixTxs);
              if (isPaidInPix) continue;

              const amountInfo = getInstallmentAmount(inv, installmentDiscountConfig);
              if (amountInfo.isPaid) continue;

              // Calcula data de vencimento e dias de atraso
              const rawDueDateStr = inv.data_vencimento || inv.vencimento;
              let daysOverdue = 0;

              if (rawDueDateStr) {
                const dueDateObj = new Date(rawDueDateStr);
                if (!isNaN(dueDateObj.getTime())) {
                  dueDateObj.setHours(0, 0, 0, 0);
                  const diffTime = today.getTime() - dueDateObj.getTime();
                  if (diffTime > 0) {
                    daysOverdue = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                  }
                }
              }

              // Considera inadimplente se tem dias em atraso ou marcado como vencido no ERP
              if (daysOverdue > 0 || amountInfo.isOverdue) {
                const saleKey = String(inv.id_venda ?? inv.documento ?? '0');
                const parcelNum = String(inv.parcela ?? inv.numero_documento ?? inv.nro_parcela ?? inv.num_parcela ?? '1');
                const carneNumber = getCarneNumber(inv);
                const desc = String(
                  inv.historico ||
                  inv.historico_origem ||
                  (carneNumber ? `Parcela ${parcelNum} – Carnê nº ${carneNumber}` : `Parcela ${parcelNum} – Venda #${saleKey}`)
                );

                overdueInstallments.push({
                  id: getParcelId(inv),
                  saleKey,
                  parcelNum,
                  carneNumber,
                  description: desc,
                  dueDate: rawDueDateStr || '',
                  originalAmount: amountInfo.originalAmount,
                  displayAmount: amountInfo.displayAmount,
                  daysOverdue: Math.max(daysOverdue, 1),
                  hasInterest: amountInfo.hasInterest,
                  hasPenalty: amountInfo.hasPenalty,
                  penaltyAmount: amountInfo.penaltyAmount,
                  penaltyPercentage: amountInfo.penaltyPercentage,
                  isWithinGracePeriod: amountInfo.isWithinGracePeriod,
                  graceDays: amountInfo.graceDays,
                });
              }
            }

            // Se encontrou parcelas em atraso, monta o grupo do cliente
            if (overdueInstallments.length > 0) {
              const totalOverdue = overdueInstallments.reduce((acc, curr) => acc + curr.displayAmount, 0);
              groups.push({
                moblinkId: String(moblinkId),
                clientName: client.name || 'Cliente Evidência',
                clientCpf: client.cpf,
                clientPhone: client.telefone,
                clientEmail: client.email,
                totalOverdueAmount: totalOverdue,
                installments: overdueInstallments,
              });
            } else {
              // Caso o ERP aponte valor_vencido mas o endpoint de parcelas não retorne contas desmembradas,
              // cria uma parcela sintética com o saldo vencido global cadastrado no ERP
              const globalVencido = parseValor(client.valor_vencido);
              if (globalVencido > 0) {
                groups.push({
                  moblinkId: String(moblinkId),
                  clientName: client.name || 'Cliente Evidência',
                  clientCpf: client.cpf,
                  clientPhone: client.telefone,
                  clientEmail: client.email,
                  totalOverdueAmount: globalVencido,
                  installments: [
                    {
                      id: `mob_${moblinkId}_saldo_vencido`,
                      saleKey: 'ERP',
                      parcelNum: '1/1',
                      description: 'Mensalidade em Atraso (MobLink ERP)',
                      dueDate: new Date().toISOString().split('T')[0],
                      originalAmount: globalVencido,
                      displayAmount: globalVencido,
                      daysOverdue: 1,
                      hasInterest: false,
                    }
                  ],
                });
              }
            }
          } catch (errInvoices) {
            console.warn(`Erro ao carregar faturas do cliente #${moblinkId}:`, errInvoices);
          }
        }

        // Ordena clientes por maior valor devido em atraso
        groups.sort((a, b) => b.totalOverdueAmount - a.totalOverdueAmount);

        setOverdueClientGroups(groups);
        if (groups.length > 0) {
          setExpandedClientIds(new Set([groups[0].moblinkId]));
        }
      } catch (errOverdue) {
        console.error('Erro ao processar inadimplência do ERP:', errOverdue);
      } finally {
        setIsLoadingOverdue(false);
        setSyncStatusMessage('');
      }
    } catch (err) {
      console.error('Erro ao carregar dados do dashboard financeiro:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [installmentDiscountConfig]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Alternar Check de Auditoria do Administrador ──
  const toggleAudit = async (paymentId: number) => {
    const target = receivedPayments.find((p) => p.payment_id === paymentId);
    if (!target) return;

    const newAuditedState = !target.audited;

    // 1. Atualização Otimista no Estado
    setReceivedPayments((prev) =>
      prev.map((p) =>
        p.payment_id === paymentId
          ? {
              ...p,
              audited: newAuditedState,
              auditedBy: 'Administrador',
              auditedAt: newAuditedState ? new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : undefined,
            }
          : p
      )
    );

    // 2. Persistência Local (localStorage)
    const localAuditRaw = localStorage.getItem('evidencia_pix_audits');
    const localAudits: Record<string, { audited: boolean; auditedAt?: string }> = localAuditRaw
      ? JSON.parse(localAuditRaw)
      : {};

    localAudits[String(paymentId)] = {
      audited: newAuditedState,
      auditedAt: newAuditedState ? new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : undefined,
    };
    localStorage.setItem('evidencia_pix_audits', JSON.stringify(localAudits));

    // 3. Persistência no Firestore & Backend
    try {
      pixFirestoreService.updateAuditStatus(paymentId, newAuditedState).catch(console.warn);
      await fetch('/auditar-pix-transacao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId,
          audited: newAuditedState,
          auditedBy: 'Administrador',
        }),
      });
    } catch {
      // Falha silenciosa backend — mantido via Firestore & localStorage
    }
  };

  // ── Gerar Link e Mensagem Personalizada de Cobrança WhatsApp ──
  const handleOpenWhatsAppBilling = (
    clientName: string,
    clientPhone: string | undefined,
    installment: OverdueInstallment
  ) => {
    const rawPhone = cleanPhone(clientPhone || '88999999999');
    
    const carneLine =
      installment.carneNumber && !installment.description.includes(`Carnê nº ${installment.carneNumber}`)
        ? `📄 Carnê nº *${installment.carneNumber}*\n`
        : '';

    const messageText = `Olá, *${clientName.trim()}*! Tudo bem?\n\n` +
      `Constamos em nosso sistema da *Evidência Calçados* a seguinte mensalidade em aberto referente ao seu crediário:\n\n` +
      `📌 *${installment.description}*\n` +
      carneLine +
      `📅 Vencimento original: *${formatDate(installment.dueDate)}*\n` +
      `💰 Valor atualizado: *${formatCurrency(installment.displayAmount)}*` +
      (installment.daysOverdue > 0 ? ` (${installment.daysOverdue} dia(s) em atraso)` : '') + `\n\n` +
      `Você pode acessar suas faturas e efetuar o pagamento via Pix no nosso site ou se preferir responder por aqui.\n\n` +
      `Como podemos te ajudar a regularizar? Conte conosco! 👠👞`;

    const encodedMsg = encodeURIComponent(messageText);
    const whatsappUrl = `https://wa.me/${rawPhone}?text=${encodedMsg}`;
    window.open(whatsappUrl, '_blank');
  };

  // ── Gerar Cobrança Agrupada no WhatsApp para todas as mensalidades do cliente ──
  const handleOpenWhatsAppGroupBilling = (group: OverdueClientGroup) => {
    const rawPhone = cleanPhone(group.clientPhone || '88999999999');
    const overdueOnly = group.installments.filter((i) => i.daysOverdue > 0);
    const targetList = overdueOnly.length > 0 ? overdueOnly : group.installments;

    let itemsText = targetList
      .map((inst) => {
        const carneSuffix =
          inst.carneNumber && !inst.description.includes(`Carnê nº ${inst.carneNumber}`)
            ? ` (Carnê nº ${inst.carneNumber})`
            : '';
        return `• *${inst.description}*${carneSuffix} — Venc.: *${formatDate(inst.dueDate)}* — Valor: *${formatCurrency(inst.displayAmount)}*`;
      })
      .join('\n');

    const messageText = `Olá, *${group.clientName.trim()}*! Tudo bem?\n\n` +
      `Constamos em nosso sistema da *Evidência Calçados* a(s) seguinte(s) mensalidade(s) do seu crediário em aberto:\n\n` +
      `${itemsText}\n\n` +
      `💵 *Valor Total Pendente: ${formatCurrency(group.totalOverdueAmount)}*\n\n` +
      `Facilitamos o pagamento via Pix diretamente pelo nosso site! Como podemos te ajudar a quitar essa pendência?\n\n` +
      `Qualquer dúvida estamos à disposição! 👠👞`;

    const encodedMsg = encodeURIComponent(messageText);
    const whatsappUrl = `https://wa.me/${rawPhone}?text=${encodedMsg}`;
    window.open(whatsappUrl, '_blank');
  };

  // ── Filtragem de Pagamentos Recebidos ──
  const filteredReceived = useMemo(() => {
    return receivedPayments.filter((p) => {
      const matchSearch =
        p.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.parcelDescription.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(p.payment_id).includes(searchTerm);

      if (auditFilter === 'audited') return matchSearch && p.audited;
      if (auditFilter === 'pending') return matchSearch && !p.audited;
      return matchSearch;
    });
  }, [receivedPayments, searchTerm, auditFilter]);

  // ── Filtragem de Clientes Inadimplentes ──
  const filteredOverdueGroups = useMemo(() => {
    return overdueClientGroups.filter((g) => {
      const matchClient =
        g.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (g.clientCpf && g.clientCpf.includes(searchTerm)) ||
        g.installments.some((i) => i.description.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchClient;
    });
  }, [overdueClientGroups, searchTerm]);

  // ── Cálculo de Totais KPIs ──
  const totalReceivedAmount = useMemo(
    () => receivedPayments.reduce((acc, curr) => acc + curr.amount, 0),
    [receivedPayments]
  );

  const totalAuditedAmount = useMemo(
    () => receivedPayments.filter((p) => p.audited).reduce((acc, curr) => acc + curr.amount, 0),
    [receivedPayments]
  );

  const totalPendingAuditAmount = useMemo(
    () => receivedPayments.filter((p) => !p.audited).reduce((acc, curr) => acc + curr.amount, 0),
    [receivedPayments]
  );

  const totalOverdueAmountAll = useMemo(
    () => overdueClientGroups.reduce((acc, curr) => acc + curr.totalOverdueAmount, 0),
    [overdueClientGroups]
  );

  const totalOverdueCount = useMemo(
    () => overdueClientGroups.reduce((acc, curr) => acc + curr.installments.length, 0),
    [overdueClientGroups]
  );

  const toggleClientExpand = (moblinkId: string) => {
    setExpandedClientIds((prev) => {
      const next = new Set(prev);
      if (next.has(moblinkId)) next.delete(moblinkId);
      else next.add(moblinkId);
      return next;
    });
  };

  const cardBase = isDark
    ? 'bg-[#18181b] border-slate-800 text-white shadow-lg'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-2 rounded-xl bg-[#007aff]/15 text-[#007aff]">
              <DollarSign className="h-6 w-6" />
            </span>
            <h1 className={`text-2xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Dashboard Financeiro
            </h1>
          </div>
          <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Gestão de pagamentos recebidos, auditoria de conciliação e cobrança ativa via WhatsApp.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {syncStatusMessage && (
            <span className={`text-xs font-bold animate-pulse flex items-center space-x-1.5 ${
              isDark ? 'text-amber-400' : 'text-amber-600'
            }`}>
              <RefreshCw className="h-3 w-3 animate-spin" />
              <span>{syncStatusMessage}</span>
            </span>
          )}

          <button
            onClick={() => { setRefreshing(true); loadData(); }}
            disabled={loading || refreshing || isLoadingOverdue}
            className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
            } ${(loading || refreshing || isLoadingOverdue) ? 'opacity-70 cursor-not-allowed' : ''}`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${(refreshing || loading || isLoadingOverdue) ? 'animate-spin' : ''}`} />
            <span>{(loading || refreshing || isLoadingOverdue) ? 'Sincronizando...' : 'Sincronizar Dados'}</span>
          </button>
        </div>
      </div>

      {/* ── Banner de Alerta: Pagamentos Pix Aprovados Aguardando Baixa Manual no ERP ── */}
      {receivedPayments.some((p) => !p.audited) && (
        <div className={`p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          isDark
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            : 'bg-amber-50 border-amber-300 text-amber-900 shadow-sm'
        }`}>
          <div className="flex items-start space-x-3">
            <span className="p-2 rounded-xl bg-amber-500/20 text-amber-500 shrink-0 mt-0.5">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center space-x-1.5">
                <span>⚠️ Atenção: {receivedPayments.filter((p) => !p.audited).length} Pagamento(s) Pix Aprovado(s) Aguardando Baixa Manual no ERP MobLink</span>
              </h3>
              <p className="text-xs mt-1 leading-relaxed opacity-90">
                Os clientes efetuaram o pagamento via Pix no site ("Meu Crediário"). Como as faturas são consultadas em tempo real no MobLink ERP, você deve <strong>efetuar a baixa manual no caixa/sistema da loja</strong> e marcar o check de conferência para concluir a auditoria.
              </p>
            </div>
          </div>
          <button
            onClick={() => { setActiveTab('received'); setAuditFilter('pending'); }}
            className="px-4 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 transition-all cursor-pointer shrink-0 self-end md:self-center"
          >
            Verificar Pendências ({receivedPayments.filter((p) => !p.audited).length})
          </button>
        </div>
      )}

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Recebido */}
        <div className={`p-4 rounded-2xl border ${cardBase}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Total Recebido
            </span>
            <span className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>
          <p className="text-xl font-black font-mono tabular-nums mt-2 text-emerald-500">
            {formatCurrency(totalReceivedAmount)}
          </p>
          <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {receivedPayments.length} pagamento(s) confirmado(s)
          </p>
        </div>

        {/* Card 2: Conciliado / Auditado */}
        <div className={`p-4 rounded-2xl border ${cardBase}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Auditado por Admin
            </span>
            <span className="p-2 rounded-lg bg-sky-500/15 text-sky-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="text-xl font-black font-mono tabular-nums mt-2 text-sky-400">
            {formatCurrency(totalAuditedAmount)}
          </p>
          <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {receivedPayments.filter(p => p.audited).length} pagamento(s) conferido(s)
          </p>
        </div>

        {/* Card 3: Pendente de Conferência */}
        <div className={`p-4 rounded-2xl border ${cardBase}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Aguardando Conferência
            </span>
            <span className="p-2 rounded-lg bg-amber-500/15 text-amber-400">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="text-xl font-black font-mono tabular-nums mt-2 text-amber-400">
            {formatCurrency(totalPendingAuditAmount)}
          </p>
          <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {receivedPayments.filter(p => !p.audited).length} item(ns) pendente(s) de check
          </p>
        </div>

        {/* Card 4: Total Em Atraso */}
        <div className={`p-4 rounded-2xl border ${cardBase}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Inadimplência em Atraso
            </span>
            <span className="p-2 rounded-lg bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="text-xl font-black font-mono tabular-nums mt-2 text-rose-400">
            {formatCurrency(totalOverdueAmountAll)}
          </p>
          <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {overdueClientGroups.length} cliente(s) · {totalOverdueCount} fatura(s)
          </p>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="flex items-center space-x-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('received')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === 'received'
              ? (isDark ? 'bg-[#007aff] text-white shadow-lg shadow-[#007aff]/20' : 'bg-[#007aff] text-white shadow-sm')
              : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100')
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Seção 1: Pagamentos Recebidos</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/20 font-mono">
            {receivedPayments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('overdue')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === 'overdue'
              ? (isDark ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/20' : 'bg-rose-600 text-white shadow-sm')
              : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100')
          }`}
        >
          <AlertCircle className="h-4 w-4" />
          <span>Seção 2: Clientes em Atraso (Cobrança)</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/20 font-mono">
            {overdueClientGroups.length}
          </span>
        </button>
      </div>

      {/* ── Search Bar & Filter ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={activeTab === 'received' ? "Buscar cliente, parcela ou ID..." : "Buscar cliente inadimplente..."}
            className={`w-full pl-9 pr-4 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-white focus:border-[#007aff]'
                : 'bg-white border-slate-200 text-slate-900 focus:border-[#007aff]'
            }`}
          />
        </div>

        {activeTab === 'received' && (
          <div className="flex items-center space-x-1 self-end sm:self-auto">
            <span className={`text-xs font-bold mr-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Auditoria:
            </span>
            <button
              onClick={() => setAuditFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                auditFilter === 'all'
                  ? (isDark ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-900')
                  : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100')
              }`}
            >
              Todos
            </button>
            <button
              onClick={() => setAuditFilter('audited')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                auditFilter === 'audited'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100')
              }`}
            >
              ✓ Conferidos
            </button>
            <button
              onClick={() => setAuditFilter('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                auditFilter === 'pending'
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100')
              }`}
            >
              Pendente
            </button>
          </div>
        )}
      </div>

      {/* ── SECTION 1: PAGAMENTOS RECEBIDOS (TAB 1) ── */}
      {activeTab === 'received' && (
        <div className={`rounded-2xl border overflow-hidden ${cardBase}`}>
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black flex items-center space-x-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span>Pagamentos Pix Recebidos na Área do Cliente (Meu Crediário)</span>
              </h2>
              <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Conferência bancária das transações Pix Mercado Pago para auditoria no extrato antes da baixa no ERP da loja.
              </p>
            </div>
            <span className={`text-xs font-bold shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {filteredReceived.length} registro(s) Pix
            </span>
          </div>

          {filteredReceived.length === 0 ? (
            <div className="py-12 text-center space-y-2 px-4">
              {pixLoadError ? (
                <>
                  <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto opacity-80" />
                  <p className={`text-sm font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {pixLoadError}
                  </p>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-10 w-10 text-slate-400 mx-auto opacity-50" />
                  <p className={`text-sm font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {receivedPayments.length === 0
                      ? 'Nenhum pagamento Pix aprovado registrado até o momento.'
                      : 'Nenhum pagamento recebido encontrado no filtro atual.'}
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className={`text-[11px] font-black uppercase tracking-wider border-b ${
                    isDark ? 'bg-slate-900/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}>
                    <th className="py-3 px-4">Check Conferência</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4">Mensalidade / Parcela</th>
                    <th className="py-3 px-4">Valor Pago no Pix (MP)</th>
                    <th className="py-3 px-4">Data / Método</th>
                    <th className="py-3 px-4">ID Transação</th>
                  </tr>
                </thead>
                <tbody className={`divide-y text-xs font-medium ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                  {filteredReceived.map((payment) => (
                    <tr 
                      key={payment.id}
                      className={`transition-colors ${
                        payment.audited
                          ? (isDark ? 'bg-emerald-950/20 hover:bg-emerald-950/30' : 'bg-emerald-50/50 hover:bg-emerald-50')
                          : (isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50')
                      }`}
                    >
                      {/* Check Conferência Bancária & Baixa no ERP */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          onClick={() => toggleAudit(payment.payment_id)}
                          className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                            payment.audited
                              ? (isDark
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300')
                              : (isDark
                                  ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20'
                                  : 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100')
                          }`}
                          title={payment.audited ? "Conferido no extrato bancário e baixado no ERP local da loja" : "Clique para marcar como conferido no extrato do banco e baixado no ERP"}
                        >
                          {payment.audited ? (
                            <>
                              <CheckSquare className="h-4 w-4 text-emerald-500 shrink-0" />
                              <span>✓ Conferido & Baixado no ERP</span>
                            </>
                          ) : (
                            <>
                              <Square className="h-4 w-4 text-amber-500 shrink-0" />
                              <span>Conferir no Extrato & Baixar</span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* Cliente (Nome do Cadastro e CPF) */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center space-x-2.5">
                          <div className={`h-8 w-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                            isDark ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-800'
                          }`}>
                            {payment.clientName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className={`font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {payment.clientName}
                            </p>
                            {payment.clientCpf ? (
                              <p className={`text-[10px] font-mono font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                CPF: {payment.clientCpf}
                              </p>
                            ) : payment.clientEmail && (
                              <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {payment.clientEmail}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Mensalidade / Parcela */}
                      <td className="py-3.5 px-4 font-bold">
                        <span className={`px-2 py-1 rounded-md text-xs ${
                          isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-800'
                        }`}>
                          {payment.parcelDescription}
                        </span>
                      </td>

                      {/* Valor Pago no Pix (Mercado Pago) */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center space-x-1 font-mono font-black text-sm text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                          <DollarSign className="h-3.5 w-3.5" />
                          <span>{formatCurrency(payment.amount)}</span>
                        </span>
                      </td>

                      {/* Data / Método */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div>
                          <p className={`font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {payment.paymentDate}
                          </p>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-50 text-sky-700'
                          }`}>
                            {payment.method}
                          </span>
                        </div>
                      </td>

                      {/* ID Transação */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        #{payment.payment_id}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── SECTION 2: CLIENTES EM ATRASO (INADIMPLENTES) (TAB 2) ── */}
      {activeTab === 'overdue' && (
        <div className="space-y-4">
          <div className={`p-4 rounded-2xl border flex items-center justify-between ${cardBase}`}>
            <h2 className="text-sm font-black flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 text-rose-500" />
              <span>Clientes com Mensalidades em Atraso</span>
            </h2>
            <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {filteredOverdueGroups.length} cliente(s) inadimplente(s)
            </span>
          </div>

          {isLoadingOverdue ? (
            <div className={`py-12 text-center space-y-3 rounded-2xl border ${cardBase}`}>
              <RefreshCw className="h-8 w-8 text-[#007aff] animate-spin mx-auto opacity-80" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {syncStatusMessage || 'Consultando inadimplência em tempo real no MobLink ERP...'}
              </p>
              <p className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                Cruzando dados de clientes, parcelas vencidas e pagamentos Pix.
              </p>
            </div>
          ) : filteredOverdueGroups.length === 0 ? (
            <div className={`py-12 text-center space-y-2 rounded-2xl border ${cardBase}`}>
              <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto opacity-75" />
              <p className={`text-sm font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Nenhum cliente inadimplente encontrado!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOverdueGroups.map((group) => {
                const isExpanded = expandedClientIds.has(group.moblinkId);
                const overdueOnly = group.installments.filter((i) => i.daysOverdue > 0);

                return (
                  <div key={group.moblinkId} className={`rounded-2xl border overflow-hidden ${cardBase}`}>
                    {/* Header do Cliente Inadimplente */}
                    <div
                      onClick={() => toggleClientExpand(group.moblinkId)}
                      className={`p-4 flex items-center justify-between cursor-pointer transition-colors ${
                        isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center font-black text-sm shrink-0">
                          {group.clientName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center space-x-2 flex-wrap">
                            <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {group.clientName}
                            </h3>
                            {group.clientCpf && (
                              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
                              }`}>
                                CPF: {group.clientCpf}
                              </span>
                            )}
                          </div>
                          <p className={`text-xs font-bold mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {group.installments.length} parcela(s) cadastradas ·{' '}
                            <span className="text-rose-500 font-extrabold">
                              {overdueOnly.length} em atraso
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 shrink-0">
                        {/* Total Vencido */}
                        <div className="text-right">
                          <p className="text-xs font-bold text-slate-400">Total Devido</p>
                          <p className="text-sm font-black font-mono text-rose-500">
                            {formatCurrency(group.totalOverdueAmount)}
                          </p>
                        </div>

                        {/* Botão de Cobrança Agrupada via WhatsApp */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenWhatsAppGroupBilling(group);
                          }}
                          className="flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-black bg-[#25d366] hover:bg-[#20bd5a] text-white shadow-sm transition-all cursor-pointer"
                          title="Enviar mensagem com todas as parcelas pendentes via WhatsApp"
                        >
                          <MessageSquare className="h-3.5 w-3.5 fill-current" />
                          <span className="hidden sm:inline">Cobrar Todas (WhatsApp)</span>
                          <span className="sm:hidden">Cobrar</span>
                        </button>

                        <button className="p-1 rounded-lg text-slate-400">
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Múltiplas Faturas do Cliente */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden border-t border-slate-200 dark:border-slate-800"
                        >
                          <div className={`p-4 ${isDark ? 'bg-slate-950/40' : 'bg-slate-50/50'}`}>
                            <p className={`text-xs font-black uppercase tracking-wider mb-3 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              Múltiplas Faturas Pendentes ({group.installments.length}):
                            </p>

                            <div className="space-y-2.5">
                              {group.installments.map((inst) => {
                                const isOverdue = inst.daysOverdue > 0;

                                return (
                                  <div
                                    key={inst.id}
                                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border gap-3 ${
                                      isOverdue
                                        ? (isDark ? 'bg-rose-950/30 border-rose-500/40' : 'bg-rose-50 border-rose-300')
                                        : (isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200')
                                    }`}
                                  >
                                    {/* Left: Parcel info */}
                                    <div className="flex items-center space-x-3">
                                      <span className={`p-2 rounded-lg ${
                                        isOverdue ? 'bg-rose-500/20 text-rose-400' : 'bg-sky-500/20 text-sky-400'
                                      }`}>
                                        <FileText className="h-4 w-4" />
                                      </span>
                                      <div>
                                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                          <p className={`text-xs font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                            {inst.description}
                                          </p>
                                          {inst.carneNumber && !inst.description.includes(`Carnê nº ${inst.carneNumber}`) && (
                                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 border border-sky-500/30">
                                              Carnê nº {inst.carneNumber}
                                            </span>
                                          )}
                                          {inst.isWithinGracePeriod && (
                                            <span
                                              className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                              title={`Sem multa do site até ${inst.graceDays} dia(s) após o vencimento`}
                                            >
                                              Carência ({inst.daysOverdue}/{inst.graceDays}d)
                                            </span>
                                          )}
                                          {inst.hasPenalty && (
                                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30" title={`Multa de ${inst.penaltyPercentage || 3}%: ${formatCurrency(inst.penaltyAmount || 0)}`}>
                                              +{inst.penaltyPercentage || 3}% Multa
                                            </span>
                                          )}
                                          {inst.hasInterest && (
                                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                              + Juros ERP
                                            </span>
                                          )}
                                        </div>
                                        <p className={`text-[11px] font-bold mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                          Vencimento: <span className="font-mono">{formatDate(inst.dueDate)}</span> ·{' '}
                                          {isOverdue ? (
                                            <span className="text-rose-500 font-black">
                                              {inst.daysOverdue} dia(s) em atraso
                                            </span>
                                          ) : (
                                            <span className="text-sky-500 font-black">A vencer</span>
                                          )}
                                        </p>
                                      </div>
                                    </div>

                                    {/* Right: Value + Individual WhatsApp Billing Button */}
                                    <div className="flex items-center justify-between sm:justify-end space-x-3">
                                      <div className="text-right">
                                        <p className={`text-xs font-mono font-black ${
                                          isOverdue ? 'text-rose-500' : 'text-emerald-500'
                                        }`}>
                                          {formatCurrency(inst.displayAmount)}
                                        </p>
                                      </div>

                                      <button
                                        onClick={() => handleOpenWhatsAppBilling(group.clientName, group.clientPhone, inst)}
                                        className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-[#25d366] hover:bg-[#20bd5a] text-white transition-all cursor-pointer shadow-sm"
                                        title="Cobrar somente esta parcela via WhatsApp"
                                      >
                                        <MessageSquare className="h-3 w-3 fill-current" />
                                        <span>Cobrar Parcela</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
