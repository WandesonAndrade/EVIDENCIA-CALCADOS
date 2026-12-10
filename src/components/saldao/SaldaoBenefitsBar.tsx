import React from 'react';
import { ShieldCheck, CreditCard, Truck } from 'lucide-react';

interface SaldaoBenefitsBarProps {
  isOutubroRosa?: boolean;
}

const BENEFITS = [
  { icon: ShieldCheck, label: 'Compre com segurança' },
  { icon: CreditCard, label: 'Diversas formas de pagamento' },
  { icon: Truck, label: 'Entrega para todo o Brasil' },
] as const;

export const SaldaoBenefitsBar: React.FC<SaldaoBenefitsBarProps> = ({
  isOutubroRosa = false,
}) => {
  return (
    <div
      className={`w-full rounded-xl sm:rounded-full bg-[#080808]/90 backdrop-blur-sm border px-3 sm:px-5 py-2 grid grid-cols-3 divide-x divide-white/15 ${
        isOutubroRosa ? 'border-pink-400/50' : 'border-[#FFC247]/60'
      }`}
    >
      {BENEFITS.map(({ icon: Icon, label }) => (
        <div
          key={label}
          className="flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 text-center sm:text-left"
        >
          <Icon
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 stroke-[2.2] ${
              isOutubroRosa ? 'text-pink-400' : 'text-[#FF9900]'
            }`}
          />
          <span className="text-[9.5px] sm:text-[11px] xl:text-xs font-semibold text-white leading-tight xl:whitespace-nowrap">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
};
