import React from 'react';
import { useApp } from '../context/AppContext';
import {
  Truck,
  ShieldCheck,
  CreditCard,
  ShoppingCart,
} from 'lucide-react';

interface SaldaoBannerProps {
  discountPercent?: number;
  bannerText?: string;
  onViewAll?: () => void;
}

export const SaldaoBanner: React.FC<SaldaoBannerProps> = ({
  discountPercent = 20,
  onViewAll,
}) => {
  const { saldaoConfig, storeThemeTokens } = useApp();
  const isOutubroRosa = storeThemeTokens.isOutubroRosa;

  const customLabel = saldaoConfig?.tagLabel?.trim();
  const firstLine = customLabel && customLabel.toUpperCase() !== 'SALDÃO'
    ? `${customLabel} de`
    : 'Saldão de';

  return (
    <div
      id="saldao-destaque-banner"
      onClick={onViewAll}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onViewAll) {
          e.preventDefault();
          onViewAll();
        }
      }}
      className={`relative overflow-hidden rounded-2xl sm:rounded-3xl lg:rounded-[28px] border text-white select-none group cursor-pointer transition-all duration-300 shadow-2xl ${
        isOutubroRosa
          ? 'border-pink-400/40 bg-[#1A0612] shadow-pink-950/50'
          : 'border-amber-500/35 bg-[#09080A] shadow-black/50'
      }`}
    >
      {/* 1. Foto de Estúdio do Pódio com Produtos (Direita) */}
      <img
        src="/saldao-showcase.jpg"
        alt="Saldão de Calçados e Acessórios"
        loading="eager"
        className="absolute inset-0 w-full h-full object-cover object-[78%_center] sm:object-[72%_center] lg:object-right transition-transform duration-700 group-hover:scale-[1.03] pointer-events-none"
      />

      {/* 2. Máscara de Contraste Esquerda -> Direita para Tipografia Nítida */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isOutubroRosa
            ? 'linear-gradient(90deg, rgba(26,6,18,0.97) 0%, rgba(26,6,18,0.92) 42%, rgba(26,6,18,0.45) 68%, rgba(26,6,18,0.12) 100%)'
            : 'linear-gradient(90deg, rgba(8,7,9,0.97) 0%, rgba(10,8,10,0.92) 44%, rgba(12,9,8,0.42) 68%, rgba(10,8,8,0.08) 100%)',
        }}
      />

      {/* Degradê inferior suave para destacar a barra de confiança */}
      <div
        className="absolute inset-x-0 bottom-0 h-28 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(7,6,8,0.86) 100%)',
        }}
      />

      {/* 3. Acentos Diagonais Luminosos (Canto Superior Esquerdo e Inferior Direito) */}
      <div
        className="absolute -top-10 -left-10 w-44 h-28 -rotate-[24deg] pointer-events-none opacity-90"
        style={{
          background: isOutubroRosa
            ? 'linear-gradient(135deg, #EC4899 0%, #DB2777 55%, transparent 100%)'
            : 'linear-gradient(135deg, #FF9900 0%, #FF5500 55%, transparent 100%)',
          filter: 'blur(2px)',
        }}
      />
      <div
        className="absolute -bottom-10 -right-8 w-52 h-28 -rotate-[24deg] pointer-events-none opacity-85"
        style={{
          background: isOutubroRosa
            ? 'linear-gradient(135deg, transparent 0%, #EC4899 50%, #F472B6 100%)'
            : 'linear-gradient(135deg, transparent 0%, #FF6B00 45%, #FFB300 100%)',
          filter: 'blur(2px)',
        }}
      />

      {/* Brilho quente sutil atrás do selo de desconto */}
      <div
        className="absolute left-[28%] sm:left-[34%] top-1/2 -translate-y-1/2 w-56 h-56 rounded-full pointer-events-none opacity-45 blur-3xl"
        style={{
          background: isOutubroRosa
            ? 'radial-gradient(circle, rgba(236,72,153,0.75) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(255,140,0,0.75) 0%, transparent 70%)',
        }}
      />

      {/* 4. Conteúdo Principal */}
      <div className="relative z-10 px-4 sm:px-7 lg:px-9 pt-4 sm:pt-5 lg:pt-6 pb-3.5 sm:pb-4 flex flex-col justify-between gap-4 sm:gap-5">
        {/* Linha Superior: Pill ENVIO EXPRESSO (esq) + Botão CTA Branco (dir) */}
        <div className="flex items-start justify-between gap-3">
          {/* Pill ENVIO EXPRESSO */}
          <div
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-full shadow-lg border border-white/25 ${
              isOutubroRosa
                ? 'bg-gradient-to-r from-[#DB2777] via-[#EC4899] to-[#F472B6] shadow-pink-600/30'
                : 'bg-gradient-to-r from-[#FF6200] via-[#FF8400] to-[#FFAE00] shadow-orange-600/35'
            }`}
          >
            <span className="flex items-center gap-0.5 text-white">
              <span className="flex flex-col gap-[2px] mr-0.5 opacity-90">
                <span className="w-2.5 h-[1.5px] bg-white rounded-full" />
                <span className="w-1.5 h-[1.5px] bg-white rounded-full self-end" />
                <span className="w-2 h-[1.5px] bg-white rounded-full" />
              </span>
              <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
            </span>
            <span className="text-[10px] sm:text-xs font-black italic uppercase tracking-wider text-white">
              ENVIO EXPRESSO
            </span>
          </div>

          {/* Botão CTA Pílula Branca (Topo Direito) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onViewAll) onViewAll();
            }}
            className={`hidden sm:inline-flex items-center gap-2.5 px-4 lg:px-5 py-2 rounded-full bg-white hover:bg-amber-50 text-slate-950 shadow-2xl shadow-black/50 border-2 ${
              isOutubroRosa ? 'border-pink-200/80' : 'border-amber-200/80'
            } transition-all duration-200 hover:scale-[1.03] active:scale-95 cursor-pointer shrink-0`}
          >
            <span className="flex items-center text-slate-900">
              <span className="flex flex-col gap-[2px] mr-0.5">
                <span className="w-2 h-[1.5px] bg-slate-900 rounded-full" />
                <span className="w-1.5 h-[1.5px] bg-slate-900 rounded-full self-end" />
                <span className="w-2.5 h-[1.5px] bg-slate-900 rounded-full" />
              </span>
              <ShoppingCart className="w-5 h-5 stroke-[2.4]" />
            </span>
            <span className="text-left leading-tight">
              <span className="block text-sm lg:text-[15px] font-black italic tracking-tight text-slate-950">
                Compre agora!
              </span>
              <span className="block text-[9.5px] font-semibold text-slate-600">
                Aproveite por tempo limitado.
              </span>
            </span>
          </button>
        </div>

        {/* Linha Central: Headline Esquerda + Selo 3D -XX% OFF */}
        <div className="flex flex-col md:flex-row md:items-center gap-4 sm:gap-6 lg:gap-8 lg:pr-[34%] xl:pr-[38%]">
          {/* Bloco Tipográfico Esquerdo */}
          <div className="space-y-1.5 shrink-0">
            <h2 className="leading-[0.95] tracking-tight">
              <span className="block text-2xl sm:text-4xl lg:text-[42px] font-black text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.6)]">
                {firstLine}
              </span>
              <span
                className={`block text-3xl sm:text-5xl lg:text-[52px] font-black italic bg-clip-text text-transparent drop-shadow-[0_4px_14px_rgba(255,120,0,0.35)] ${
                  isOutubroRosa
                    ? 'bg-gradient-to-b from-[#FBCFE8] via-[#F472B6] to-[#DB2777]'
                    : 'bg-gradient-to-b from-[#FFE066] via-[#FFA500] to-[#FF5E00]'
                }`}
              >
                Calçados
              </span>
              <span className="block text-xl sm:text-3xl lg:text-[32px] font-bold italic text-white/95 mt-0.5">
                e muito mais!
              </span>
            </h2>

            {/* Traço luminoso curvo */}
            <div className="pt-0.5">
              <svg
                viewBox="0 0 260 12"
                className="w-44 sm:w-56 h-2.5 overflow-visible"
                fill="none"
              >
                <path
                  d="M 2 9 Q 120 1 258 4"
                  stroke={isOutubroRosa ? '#F472B6' : '#FF8C00'}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Subtítulo / Tagline */}
            <p className="text-xs sm:text-sm lg:text-[15px] italic text-white/90 font-medium pt-0.5">
              Estilo, qualidade e{' '}
              <span className={isOutubroRosa ? 'text-pink-300 font-black' : 'text-[#FFB300] font-black'}>
                economia
              </span>{' '}
              em um só lugar!
            </p>
          </div>

          {/* Selo 3D de Alto Impacto: -XX% OFF (Dinâmico) */}
          <div className="relative inline-flex flex-col items-start self-start md:self-center shrink-0">
            {/* 3 Faíscas de Energia no Topo Esquerdo */}
            <svg
              viewBox="0 0 54 44"
              className="absolute -top-6 -left-2 w-10 h-8 sm:w-12 sm:h-10 pointer-events-none"
              fill="none"
            >
              <path d="M 10 38 L 4 22 L 15 24 Z" fill={isOutubroRosa ? '#F472B6' : '#FFB800'} />
              <path d="M 24 30 L 22 8 L 32 14 Z" fill={isOutubroRosa ? '#FBCFE8' : '#FFD54F'} />
              <path d="M 38 30 L 44 14 L 50 22 Z" fill={isOutubroRosa ? '#EC4899' : '#FF9100'} />
            </svg>

            {/* Placa -XX% */}
            <div
              className={`relative -skew-x-6 rounded-2xl border-2 px-4 sm:px-5 py-1.5 sm:py-2 bg-gradient-to-b from-[#2A1B10]/90 via-[#17110C]/95 to-[#0E0A08]/95 backdrop-blur-sm ${
                isOutubroRosa
                  ? 'border-pink-400/80 shadow-[0_0_28px_rgba(236,72,153,0.45)]'
                  : 'border-amber-400/80 shadow-[0_0_28px_rgba(255,140,0,0.45)]'
              }`}
            >
              <span
                className="block text-4xl sm:text-6xl lg:text-[66px] font-black leading-none tracking-tighter text-white"
                style={{
                  textShadow: isOutubroRosa
                    ? '0 4px 0 #9D174D, 0 8px 18px rgba(0,0,0,0.75)'
                    : '0 4px 0 #B44300, 0 8px 18px rgba(0,0,0,0.75)',
                }}
              >
                -{discountPercent}%
              </span>
            </div>

            {/* Faixa OFF Dourada/Âmbar */}
            <div
              className={`-mt-2.5 ml-6 sm:ml-8 -skew-x-6 rounded-xl px-5 sm:px-7 py-1 sm:py-1.5 border shadow-xl ${
                isOutubroRosa
                  ? 'bg-gradient-to-b from-[#F9A8D4] via-[#EC4899] to-[#BE185D] border-pink-200/70 text-white'
                  : 'bg-gradient-to-b from-[#FFE055] via-[#FFB300] to-[#E67300] border-amber-200/70 text-[#1E140B]'
              }`}
            >
              <span className="block text-xl sm:text-3xl lg:text-[32px] font-black leading-none tracking-wider">
                OFF
              </span>
            </div>
          </div>

          {/* CTA Mobile (visível em telas < sm) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onViewAll) onViewAll();
            }}
            className="sm:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-slate-950 font-black text-xs shadow-xl active:scale-95 w-fit"
          >
            <ShoppingCart className="w-4 h-4 stroke-[2.5]" />
            <span>Compre agora!</span>
          </button>
        </div>

        {/* 5. Barra Inferior de Confiança (Pílula Escura Translúcida com 3 Pilares) */}
        <div
          className={`w-full rounded-2xl sm:rounded-full bg-black/65 backdrop-blur-md border px-4 sm:px-6 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-0 sm:divide-x divide-white/15 ${
            isOutubroRosa ? 'border-pink-400/30' : 'border-amber-400/30'
          }`}
        >
          <div className="flex items-center sm:justify-center gap-2.5 sm:pr-4">
            <ShieldCheck
              className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.2] ${
                isOutubroRosa ? 'text-pink-400' : 'text-[#FFA800]'
              }`}
            />
            <span className="text-xs sm:text-[13px] font-bold text-white tracking-tight">
              Compra Segura
            </span>
          </div>

          <div className="flex items-center sm:justify-center gap-2.5 sm:px-4">
            <CreditCard
              className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.2] ${
                isOutubroRosa ? 'text-pink-400' : 'text-[#FFA800]'
              }`}
            />
            <span className="text-xs sm:text-[13px] font-bold text-white tracking-tight">
              Diversas Formas de Pagamento
            </span>
          </div>

          <div className="flex items-center sm:justify-center gap-2.5 sm:pl-4">
            <Truck
              className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.2] ${
                isOutubroRosa ? 'text-pink-400' : 'text-[#FFA800]'
              }`}
            />
            <span className="text-xs sm:text-[13px] font-bold text-white tracking-tight">
              Entrega para todo o Brasil
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
