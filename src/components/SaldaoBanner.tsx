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
          ? 'border-pink-400/40 bg-[#160510] shadow-pink-950/50'
          : 'border-amber-500/35 bg-[#080709] shadow-black/60'
      }`}
    >
      {/* 1. Foto de Estúdio dos Produtos + Pódio (Enquadrada para exibir tênis, bolsa, perfume e pódio inteiros) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src="/saldao-showcase.jpg"
          alt="Saldão de Calçados e Acessórios"
          loading="eager"
          className="w-full h-full object-cover object-[84%_72%] sm:object-[78%_68%] lg:object-[92%_64%] lg:scale-[1.04] transition-transform duration-700 group-hover:scale-[1.07]"
        />
      </div>

      {/* 2. Máscara de Contraste Suave Esquerda -> Direita (preservando nitidez e brilho nos produtos à direita) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isOutubroRosa
            ? 'linear-gradient(90deg, rgba(22,5,16,0.97) 0%, rgba(22,5,16,0.90) 36%, rgba(22,5,16,0.48) 56%, rgba(22,5,16,0.06) 76%, rgba(22,5,16,0.02) 100%)'
            : 'linear-gradient(90deg, rgba(8,7,9,0.98) 0%, rgba(10,8,9,0.92) 36%, rgba(14,10,8,0.48) 55%, rgba(12,9,7,0.05) 75%, rgba(10,8,7,0.02) 100%)',
        }}
      />

      {/* Iluminação quente de estúdio conectando o selo -XX% aos produtos */}
      <div
        className="absolute left-[32%] sm:left-[38%] top-[44%] -translate-y-1/2 w-[320px] h-[220px] rounded-full pointer-events-none opacity-55 blur-3xl"
        style={{
          background: isOutubroRosa
            ? 'radial-gradient(circle, rgba(236,72,153,0.75) 0%, rgba(219,39,119,0.25) 45%, transparent 72%)'
            : 'radial-gradient(circle, rgba(255,153,0,0.78) 0%, rgba(255,94,0,0.28) 45%, transparent 72%)',
        }}
      />

      {/* Degradê inferior fino apenas sob a barra de confiança */}
      <div
        className="absolute inset-x-0 bottom-0 h-20 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(7,6,8,0.88) 100%)',
        }}
      />

      {/* 3. Acentos Curvos Luminosos (SVG fluido no topo esquerdo e canto inferior direito) */}
      <svg
        viewBox="0 0 220 120"
        className="absolute top-0 left-0 w-36 sm:w-48 h-20 sm:h-24 pointer-events-none"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="saldaoTopArc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isOutubroRosa ? '#F472B6' : '#FFB700'} />
            <stop offset="65%" stopColor={isOutubroRosa ? '#DB2777' : '#FF5E00'} />
            <stop offset="100%" stopColor={isOutubroRosa ? '#831843' : '#9A2E00'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M 0 0 L 185 0 C 125 22, 58 64, 0 112 Z" fill="url(#saldaoTopArc)" opacity="0.92" />
        <path
          d="M 185 0 C 125 22, 58 64, 0 112"
          stroke={isOutubroRosa ? '#FBCFE8' : '#FFE082'}
          strokeWidth="2"
          strokeOpacity="0.65"
        />
      </svg>

      <svg
        viewBox="0 0 240 130"
        className="absolute bottom-0 right-0 w-40 sm:w-56 h-20 sm:h-28 pointer-events-none"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="saldaoBottomArc" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor={isOutubroRosa ? '#F472B6' : '#FFB300'} />
            <stop offset="55%" stopColor={isOutubroRosa ? '#DB2777' : '#FF5E00'} />
            <stop offset="100%" stopColor={isOutubroRosa ? '#831843' : '#9A2E00'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M 240 130 L 45 130 C 118 106, 185 62, 240 10 Z" fill="url(#saldaoBottomArc)" opacity="0.92" />
        <path
          d="M 45 130 C 118 106, 185 62, 240 10"
          stroke={isOutubroRosa ? '#FBCFE8' : '#FFE082'}
          strokeWidth="2"
          strokeOpacity="0.55"
        />
      </svg>

      {/* 4. Conteúdo Principal */}
      <div className="relative z-10 px-4 sm:px-7 lg:px-9 pt-4 sm:pt-5 pb-3.5 sm:pb-4 flex flex-col justify-between gap-3 sm:gap-4 min-h-[250px] lg:min-h-[300px]">
        {/* Botão CTA Flutuante no Topo Direito (Desktop/Tablet) */}
        <div className="flex items-start justify-between gap-3">
          {/* Pill ENVIO EXPRESSO */}
          <div
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-full shadow-lg border border-white/30 ${
              isOutubroRosa
                ? 'bg-gradient-to-r from-[#DB2777] via-[#EC4899] to-[#F472B6] shadow-pink-600/35'
                : 'bg-gradient-to-r from-[#FF5E00] via-[#FF8400] to-[#FFB300] shadow-orange-600/40'
            }`}
          >
            <span className="flex items-center gap-0.5 text-white">
              <span className="flex flex-col gap-[2px] mr-0.5 opacity-95">
                <span className="w-2.5 h-[1.5px] bg-white rounded-full" />
                <span className="w-1.5 h-[1.5px] bg-white rounded-full self-end" />
                <span className="w-2 h-[1.5px] bg-white rounded-full" />
              </span>
              <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
            </span>
            <span className="text-[10px] sm:text-xs font-black italic uppercase tracking-wider text-white drop-shadow-xs">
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
            className={`hidden sm:inline-flex items-center gap-2.5 px-4 lg:px-5 py-2 rounded-full bg-gradient-to-b from-white to-amber-50/90 hover:from-white hover:to-white text-slate-950 shadow-2xl shadow-black/60 border-2 ${
              isOutubroRosa ? 'border-pink-200/90' : 'border-amber-200/90'
            } transition-all duration-200 hover:scale-[1.04] active:scale-95 cursor-pointer shrink-0`}
          >
            <span className="flex items-center text-slate-950">
              <span className="flex flex-col gap-[2px] mr-0.5">
                <span className="w-2 h-[1.5px] bg-slate-950 rounded-full" />
                <span className="w-1.5 h-[1.5px] bg-slate-950 rounded-full self-end" />
                <span className="w-2.5 h-[1.5px] bg-slate-950 rounded-full" />
              </span>
              <ShoppingCart className="w-5 h-5 stroke-[2.5]" />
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

        {/* Linha Central: Headline Esquerda + Selo 3D -XX% OFF Gigante (alinhado ao centro-esquerda sem vazio excessivo) */}
        <div className="flex flex-col md:flex-row md:items-center gap-4 sm:gap-6 lg:gap-7 lg:pr-[38%] xl:pr-[41%] my-auto">
          {/* Bloco Tipográfico Esquerdo */}
          <div className="space-y-1 shrink-0">
            <h2 className="leading-[0.92] tracking-tight">
              <span className="block text-3xl sm:text-4xl lg:text-[46px] font-black text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]">
                {firstLine}
              </span>
              <span
                className={`block text-4xl sm:text-5xl lg:text-[58px] font-black italic bg-clip-text text-transparent pb-0.5 ${
                  isOutubroRosa
                    ? 'bg-gradient-to-b from-[#FCE7F3] via-[#F472B6] to-[#DB2777]'
                    : 'bg-gradient-to-b from-[#FFE680] via-[#FFA800] to-[#FF5500]'
                }`}
                style={{
                  filter: isOutubroRosa
                    ? 'drop-shadow(0 4px 12px rgba(236,72,153,0.35))'
                    : 'drop-shadow(0 4px 12px rgba(255,115,0,0.35))',
                }}
              >
                Calçados
              </span>
              <span className="block text-2xl sm:text-3xl lg:text-[34px] font-bold italic text-white/95">
                e muito mais!
              </span>
            </h2>

            {/* Traço luminoso curvo */}
            <div className="pt-0.5">
              <svg
                viewBox="0 0 260 10"
                className="w-48 sm:w-60 h-2.5 overflow-visible"
                fill="none"
              >
                <path
                  d="M 2 8 Q 125 0 258 4"
                  stroke={isOutubroRosa ? '#F472B6' : '#FF8C00'}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Tagline */}
            <p className="text-xs sm:text-sm lg:text-[15px] italic text-white/90 font-medium pt-0.5">
              Estilo, qualidade e{' '}
              <span className={isOutubroRosa ? 'text-pink-300 font-black' : 'text-[#FFB300] font-black'}>
                economia
              </span>{' '}
              em um só lugar!
            </p>
          </div>

          {/* Selo 3D de Alto Impacto: -XX% OFF (Dinâmico, mais robusto e compacto) */}
          <div className="relative inline-flex flex-col items-center self-start md:self-center shrink-0 md:ml-1">
            {/* 3 Faíscas de Energia */}
            <svg
              viewBox="0 0 54 44"
              className="absolute -top-6 -left-3 w-11 h-9 sm:w-13 sm:h-11 pointer-events-none"
              fill="none"
            >
              <path d="M 10 38 L 3 21 L 15 24 Z" fill={isOutubroRosa ? '#F472B6' : '#FFB800'} />
              <path d="M 24 30 L 21 6 L 33 13 Z" fill={isOutubroRosa ? '#FBCFE8' : '#FFE066'} />
              <path d="M 38 30 L 45 13 L 51 22 Z" fill={isOutubroRosa ? '#EC4899' : '#FF9100'} />
            </svg>

            {/* Placa -XX% */}
            <div
              className={`relative -skew-x-6 rounded-2xl border-2 px-4 sm:px-5 py-1 sm:py-1.5 bg-gradient-to-b from-[#2E1E11]/95 via-[#18110C]/95 to-[#0D0907]/98 backdrop-blur-md ${
                isOutubroRosa
                  ? 'border-pink-400/90 shadow-[0_0_36px_rgba(236,72,153,0.55),inset_0_1px_1px_rgba(255,255,255,0.25)]'
                  : 'border-amber-400/90 shadow-[0_0_36px_rgba(255,140,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.25)]'
              }`}
            >
              <span
                className="block text-5xl sm:text-7xl lg:text-[82px] xl:text-[88px] font-black leading-[0.92] tracking-tighter text-white"
                style={{
                  textShadow: isOutubroRosa
                    ? '0 5px 0 #9D174D, 0 10px 20px rgba(0,0,0,0.85)'
                    : '0 5px 0 #B84200, 0 10px 20px rgba(0,0,0,0.85)',
                }}
              >
                -{discountPercent}%
              </span>
            </div>

            {/* Faixa OFF Dourada/Âmbar */}
            <div
              className={`-mt-2.5 -skew-x-6 rounded-xl px-7 sm:px-10 py-1 sm:py-1.5 border shadow-2xl ${
                isOutubroRosa
                  ? 'bg-gradient-to-b from-[#F9A8D4] via-[#EC4899] to-[#BE185D] border-pink-200/80 text-white'
                  : 'bg-gradient-to-b from-[#FFE46B] via-[#FFB300] to-[#E67300] border-amber-200/80 text-[#1C1208]'
              }`}
            >
              <span className="block text-2xl sm:text-3xl lg:text-[38px] font-black leading-none tracking-wider">
                OFF
              </span>
            </div>
          </div>

          {/* CTA Mobile */}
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

        {/* 5. Barra Inferior de Confiança (Mais compacta para não cobrir o pódio) */}
        <div
          className={`w-full lg:max-w-[78%] rounded-2xl sm:rounded-full bg-black/70 backdrop-blur-md border px-4 sm:px-6 py-2 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-0 sm:divide-x divide-white/15 ${
            isOutubroRosa ? 'border-pink-400/35' : 'border-amber-400/35'
          }`}
        >
          <div className="flex items-center sm:justify-center gap-2 sm:pr-4">
            <ShieldCheck
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 stroke-[2.2] ${
                isOutubroRosa ? 'text-pink-400' : 'text-[#FFB300]'
              }`}
            />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight">
              Compra Segura
            </span>
          </div>

          <div className="flex items-center sm:justify-center gap-2 sm:px-4">
            <CreditCard
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 stroke-[2.2] ${
                isOutubroRosa ? 'text-pink-400' : 'text-[#FFB300]'
              }`}
            />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight">
              Diversas Formas de Pagamento
            </span>
          </div>

          <div className="flex items-center sm:justify-center gap-2 sm:pl-4">
            <Truck
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 stroke-[2.2] ${
                isOutubroRosa ? 'text-pink-400' : 'text-[#FFB300]'
              }`}
            />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight">
              Entrega para todo o Brasil
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
