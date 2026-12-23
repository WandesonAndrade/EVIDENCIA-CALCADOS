import React from "react";
import { Product } from "../../../types";
import { useApp } from "../../../context/AppContext";
import { resolveEffectiveProductPrices } from "../../../utils/productPricing";
import { Sparkles, Layers, Tag } from "lucide-react";

export interface ProductBadgesProps {
  product: Product;
  position?: "corner" | "inline";
  showErpInfo?: boolean;
}

export const ProductBadges: React.FC<ProductBadgesProps> = ({
  product,
  position = "corner",
  showErpInfo = false,
}) => {
  const { saldaoConfig, promotions = [], storeThemeTokens, pricingConfig } = useApp();
  const cardTokens = storeThemeTokens.cards;
  const effective = resolveEffectiveProductPrices(product, {
    pricingConfig,
    saldaoConfig,
    promotions,
  });
  const saldaoCalc = effective.saldaoCalc;
  const isSaldaoActive = effective.isSaldao;
  const applicablePromo = effective.applicablePromo;

  const discountPercent = effective.isPromotion || effective.isSaldao
    ? effective.discountPercentVista
    : effective.originalPrice && effective.originalPrice > effective.cartao
      ? Math.round(((effective.originalPrice - effective.cartao) / effective.originalPrice) * 100)
      : 0;

  const saldaoLabel = (
    saldaoConfig?.tagLabel?.trim() || "SALDÃO"
  ).toUpperCase();
  const saldaoBadgeText = `${saldaoLabel} -${saldaoCalc.discountPercentVista}%`;

  const saldaoCustomStyle: React.CSSProperties | undefined =
    saldaoConfig?.tagColor
      ? {
          background: `linear-gradient(135deg, ${saldaoConfig.tagColor}, ${saldaoConfig.tagColorEnd || saldaoConfig.tagColor})`,
          color: saldaoConfig.tagTextColor || "#FFFFFF",
        }
      : undefined;

  const promoCustomStyle: React.CSSProperties | undefined =
    applicablePromo?.tagColor
      ? {
          background: `linear-gradient(135deg, ${applicablePromo.tagColor}, ${applicablePromo.tagColorEnd || applicablePromo.tagColor})`,
          color: applicablePromo.tagTextColor || "#FFFFFF",
        }
      : undefined;

  const promoLabelText = applicablePromo
    ? `${(applicablePromo.tagLabel || "OFERTA").toUpperCase()} ${applicablePromo.discountLabelVista || applicablePromo.discountLabel}`
    : "";

  if (position === "corner") {
    return (
      <div className="absolute top-2 min-[390px]:top-2.5 left-2 min-[390px]:left-2.5 flex flex-col gap-1 z-10">
        {product.isKit ? (
          <span className="px-2 min-[390px]:px-2.5 py-0.5 min-[390px]:py-1 text-[9px] min-[390px]:text-[10px] font-black bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-full shadow-md uppercase tracking-wider flex items-center gap-1">
            <Layers className="w-3 h-3 stroke-[2.5]" />
            KIT ESPECIAL
          </span>
        ) : applicablePromo ? (
          <span
            style={promoCustomStyle}
            className={`px-2 min-[390px]:px-2.5 py-0.5 min-[390px]:py-1 text-[9px] min-[390px]:text-[10px] font-black ${
              !applicablePromo.tagColor
                ? cardTokens.cornerBadgePromo
                : "shadow-md shadow-black/20"
            } rounded-full uppercase tracking-wider animate-bounce flex items-center gap-1`}
          >
            {promoLabelText}
          </span>
        ) : isSaldaoActive ? (
          <span
            style={saldaoCustomStyle}
            className={`px-2 min-[390px]:px-2.5 py-0.5 min-[390px]:py-1 text-[9px] min-[390px]:text-[10px] font-black ${
              !saldaoConfig?.tagColor
                ? cardTokens.cornerBadgeSaldao
                : "shadow-md shadow-black/20"
            } rounded-full uppercase tracking-wider animate-pulse flex items-center gap-1`}
          >
            {saldaoBadgeText}
          </span>
        ) : discountPercent > 0 ? (
          <span
            className={`px-2 min-[390px]:px-2.5 py-0.5 text-[9px] min-[390px]:text-[10px] font-bold ${cardTokens.cornerBadgeDiscount} rounded-full shadow-xs uppercase tracking-wider`}
          >
            {cardTokens.cornerBadgeLabel(false, discountPercent)}
          </span>
        ) : (
          <span
            className={`px-2 min-[390px]:px-2.5 py-0.5 text-[9px] min-[390px]:text-[10px] font-bold ${cardTokens.cornerBadgeNew} rounded-full shadow-xs uppercase tracking-wider`}
          >
            {cardTokens.cornerBadgeLabel(false, 0)}
          </span>
        )}
      </div>
    );
  }

  // Inline mode (usado em listas ou cards detalhados)
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {product.isKit && (
        <span className="px-2 py-0.5 text-[9px] font-black bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-md uppercase inline-flex items-center gap-1">
          <Layers className="h-2.5 w-2.5" />
          Kit Especial
        </span>
      )}
      {applicablePromo && (
        <span
          style={promoCustomStyle}
          className={`px-2 py-0.5 text-[9px] font-black ${
            !applicablePromo.tagColor
              ? cardTokens.cornerBadgePromo
              : "shadow-xs"
          } rounded-md uppercase`}
        >
          {promoLabelText}
        </span>
      )}
      {isSaldaoActive && !applicablePromo && (
        <span
          style={saldaoCustomStyle}
          className={`px-2 py-0.5 text-[9px] font-black ${
            !saldaoConfig?.tagColor ? cardTokens.cornerBadgeSaldao : "shadow-xs"
          } rounded-md uppercase`}
        >
          {saldaoBadgeText}
        </span>
      )}
      {discountPercent > 0 && !isSaldaoActive && !applicablePromo && (
        <span
          className={`px-2 py-0.5 text-[9px] font-bold ${cardTokens.cornerBadgeDiscount} rounded-md uppercase`}
        >
          {cardTokens.cornerBadgeLabel(false, discountPercent)}
        </span>
      )}
      {Boolean(product.newArrival) && (
        <span className="px-2 py-0.5 text-[9px] font-extrabold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950/60 rounded-md border border-purple-300/40 inline-flex items-center gap-1">
          <Sparkles className="h-2.5 w-2.5" />
          Lançamento
        </span>
      )}
      {showErpInfo && product.classificacao && (
        <span className="px-1.5 py-0.5 text-[8.5px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1">
          <Layers className="h-2.5 w-2.5" />
          {product.classificacao}
        </span>
      )}
      {showErpInfo && ((product as any).marca || (product as any).brand) && (
        <span className="px-1.5 py-0.5 text-[8.5px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1">
          <Tag className="h-2.5 w-2.5" />
          {(product as any).marca || (product as any).brand}
        </span>
      )}
    </div>
  );
};
