import { PricingConfig } from '../types';
import { db } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  vistaDiscountPercent: 10,
  cartaoDiscountPercent: 0,
  maxInstallments: 10,
  updatedAt: new Date().toISOString(),
};

const LOCAL_STORAGE_KEY = 'evidencia_pricing_config';
const FIRESTORE_DOC_PATH = ['settings', 'pricing'] as const;

export function sanitizePricingConfig(raw?: Partial<PricingConfig> | null): PricingConfig {
  const vista = Number(raw?.vistaDiscountPercent);
  const cartao = Number(raw?.cartaoDiscountPercent);
  const maxInst = Number(raw?.maxInstallments);

  return {
    vistaDiscountPercent:
      !isNaN(vista) && raw?.vistaDiscountPercent !== undefined
        ? Math.max(0, Math.min(95, vista))
        : DEFAULT_PRICING_CONFIG.vistaDiscountPercent,
    cartaoDiscountPercent:
      !isNaN(cartao) && raw?.cartaoDiscountPercent !== undefined
        ? Math.max(0, Math.min(95, cartao))
        : DEFAULT_PRICING_CONFIG.cartaoDiscountPercent,
    maxInstallments:
      !isNaN(maxInst) && maxInst >= 1 && maxInst <= 12
        ? Math.round(maxInst)
        : DEFAULT_PRICING_CONFIG.maxInstallments,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

/**
 * Carrega a configuração global de preços (À Vista e Cartão) do localStorage/Firestore.
 */
export async function loadPricingConfig(): Promise<PricingConfig> {
  let config: PricingConfig = { ...DEFAULT_PRICING_CONFIG };

  if (typeof window !== 'undefined') {
    const localSaved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (localSaved) {
      try {
        config = sanitizePricingConfig(JSON.parse(localSaved));
      } catch (e) {
        console.warn('[PricingConfigService] Erro ao ler config local:', e);
      }
    }
  }

  try {
    const docRef = doc(db, FIRESTORE_DOC_PATH[0], FIRESTORE_DOC_PATH[1]);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      config = sanitizePricingConfig(snap.data() as Partial<PricingConfig>);
      if (typeof window !== 'undefined') {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
      }
    }
  } catch (err) {
    console.warn('[PricingConfigService] Erro ao carregar config no Firestore:', err);
  }

  return config;
}

/**
 * Salva a configuração global de preços no localStorage e Firestore (`settings/pricing`).
 */
export async function savePricingConfig(newConfig: Partial<PricingConfig>): Promise<PricingConfig> {
  const updated: PricingConfig = sanitizePricingConfig({
    ...newConfig,
    updatedAt: new Date().toISOString(),
  });

  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
  }

  const docRef = doc(db, FIRESTORE_DOC_PATH[0], FIRESTORE_DOC_PATH[1]);
  await setDoc(docRef, updated, { merge: true });

  return updated;
}
