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
        className={`relative -skew-x-6 rounded-[20px] border-2 px-5 sm:px-6 lg:px-7 py-1.5 sm:py-2 bg-[#080808]/92 backdrop-blur-sm ${
          isOutubroRosa
            ? 'border-pink-400/90 shadow-[0_0_28px_rgba(236,72,153,0.45)]'
            : 'border-[#FFC247]/95 shadow-[0_0_28px_rgba(255,153,0,0.42)]'
        }`}
      >
        <span
          className="block text-5xl sm:text-6xl lg:text-[72px] xl:text-[82px] font-black leading-[0.92] tracking-tighter text-white"
          style={{
            textShadow: isOutubroRosa
              ? '0 4px 0 #9D174D, 0 8px 16px rgba(0,0,0,0.75)'
              : '0 4px 0 #9A4200, 0 8px 16px rgba(0,0,0,0.75)',
          }}
        >
          -{discountPercent}%
        </span>
      </div>

      {/* Faixa inferior laranja/dourada com texto OFF em preto */}
      <div
        className={`-mt-3 -skew-x-6 rounded-xl px-7 sm:px-9 py-1 shadow-xl ${
          isOutubroRosa
            ? 'bg-gradient-to-r from-[#EC4899] via-[#F472B6] to-[#EC4899] text-white'
            : 'bg-gradient-to-r from-[#FF9900] via-[#FFC247] to-[#FF9900] text-[#080808]'
        }`}
      >
        <span className="block text-xl sm:text-2xl lg:text-[30px] font-black leading-none tracking-wider">
          OFF
        </span>
      </div>
    </div>
  );
};
