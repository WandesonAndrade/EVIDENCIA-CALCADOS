import { PricingConfig, Product } from '../types';
import { DEFAULT_PRICING_CONFIG } from '../services/pricingConfigService';

export interface ResolvedProductPrices {
  tabela: number;
  vista: number;
  cartao: number;
  vistaRegra: number;
  cartaoRegra: number;
  origemVista: 'manual' | 'regra';
  origemCartao: 'manual' | 'regra';
  vistaDiscountPercent: number;
  cartaoDiscountPercent: number;
  maxInstallments: number;
}

export function roundCents(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 100) / 100;
}

function clampDiscount(val: number | undefined, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || val === undefined) return fallback;
  return Math.max(0, Math.min(95, num));
}

/**
 * Fonte única de cálculo de preços da loja:
 * - Tabela (prazo/carnê): sempre vem do MobLink ERP (`product.price` / `preco_venda`).
 * - À Vista (Pix) e Cartão: controlados pela regra global do e-commerce (`settings/pricing`),
 *   com suporte opcional a override manual por produto (`priceManualOverride`).
 * - Arredondamento: mantém centavos exatos (`roundCents`).
 */
export function getProductPrices(
  product?: Partial<Product> | any,
  pricingConfig?: PricingConfig | null
): ResolvedProductPrices {
  const rawTabela = Number(product?.price ?? product?.preco_venda ?? 0);
  const tabela = Number.isFinite(rawTabela) && rawTabela > 0 ? roundCents(rawTabela) : 0;

  const vistaDiscountPercent = clampDiscount(
    pricingConfig?.vistaDiscountPercent,
    DEFAULT_PRICING_CONFIG.vistaDiscountPercent
  );
  const cartaoDiscountPercent = clampDiscount(
    pricingConfig?.cartaoDiscountPercent,
    DEFAULT_PRICING_CONFIG.cartaoDiscountPercent
  );
  const maxInstallments =
    pricingConfig?.maxInstallments && pricingConfig.maxInstallments >= 1
      ? Math.round(pricingConfig.maxInstallments)
      : (DEFAULT_PRICING_CONFIG.maxInstallments ?? 10);

  const vistaRegra = tabela > 0 ? roundCents(tabela * (1 - vistaDiscountPercent / 100)) : 0;
  const cartaoRegra = tabela > 0 ? roundCents(tabela * (1 - cartaoDiscountPercent / 100)) : 0;

  const manualVistaVal = Number(product?.precoVista ?? product?.preco_vista ?? 0);
  const hasManualVista = Boolean(product?.priceManualOverride?.vista) && manualVistaVal > 0;

  const manualCartaoVal = Number(product?.precoCartao ?? product?.preco_cartao ?? 0);
  const hasManualCartao = Boolean(product?.priceManualOverride?.cartao) && manualCartaoVal > 0;

  return {
    tabela,
    vista: hasManualVista ? roundCents(manualVistaVal) : vistaRegra,
    cartao: hasManualCartao ? roundCents(manualCartaoVal) : cartaoRegra,
    vistaRegra,
    cartaoRegra,
    origemVista: hasManualVista ? 'manual' : 'regra',
    origemCartao: hasManualCartao ? 'manual' : 'regra',
    vistaDiscountPercent,
    cartaoDiscountPercent,
    maxInstallments,
  };
}
