import React, { useEffect, useState } from 'react';
import { Percent, CreditCard, Banknote, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { roundCents } from '../../../utils/productPricing';

interface StorePricingConfigCardProps {
  isDark?: boolean;
}

export const StorePricingConfigCard: React.FC<StorePricingConfigCardProps> = ({ isDark = false }) => {
  const { pricingConfig, updatePricingConfig } = useApp();

  const [vistaPercent, setVistaPercent] = useState<string>(
    String(pricingConfig?.vistaDiscountPercent ?? 10)
  );
  const [cartaoPercent, setCartaoPercent] = useState<string>(
    String(pricingConfig?.cartaoDiscountPercent ?? 0)
  );
  const [maxInstallments, setMaxInstallments] = useState<string>(
    String(pricingConfig?.maxInstallments ?? 10)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setVistaPercent(String(pricingConfig?.vistaDiscountPercent ?? 10));
    setCartaoPercent(String(pricingConfig?.cartaoDiscountPercent ?? 0));
    setMaxInstallments(String(pricingConfig?.maxInstallments ?? 10));
  }, [pricingConfig]);

  const parsedVista = Math.max(0, Math.min(95, Number(vistaPercent) || 0));
  const parsedCartao = Math.max(0, Math.min(95, Number(cartaoPercent) || 0));
  const parsedInstallments = Math.max(1, Math.min(12, Math.round(Number(maxInstallments) || 10)));

  const sampleTabela = 199.9;
  const sampleVista = roundCents(sampleTabela * (1 - parsedVista / 100));
  const sampleCartao = roundCents(sampleTabela * (1 - parsedCartao / 100));
  const sampleParcela = roundCents(sampleCartao / parsedInstallments);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSaving(true);
    try {
      await updatePricingConfig({
        vistaDiscountPercent: parsedVista,
        cartaoDiscountPercent: parsedCartao,
        maxInstallments: parsedInstallments,
      });
      setFeedback({
        type: 'success',
        text: 'Regras de preço salvas e aplicadas em tempo real para toda a loja!',
      });
    } catch (err: any) {
      console.error('[StorePricingConfigCard] Erro ao salvar regras de preço:', err);
      setFeedback({
        type: 'error',
        text: err?.message || 'Não foi possível salvar as regras de preço.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className={`rounded-3xl border p-5 sm:p-6 space-y-5 shadow-sm ${
        isDark
          ? 'bg-slate-900/90 border-slate-800 text-white'
          : 'bg-white border-slate-200/90 text-slate-800'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
            <Percent className="h-5 w-5" />
          </div>
          <div>
            <h3 className={`text-base sm:text-lg font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Regras Globais de Preço da Loja (À Vista & Cartão)
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              O MobLink ERP fornece apenas o preço de <strong>Tabela</strong>. Os descontos abaixo são aplicados automaticamente em toda a loja (mantendo centavos exatos).
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Save className="h-4 w-4" />
          <span>{isSaving ? 'Salvando...' : 'Salvar Regras'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className={`flex items-center gap-1.5 text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            <Banknote className="h-3.5 w-3.5 text-emerald-500" />
            <span>Desconto À Vista / Pix (%)</span>
          </label>
          <input
            type="number"
            min={0}
            max={95}
            step={0.5}
            value={vistaPercent}
            onChange={(e) => setVistaPercent(e.target.value)}
            className={`w-full px-3.5 py-2.5 rounded-2xl border text-sm font-bold font-mono outline-none ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-white focus:border-emerald-400'
                : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
            }`}
          />
          <p className="text-[11px] text-slate-400">
            0% = mesmo valor da Tabela do ERP.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className={`flex items-center gap-1.5 text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            <CreditCard className="h-3.5 w-3.5 text-blue-500" />
            <span>Desconto no Cartão (%)</span>
          </label>
          <input
            type="number"
            min={0}
            max={95}
            step={0.5}
            value={cartaoPercent}
            onChange={(e) => setCartaoPercent(e.target.value)}
            className={`w-full px-3.5 py-2.5 rounded-2xl border text-sm font-bold font-mono outline-none ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-white focus:border-blue-400'
                : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-500'
            }`}
          />
          <p className="text-[11px] text-slate-400">
            0% = cartão igual ao preço de Tabela.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            Máximo de Parcelas no Cartão
          </label>
          <input
            type="number"
            min={1}
            max={12}
            step={1}
            value={maxInstallments}
            onChange={(e) => setMaxInstallments(e.target.value)}
            className={`w-full px-3.5 py-2.5 rounded-2xl border text-sm font-bold font-mono outline-none ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-white focus:border-amber-400'
                : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
            }`}
          />
          <p className="text-[11px] text-slate-400">
            Exibido na vitrine e detalhes (1x a 12x).
          </p>
        </div>
      </div>

      {/* Prévia em tempo real */}
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
          isDark
            ? 'bg-slate-950/70 border-slate-800 text-slate-300'
            : 'bg-slate-50 border-slate-200/80 text-slate-600'
        }`}
      >
        <span className="font-bold uppercase tracking-wider text-[10px] text-slate-400">
          Simulação (Tabela ERP R$ {sampleTabela.toFixed(2).replace('.', ',')})
        </span>
        <div className="flex flex-wrap items-center gap-4 font-mono font-bold">
          <span className="text-emerald-600 dark:text-emerald-400">
            À Vista ({parsedVista}% OFF): R$ {sampleVista.toFixed(2).replace('.', ',')}
          </span>
          <span className="text-blue-600 dark:text-blue-400">
            Cartão ({parsedCartao}% OFF): R$ {sampleCartao.toFixed(2).replace('.', ',')} ({parsedInstallments}x de R$ {sampleParcela.toFixed(2).replace('.', ',')})
          </span>
        </div>
      </div>
    </form>
  );
};
