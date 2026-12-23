import { PricingConfig, Product, PromoCampaign, SaldaoConfig } from '../types';
import { DEFAULT_PRICING_CONFIG } from '../services/pricingConfigService';
import { getSaldaoProductPrice } from '../services/saldaoService';
import { ApplicablePromotionResult, getApplicablePromotion } from '../services/promotionsService';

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

export type EffectivePriceSource = 'promotion' | 'saldao' | 'regular';

export interface EffectiveProductPriceContext {
  pricingConfig?: PricingConfig | null;
  saldaoConfig?: SaldaoConfig | null;
  promotions?: PromoCampaign[];
}

export interface EffectiveProductPrices {
  tabela: number;
  vista: number;
  cartao: number;
  crediario: number;
  originalPrice: number | null;
  discountPercentVista: number;
  discountPercentPrazo: number;
  maxInstallments: number;
  vistaDiscountPercent: number;
  cartaoDiscountPercent: number;
  source: EffectivePriceSource;
  isPromotion: boolean;
  isSaldao: boolean;
  saldaoCalc: ReturnType<typeof getSaldaoProductPrice>;
  applicablePromo: ApplicablePromotionResult | null;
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

function isProductKit(product?: Partial<Product> | any): boolean {
  if (!product) return false;
  return Boolean(
    product.isKit ||
    product.kitId ||
    String(product.id || '').toUpperCase().startsWith('KIT-') ||
    (Array.isArray(product.kitItems) && product.kitItems.length > 0)
  );
}

/**
 * Fonte única de cálculo de preços da loja (regra base):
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

/**
 * Resolve o produto atualizado do catálogo quando disponível (evita preço congelado no localStorage do carrinho).
 */
export function resolveLiveProduct(
  cartProduct: Product,
  catalogProducts?: Product[]
): Product {
  if (!cartProduct) return cartProduct;
  if (Array.isArray(catalogProducts) && catalogProducts.length > 0) {
    const found = catalogProducts.find(
      (p) => String(p.id) === String(cartProduct.id)
    );
    if (found) return found;
  }
  return cartProduct;
}

/**
 * Fonte única de cálculo de preço efetivo para Vitrine, PDP, Badges, Carrinho, Checkout e Pedido:
 * Hierarquia de prioridade:
 *   1º Campanha Promocional ativa (`promotions`)
 *   2º Saldão de Calçados ativo (`saldaoConfig`)
 *   3º Regra Global da Loja (`pricingConfig` + override manual opcional)
 *
 * Kits não participam de Campanhas nem de Saldão (usam apenas a Regra Global).
 */
export function resolveEffectiveProductPrices(
  product?: Partial<Product> | any,
  ctx?: EffectiveProductPriceContext
): EffectiveProductPrices {
  const resolved = getProductPrices(product, ctx?.pricingConfig);
  const isKit = isProductKit(product);

  const emptySaldao = {
    isSaldao: false,
    price: resolved.cartao,
    priceVista: resolved.vista,
    pricePrazo: resolved.cartao,
    originalPrice: resolved.tabela,
    discountPercent: 0,
    discountPercentVista: 0,
    discountPercentPrazo: 0,
    savedAmount: 0,
    savedAmountVista: 0,
    savedAmountPrazo: 0,
  };

  const applicablePromo =
    !isKit && product && Array.isArray(ctx?.promotions) && ctx!.promotions!.length > 0
      ? getApplicablePromotion(product as Product, ctx!.promotions!)
      : null;

  const saldaoCalc =
    !isKit && product && ctx?.saldaoConfig
      ? getSaldaoProductPrice(product as Product, ctx.saldaoConfig)
      : emptySaldao;

  // 1º Prioridade: Campanha Promocional
  if (applicablePromo) {
    const vista = roundCents(applicablePromo.priceVista ?? applicablePromo.promoPrice ?? resolved.vista);
    const cartao = roundCents(applicablePromo.pricePrazo ?? applicablePromo.promoPrice ?? resolved.cartao);
    const orig = applicablePromo.originalPrice > 0
      ? roundCents(applicablePromo.originalPrice)
      : (resolved.tabela > 0 ? resolved.tabela : null);

    const discountPercentVista =
      applicablePromo.campaign.discountType === 'percentage'
        ? Math.max(0, Math.min(100, Number(applicablePromo.campaign.discountValueVista ?? applicablePromo.campaign.discountValue ?? 0)))
        : (orig && orig > vista ? Math.round(((orig - vista) / orig) * 100) : 0);

    const discountPercentPrazo =
      applicablePromo.campaign.discountType === 'percentage'
        ? Math.max(0, Math.min(100, Number(applicablePromo.campaign.discountValuePrazo ?? applicablePromo.campaign.discountValue ?? 0)))
        : (orig && orig > cartao ? Math.round(((orig - cartao) / orig) * 100) : 0);

    return {
      tabela: resolved.tabela,
      vista,
      cartao,
      crediario: cartao,
      originalPrice: orig,
      discountPercentVista,
      discountPercentPrazo,
      maxInstallments: resolved.maxInstallments,
      vistaDiscountPercent: resolved.vistaDiscountPercent,
      cartaoDiscountPercent: resolved.cartaoDiscountPercent,
      source: 'promotion',
      isPromotion: true,
      isSaldao: false,
      saldaoCalc,
      applicablePromo,
    };
  }

  // 2º Prioridade: Saldão de Calçados
  if (saldaoCalc.isSaldao) {
    const vista = roundCents(saldaoCalc.priceVista);
    const cartao = roundCents(saldaoCalc.pricePrazo);
    const orig = saldaoCalc.originalPrice > 0 ? roundCents(saldaoCalc.originalPrice) : null;

    return {
      tabela: resolved.tabela,
      vista,
      cartao,
      crediario: cartao,
      originalPrice: orig,
      discountPercentVista: saldaoCalc.discountPercentVista,
      discountPercentPrazo: saldaoCalc.discountPercentPrazo,
      maxInstallments: resolved.maxInstallments,
      vistaDiscountPercent: resolved.vistaDiscountPercent,
      cartaoDiscountPercent: resolved.cartaoDiscountPercent,
      source: 'saldao',
      isPromotion: false,
      isSaldao: true,
      saldaoCalc,
      applicablePromo: null,
    };
  }

  // 3º Prioridade: Regra Global da Loja
  const orig =
    product?.originalPrice && Number(product.originalPrice) > resolved.cartao
      ? roundCents(Number(product.originalPrice))
      : null;

  const discountPercentVista =
    orig && orig > resolved.vista
      ? Math.round(((orig - resolved.vista) / orig) * 100)
      : resolved.vistaDiscountPercent;

  const discountPercentPrazo =
    orig && orig > resolved.cartao
      ? Math.round(((orig - resolved.cartao) / orig) * 100)
      : resolved.cartaoDiscountPercent;

  return {
    tabela: resolved.tabela,
    vista: resolved.vista,
    cartao: resolved.cartao,
    crediario: resolved.tabela,
    originalPrice: orig,
    discountPercentVista,
    discountPercentPrazo,
    maxInstallments: resolved.maxInstallments,
    vistaDiscountPercent: resolved.vistaDiscountPercent,
    cartaoDiscountPercent: resolved.cartaoDiscountPercent,
    source: 'regular',
    isPromotion: false,
    isSaldao: false,
    saldaoCalc,
    applicablePromo: null,
  };
}

/**
 * Retorna o preço unitário efetivo conforme a forma de pagamento selecionada.
 */
export function resolvePriceForPaymentMethod(
  product: Partial<Product> | any,
  paymentMethod: string,
  ctx?: EffectiveProductPriceContext
): number {
  const effective = resolveEffectiveProductPrices(product, ctx);
  if (paymentMethod === 'Pix') {
    return effective.vista;
  }
  if (paymentMethod === 'Cartão de Crédito' || paymentMethod === 'Cartão de Débito') {
    return effective.cartao;
  }
  return effective.crediario || effective.tabela;
}
