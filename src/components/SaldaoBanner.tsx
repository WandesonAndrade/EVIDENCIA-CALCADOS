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
          : 'bg-[#080808] border-[#FFC247]/25 shadow-black/60'
      } md:h-[235px] lg:h-[256px] xl:h-[268px]`}
    >
      {/* Fundo sutil preto profundo -> preto quente secundário */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isOutubroRosa
            ? 'linear-gradient(105deg, #160510 0%, #240819 52%, #14050E 100%)'
            : 'linear-gradient(105deg, #080808 0%, #17120D 52%, #080808 100%)',
        }}
      />

      {/* Acento curvo laranja/dourado discreto no canto superior esquerdo */}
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

      {/* Acento curvo laranja/dourado discreto no canto inferior direito */}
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

      {/* Container Principal: 3 Blocos Horizontais (32% / 25% / 43% no Desktop) */}
      <div className="relative z-10 h-full w-full flex flex-col md:flex-row items-stretch">
        {/* ÁREA ESQUERDA + CENTRAL (~57% no desktop) com Faixa de Benefícios embaixo */}
        <div className="w-full md:w-[57%] flex flex-col justify-between px-4 sm:px-6 lg:px-8 py-4 sm:py-5 gap-3 sm:gap-4 z-20">
          {/* Linha Superior: Bloco Esquerdo (~56% desta coluna = ~32% total) + Bloco Central (~44% = ~25% total) */}
          <div className="flex flex-row items-center justify-between gap-3 sm:gap-5 my-auto">
            {/* BLOCO ESQUERDO – Chamada Promocional */}
            <div className="w-[56%] text-left">
              <h2 className="leading-[0.96] tracking-tight">
                <span className="block text-xl sm:text-3xl lg:text-[34px] xl:text-[38px] font-bold text-white">
                  {firstLine}
                </span>
                <span
                  className={`block text-2xl sm:text-4xl lg:text-[44px] xl:text-[50px] font-extrabold tracking-tight bg-clip-text text-transparent ${
                    isOutubroRosa
                      ? 'bg-gradient-to-r from-[#F472B6] via-[#FBCFE8] to-[#EC4899]'
                      : 'bg-gradient-to-r from-[#FF9900] via-[#FFC247] to-[#FF9900]'
                  }`}
                >
                  Calçados
                </span>
                <span className="block text-base sm:text-2xl lg:text-[26px] xl:text-[28px] font-bold italic text-white/95 mt-0.5">
                  e muito mais!
                </span>
              </h2>

              {/* Traço decorativo laranja/dourado */}
              <svg
                viewBox="0 0 220 10"
                className="w-32 sm:w-44 lg:w-52 h-2 mt-1.5 overflow-visible"
                fill="none"
              >
                <path
                  d="M 2 7 Q 108 1 218 4"
                  stroke={isOutubroRosa ? '#F472B6' : '#FF9900'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* BLOCO CENTRAL – Painel de Desconto */}
            <div className="w-[44%] flex items-center justify-center">
              <SaldaoDiscountBadge
                discountPercent={discountPercent}
                isOutubroRosa={isOutubroRosa}
              />
            </div>
          </div>

          {/* FAIXA INFERIOR DE BENEFÍCIOS (alinhada na base da área esquerda+central no desktop, 100% no mobile) */}
          <div className="w-full lg:w-[96%]">
            <SaldaoBenefitsBar isOutubroRosa={isOutubroRosa} />
          </div>
        </div>

        {/* BLOCO DIREITO (~43% no desktop) – Composição Fotográfica de Estúdio com Pódio */}
        <div className="hidden md:block relative md:w-[43%] h-full overflow-hidden">
          {/* Halo dourado sutil atrás do pódio */}
          <div
            className="absolute inset-0 pointer-events-none z-10"
            style={{
              background: isOutubroRosa
                ? 'radial-gradient(circle at 60% 55%, rgba(236,72,153,0.18) 0%, transparent 65%)'
                : 'radial-gradient(circle at 60% 55%, rgba(255,194,71,0.16) 0%, transparent 65%)',
            }}
          />

          {/* Fotografia de estúdio (tênis branco, bolsa caramelo, perfume âmbar sobre pódio circular preto com borda dourada) */}
          <img
            src="/saldao-showcase.jpg"
            alt="Tênis branco, bolsa feminina caramelo e perfume âmbar em pódio de estúdio"
            loading="eager"
            className="w-full h-full object-cover object-[86%_62%] scale-[1.22] lg:scale-[1.26] transition-transform duration-700 group-hover:scale-[1.30]"
          />

          {/* Fusão suave da borda esquerda da foto com o preto profundo #080808 */}
          <div
            className="absolute inset-y-0 left-0 w-24 pointer-events-none z-10"
            style={{
              background: isOutubroRosa
                ? 'linear-gradient(90deg, #160510 0%, rgba(22,5,16,0.65) 45%, transparent 100%)'
                : 'linear-gradient(90deg, #100D0A 0%, rgba(16,13,10,0.6) 45%, transparent 100%)',
            }}
          />
        </div>
      </div>
    </section>
  );
};
