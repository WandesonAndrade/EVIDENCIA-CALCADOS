import React from 'react';

interface SaldaoDiscountBadgeProps {
  discountPercent: number;
  isOutubroRosa?: boolean;
}

export const SaldaoDiscountBadge: React.FC<SaldaoDiscountBadgeProps> = ({
  discountPercent,
  isOutubroRosa = false,
}) => {
  return (
    <div className="relative inline-flex flex-col items-center select-none shrink-0">
      {/* Placa principal preta com contorno dourado/laranja e brilho discreto */}
      <div
        className={`relative -skew-x-6 rounded-[18px] border-[1.5px] px-4 sm:px-5 lg:px-6 py-1.5 sm:py-2 bg-[#080808]/95 ${
          isOutubroRosa
            ? 'border-pink-400/90 shadow-[0_0_24px_rgba(236,72,153,0.4)]'
            : 'border-[#FFC247]/90 shadow-[0_0_24px_rgba(255,153,0,0.38)]'
        }`}
      >
        <span
          className="block text-4xl sm:text-5xl lg:text-[58px] xl:text-[66px] font-black leading-[0.95] tracking-tight text-white"
          style={{
            textShadow: isOutubroRosa
              ? '0 3px 0 #9D174D, 0 6px 14px rgba(0,0,0,0.7)'
              : '0 3px 0 #9A4200, 0 6px 14px rgba(0,0,0,0.7)',
          }}
        >
          -{discountPercent}%
        </span>
      </div>

      {/* Faixa inferior laranja/dourada com texto OFF em preto */}
      <div
        className={`-mt-2.5 sm:-mt-3 -skew-x-6 rounded-lg px-5 sm:px-7 py-0.5 sm:py-1 shadow-lg ${
          isOutubroRosa
            ? 'bg-gradient-to-r from-[#EC4899] via-[#F472B6] to-[#EC4899] text-white'
            : 'bg-gradient-to-r from-[#FF9900] via-[#FFC247] to-[#FF9900] text-[#080808]'
        }`}
      >
        <span className="block text-lg sm:text-xl lg:text-2xl font-black leading-none tracking-wider">
          OFF
        </span>
      </div>
    </div>
  );
};
