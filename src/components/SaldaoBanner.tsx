import React from 'react';
import { useApp } from '../context/AppContext';
import { SaldaoDiscountBadge } from './saldao/SaldaoDiscountBadge';
import { SaldaoBenefitsBar } from './saldao/SaldaoBenefitsBar';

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
  const firstLine =
    customLabel && customLabel.toUpperCase() !== 'SALDÃO'
      ? `${customLabel} de`
      : 'Saldão de';

  return (
    <section
      id="saldao-destaque-banner"
      onClick={onViewAll}
      role="button"
      tabIndex={0}
      aria-label={`${firstLine} Calçados e muito mais! ${discountPercent}% OFF`}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onViewAll) {
          e.preventDefault();
          onViewAll();
        }
      }}
      className={`relative w-full overflow-hidden rounded-[20px] border text-white select-none group cursor-pointer transition-all duration-300 shadow-2xl ${
        isOutubroRosa
          ? 'bg-[#160510] border-pink-400/35 shadow-pink-950/40'
          : 'bg-[#080808] border-[#FFC247]/30 shadow-black/60'
      } md:h-[244px] lg:h-[264px] xl:h-[276px]`}
    >
      {/* 1. Foto de Estúdio Full-Bleed (sem emenda vertical, produtos ampliados e puxados para preencher a metade direita) */}
      <img
        src="/saldao-showcase.jpg"
        alt="Tênis branco, bolsa feminina caramelo e perfume âmbar em pódio de estúdio"
        loading="eager"
        className="hidden md:block absolute inset-0 w-full h-full object-cover object-[86%_60%] lg:scale-[1.16] lg:origin-[88%_58%] transition-transform duration-700 group-hover:scale-[1.20] pointer-events-none"
      />

      {/* 2. Fusão Contínua Esquerda -> Direita (sem linha divisória visível) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isOutubroRosa
            ? 'linear-gradient(90deg, #160510 0%, #1C0614 38%, rgba(22,5,16,0.78) 54%, rgba(22,5,16,0.18) 68%, rgba(22,5,16,0.02) 82%, transparent 100%)'
            : 'linear-gradient(90deg, #080808 0%, #0E0B08 38%, rgba(14,11,8,0.76) 54%, rgba(12,9,7,0.16) 68%, rgba(8,8,8,0.02) 82%, transparent 100%)',
        }}
      />

      {/* Brilho dourado suave conectando o selo -XX% aos produtos */}
      <div
        className="hidden md:block absolute left-[44%] top-1/2 -translate-y-1/2 w-[320px] h-[220px] rounded-full pointer-events-none opacity-35 blur-3xl"
        style={{
          background: isOutubroRosa
            ? 'radial-gradient(circle, rgba(236,72,153,0.7) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(255,153,0,0.7) 0%, transparent 70%)',
        }}
      />

      {/* 3. Acento curvo laranja/dourado no canto superior esquerdo */}
      <svg
        viewBox="0 0 220 96"
        className="absolute top-0 left-0 w-28 sm:w-40 lg:w-48 h-14 sm:h-18 lg:h-20 pointer-events-none z-10"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="heroSaldaoTopArc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isOutubroRosa ? '#F472B6' : '#FFC247'} />
            <stop offset="70%" stopColor={isOutubroRosa ? '#DB2777' : '#FF9900'} />
            <stop offset="100%" stopColor={isOutubroRosa ? '#831843' : '#B85C00'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M 0 0 L 185 0 C 122 18, 56 50, 0 92 Z" fill="url(#heroSaldaoTopArc)" opacity="0.92" />
      </svg>

      {/* 4. Acento curvo laranja/dourado no canto inferior direito */}
      <svg
        viewBox="0 0 240 110"
        className="absolute bottom-0 right-0 w-32 sm:w-44 lg:w-56 h-14 sm:h-20 lg:h-24 pointer-events-none z-20"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="heroSaldaoBottomArc" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor={isOutubroRosa ? '#F472B6' : '#FFC247'} />
            <stop offset="65%" stopColor={isOutubroRosa ? '#DB2777' : '#FF9900'} />
            <stop offset="100%" stopColor={isOutubroRosa ? '#831843' : '#B85C00'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M 240 110 L 52 110 C 122 86, 186 48, 240 6 Z" fill="url(#heroSaldaoBottomArc)" opacity="0.92" />
      </svg>

      {/* 5. Conteúdo Principal (Esquerda + Centro ocupam ~62% para preencher todo espaço até o pódio) */}
      <div className="relative z-10 h-full w-full md:w-[62%] lg:w-[61%] flex flex-col justify-between px-4 sm:px-7 lg:px-9 py-4 sm:py-5 gap-3 sm:gap-3.5">
        {/* Linha Superior: Chamada Promocional (Esquerda) + Selo de Desconto (Centro) */}
        <div className="flex flex-row items-center justify-between gap-4 sm:gap-6 lg:gap-8 my-auto">
          {/* BLOCO ESQUERDO – Chamada Promocional */}
          <div className="text-left shrink-0">
            <h2 className="leading-[0.93] tracking-tight">
              <span className="block text-2xl sm:text-4xl lg:text-[42px] xl:text-[46px] font-bold text-white">
                {firstLine}
              </span>
              <span
                className={`block text-3xl sm:text-5xl lg:text-[54px] xl:text-[60px] font-extrabold tracking-tight bg-clip-text text-transparent ${
                  isOutubroRosa
                    ? 'bg-gradient-to-r from-[#F472B6] via-[#FBCFE8] to-[#EC4899]'
                    : 'bg-gradient-to-r from-[#FF9900] via-[#FFC247] to-[#FF9900]'
                }`}
              >
                Calçados
              </span>
              <span className="block text-lg sm:text-2xl lg:text-[30px] xl:text-[34px] font-bold italic text-white/95 mt-0.5">
                e muito mais!
              </span>
            </h2>

            {/* Traço decorativo laranja/dourado */}
            <svg
              viewBox="0 0 240 10"
              className="w-36 sm:w-52 lg:w-60 h-2.5 mt-1.5 overflow-visible"
              fill="none"
            >
              <path
                d="M 2 7 Q 118 1 238 4"
                stroke={isOutubroRosa ? '#F472B6' : '#FF9900'}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* BLOCO CENTRAL – Painel de Desconto */}
          <div className="flex-1 flex items-center justify-center md:justify-end lg:pr-4">
            <SaldaoDiscountBadge
              discountPercent={discountPercent}
              isOutubroRosa={isOutubroRosa}
            />
          </div>
        </div>

        {/* FAIXA INFERIOR DE BENEFÍCIOS */}
        <div className="w-full">
          <SaldaoBenefitsBar isOutubroRosa={isOutubroRosa} />
        </div>
      </div>
    </section>
  );
};
