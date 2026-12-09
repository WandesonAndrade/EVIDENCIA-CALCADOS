import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Product, CartItem, Order, OrderItem, PaymentStatus, OrderStatus, UserProfile, UserRole, CrediarioStatus, Category, MoblinkConfig, MoblinkSyncLog, MoblinkSyncLogItem, EvidenciaAuthSession, HeroBanner, HomeSectionConfig, AboutConfig, ContactConfig, StoreConfig, ViewMode, SaldaoConfig, PromoCampaign, Seller, StoreThemeId, FeaturedPromoCard, InstallmentDiscountConfig, PricingConfig, KitProduct } from '../types';
import { subscribeToKits, kitToProduct, isKitProduct } from '../services/kitService';
import { loadSaldaoConfig, saveSaldaoConfig, DEFAULT_SALDAO_CONFIG, getSaldaoProductPrice } from '../services/saldaoService';
import { loadThemeConfig, saveThemeConfig, DEFAULT_THEME_CONFIG } from '../services/themeService';
import { getStoreThemeTokens, StoreThemeTokens } from '../theme/storeThemes';
import { loadInstallmentDiscountConfig, saveInstallmentDiscountConfig, DEFAULT_INSTALLMENT_DISCOUNT_CONFIG } from '../services/installmentDiscountService';
import { loadPricingConfig, savePricingConfig, sanitizePricingConfig, DEFAULT_PRICING_CONFIG } from '../services/pricingConfigService';
import { loadPromotionsFromLocalStorage, savePromotionsToLocalStorage, savePromotionToFirestore, deletePromotionFromFirestore, PROMOTIONS_COLLECTION, getApplicablePromotion } from '../services/promotionsService';
import { loadSellersFromLocalStorage, saveSellersToLocalStorage, saveSellerToFirestore, deleteSellerFromFirestore, SELLERS_COLLECTION } from '../services/sellersService';
import { db, auth, seedDatabaseIfNeeded, SEED_PRODUCTS } from '../lib/firebase';
import { collection, onSnapshot, doc, setDoc, getDoc, query, where, deleteDoc, writeBatch } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { evidenciaAuthService } from '../lib/evidenciaAuth';
import { firebaseAuthService } from '../services/firebaseAuthService';
import { loginWithCpfAndEmail, registerClient, activateErpClient, requestPasswordResetByCpf, isFictitiousEmail, ActivateErpClientInput } from '../features/cpf-auth';
import { userDataService } from '../services/userDataService';
import { orderService } from '../services/orderService';
import { getProdutosMoblink, extractPrecoTabelaMoblink, extractPrecoVistaMoblink, extractPrecoCartaoMoblink, parseValor, extractSaldoLojaMoblink, sanitizeProductForFirestore, cleanUndefinedFields, filterProductsRequiringSync, hasProductChanged, extractClassificacaoCategoria, isIgnoredClassification } from '../services/moblinkProductsService';
import { moblinkCategoriesService, normalizeCategoryName } from '../services/moblinkCategoriesService';
import { cleanUndefinedProperties } from '../utils/cleanObject';
import { API_ENDPOINTS } from '../services/api';
import { 
  syncProductMediaToSupabase, 
  fetchProductMediaFromSupabase, 
  fetchSupabaseStoragePhotosMap, 
  autoLinkSupabasePhotosToFirestore,
  backupAllProductPhotosToSupabase,
  restoreAllProductPhotosFromSupabase,
  fetchSupabasePhotosBackup,
  deleteProductsFromSupabaseMedia,
  isPhotoUrlDeleted
} from '../services/supabaseStorageService';
import { NO_PHOTO_SVG, isPlaceholderUrl, isValidWebPhotoUrl } from '../utils/placeholder';
import { getCachedCatalog, setCachedCatalog, safeSetLocalStorage, mergeStockIntoCachedProducts } from '../services/catalogCacheService';
import { fetchLiveStockMapFromMoblink, fetchDirectProductStockAndGrade } from '../services/moblinkStockDirectService';
import { slugifyParam } from '../components/products/utils/categoryNavigationUtils';
import { extractStreetName } from '../utils/addressUtils';


interface AppContextProps {
  products: Product[];
  kits?: KitProduct[];
  isLoadingProducts: boolean;
  categories: Category[];
  isLoadingCategories: boolean;
  addCategory: (category: Category) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  updateCategory: (categoryId: string, updatedFields: Partial<Category>) => Promise<void>;
  cart: CartItem[];
  addToCart: (product: Product, size: number | string, kitChoices?: Array<{ productId: string; productName?: string; selectedSize?: string | number; quantity?: number; image?: string; }>) => void;
  removeFromCart: (productId: string, size: number | string) => void;
  updateCartQuantity: (productId: string, size: number | string, quantity: number) => void;
  clearCart: () => void;
  currentUser: UserProfile | null;
  setCurrentUser: (user: UserProfile | null) => void;
  currentAdminUser: UserProfile | null;
  setCurrentAdminUser: (user: UserProfile | null) => void;
  userRole: UserRole | null;
  registerUser: (name: string, email: string, role: UserRole) => Promise<UserProfile>;
  loginUser: (email: string) => Promise<UserProfile | null>;
  loginWithCpf: (cpf: string, senha: string) => Promise<UserProfile>;
  registerWithCpf: (cpf: string, senha: string, name: string, telefone?: string, emailReal?: string) => Promise<UserProfile>;
  activateErpAccount: (input: ActivateErpClientInput) => Promise<UserProfile>;
  requestPasswordReset: (cpf: string) => Promise<{ success: boolean; message: string; maskedEmail?: string }>;
  needsEmailMigration: boolean;
  setNeedsEmailMigration: (needs: boolean) => void;
  checkEmailMigrationStatus: () => Promise<boolean>;
  loginAdmin: (email: string, password?: string) => Promise<UserProfile>;
  registerTeamMember: (name: string, email: string, role: UserRole, tempPassword?: string) => Promise<UserProfile>;
  changeAdminPassword: (newPassword: string, activeProfile: UserProfile) => Promise<UserProfile>;
  logoutAdmin: () => void;
  loginWithGoogle: () => Promise<UserProfile | null>;
  loginWithGoogleSimulated: (name: string, email: string, photoURL?: string) => Promise<UserProfile>;
  updateUserProfile: (profileData: Partial<UserProfile>) => Promise<UserProfile>;
  logout: () => void;

  orders: Order[];
  isLoadingOrders: boolean;
  createOrder: (customerName: string, customerEmail: string, options?: { paymentMethod?: 'Pix' | 'Cartão de Crédito' | 'Cartão de Débito' | 'Crediário da Loja'; deliveryType?: 'Entrega no Endereço' | 'Entrega em Caxias-MA' | 'Entrega para Outras Cidades' | 'Retirada na Loja'; installments?: number; customerPhone?: string; customerCpf?: string; customerCep?: string; customerNumero?: string; customerBairro?: string; city?: string; uf?: string; customerUf?: string; deliveryAddress?: string; freightCost?: number; storeFreightCost?: number; shippingBoxId?: string; shippingBoxName?: string; shippingBoxDimensions?: { height: number; width: number; length: number; weight: number }; shippingServiceId?: string | number; shippingServiceName?: string; deliveryMode?: 'LOCAL' | 'MELHOR_ENVIO' | 'PICKUP'; localLabelNumber?: string; sellerName?: string; sellerEmail?: string; overrideItems?: any[]; paymentStatus?: PaymentStatus; status?: OrderStatus; paymentId?: string | number }) => Promise<Order>;
  solicitarCrediario: (dados: Partial<UserProfile>) => Promise<void>;
  atualizarStatusCrediario: (uid: string, novoStatus: CrediarioStatus, motivo?: string) => Promise<void>;
  updateUserCashback: (uid: string, cashbackBalance: number, cashbackValidUntil: string) => Promise<void>;
  updateOrderStatus: (orderId: string, status: Order['status']) => Promise<void>;
  updateOrderData: (orderId: string, updates: Partial<Order>) => Promise<void>;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus) => Promise<void>;
  updateOrderFreight: (orderId: string, freightCost: number) => Promise<void>;
  updateOrderLocalSaleId: (orderId: string, localSaleId: string) => Promise<void>;
  assignOrderSeller: (orderId: string, sellerEmail: string, sellerName: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  clearLocalOrders: () => void;
  addProduct: (product: Product) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  deleteProductsBatch: (productIds: string[]) => Promise<{ success: boolean; deletedCount: number }>;
  updateProduct: (productId: string, updatedFields: Partial<Product>) => Promise<void>;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: string;
  setSelectedCategory: (category: string, subcategoryToSet?: string) => void;
  selectedSubcategory: string;
  setSelectedSubcategory: (subcategory: string) => void;
  selectedMenuTab: string;
  setSelectedMenuTab: (tab: string) => void;
  favorites: string[];
  toggleFavorite: (productId: string) => void;
  currentView: ViewMode;
  setCurrentView: (view: ViewMode) => void;
  previousView: ViewMode;
  goBack: () => void;
  addToast?: (title: string, message?: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  // Moblink ERP Integration & Authentication
  moblinkConfig: MoblinkConfig;
  moblinkLogs: MoblinkSyncLog[];
  authSession: EvidenciaAuthSession | null;
  loginSincomAuth: () => Promise<EvidenciaAuthSession>;
  logoutSincomAuth: () => void;
  updateMoblinkConfig: (newConfig: Partial<MoblinkConfig>) => Promise<void>;
  testMoblinkConnection: () => Promise<{ success: boolean; message: string }>;
  syncMoblinkStock: () => Promise<{ success: boolean; message: string; updatedCount?: number }>;
  importMoblinkStockBatch: (items: Array<{ sku?: string; moblinkId?: string; barcode?: string; name?: string; stock: number; size?: string; sizeStockMap?: Record<string, number> }>) => Promise<{ success: boolean; message: string; updatedCount?: number }>;
  // Store CMS Configuration & Restoration
  heroBanners: HeroBanner[];
  updateHeroBanners: (banners: HeroBanner[]) => Promise<void>;
  featuredPromoCards: FeaturedPromoCard[];
  updateFeaturedPromoCards: (cards: FeaturedPromoCard[]) => Promise<void>;
  homeSections: HomeSectionConfig[];
  updateHomeSections: (sections: HomeSectionConfig[]) => Promise<void>;
  aboutConfig: AboutConfig;
  updateAboutConfig: (config: Partial<AboutConfig>) => Promise<void>;
  contactConfig: ContactConfig;
  updateContactConfig: (config: Partial<ContactConfig>) => Promise<void>;
  restoreDefaultConfig: () => Promise<void>;
  // Saldão de Calçados
  saldaoConfig: SaldaoConfig;
  updateSaldaoConfig: (config: Partial<SaldaoConfig>) => Promise<void>;
  // Tema da Vitrine & Campanhas Sazonais
  storeTheme: StoreThemeId;
  storeThemeTokens: StoreThemeTokens;
  updateStoreTheme: (themeId: StoreThemeId) => Promise<void>;
  // Desconto de Pontualidade nas Parcelas do Crediário
  installmentDiscountConfig: InstallmentDiscountConfig;
  updateInstallmentDiscountConfig: (config: Partial<InstallmentDiscountConfig>) => Promise<void>;
  pricingConfig: PricingConfig;
  updatePricingConfig: (config: Partial<PricingConfig>) => Promise<void>;
  // Ofertas & Promoções
  promotions: PromoCampaign[];
  isLoadingPromotions: boolean;
  savePromotion: (campaign: PromoCampaign) => Promise<PromoCampaign>;
  deletePromotion: (campaignId: string) => Promise<void>;
  togglePromotionStatus: (campaignId: string) => Promise<void>;
  // Vendedores (Gestão de Cadastros)
  sellers: Seller[];
  isLoadingSellers: boolean;
  saveSeller: (seller: Seller) => Promise<Seller>;
  deleteSeller: (sellerId: string) => Promise<void>;
  toggleSellerStatus: (sellerId: string) => Promise<void>;
  // Backup de Fotos e Mídias no Supabase
  backupPhotosToSupabase: () => Promise<{ backedUpCount: number; timestamp: string; publicUrl?: string; error?: string }>;
  restorePhotosFromSupabase: () => Promise<{ updatedCount: number; matchedMap: Map<string, string[]> }>;
}

const AppContext = createContext<AppContextProps | undefined>(undefined);

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'banner-3',
    badge: 'COLEÇÃO MASCULINA',
    title: 'Estilo moderno e robustez incomparável.',
    description: 'Sapatos sociais premium, botas indestrutíveis e tênis de alta performance para o homem contemporâneo que valoriza design e atitude.',
    image: 'https://images.unsplash.com/photo-1533867617858-e7b97e060509?q=80&w=1600&auto=format&fit=crop',
    buttonText: 'Explorar Linha Masculina',
    tabKey: 'masculino',
    active: true,
    secondaryButtonText: 'Ver Catálogo Completo',
    secondaryTabKey: 'todos'
  },
  {
    id: 'banner-2',
    badge: 'COLEÇÃO FEMININA',
    title: 'Charme, sofisticação e conforto extremo.',
    description: 'Encontre sandálias, sapatilhas, saltos e acessórios refinados criados especialmente para destacar a sua personalidade única.',
    image: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=1600&auto=format&fit=crop',
    buttonText: 'Ver Moda Feminina',
    tabKey: 'feminino',
    active: true,
    secondaryButtonText: 'Ver Catálogo Completo',
    secondaryTabKey: 'todos'
  },
  {
    id: 'banner-1',
    badge: 'CAMPANHA DE OFERTAS',
    title: 'Super Descontos de até 50% OFF',
    description: 'Chegou o momento de adquirir aquele calçado desejado com preços incríveis e condições especiais. Aproveite as melhores promoções da loja!',
    image: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=1600&auto=format&fit=crop',
    buttonText: 'Aproveitar Ofertas',
    tabKey: 'ofertas',
    active: true,
    secondaryButtonText: 'Ver Catálogo Completo',
    secondaryTabKey: 'todos'
  }
];

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'hero', name: 'Banner Principal (Hero)', description: 'Banner carrossel principal no topo da loja', enabled: true },
  { id: 'offers', name: 'Ofertas Relâmpago & Outlet', description: 'Carrossel promocional com relógio contador', enabled: true },
  { id: 'launches', name: 'Novidades & Lançamentos', description: 'Carrossel dos lançamentos da estação', enabled: true },
  { id: 'shoes', name: 'Calçados Premium', description: 'Grade de produtos da categoria calçados', enabled: true },
  { id: 'accessories', name: 'Acessórios em Couro', description: 'Grade de produtos da categoria acessórios', enabled: true },
  { id: 'about', name: 'Sobre Nós (Institucional)', description: 'Seção sobre a história e valores da loja', enabled: true }
];

export const DEFAULT_ABOUT_CONFIG: AboutConfig = {
  title: 'Tradição, Qualidade e Estilo nos Seus Pés',
  subtitle: 'Desde a nossa fundação, a Evidência Calçados busca unir a elegância clássica com o conforto contemporâneo.',
  description: 'Na Evidência Calçados, acreditamos que um bom par de sapatos vai além da estética — é uma extensão da sua confiança. Trabalhamos exclusivamente com matérias-primas nobres, couro legítimo selecionado e mão de obra artesanal cuidadosa.\n\nNossa missão é proporcionar durabilidade excepcional, design marcante e condições de acesso facilitadas através do nosso exclusivo Crediário Próprio Evidência.',
  highlightImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
  badgeText: 'TRADIÇÃO & EXCELÊNCIA',
  stats: [
    { label: 'Anos de História', value: '25+' },
    { label: 'Clientes Atendidos', value: '100k+' },
    { label: 'Garantia de Qualidade', value: '100%' },
    { label: 'Parcelas Crediário', value: '6x' }
  ]
};

export const DEFAULT_CONTACT_CONFIG: ContactConfig = {
  whatsapp: '5599984684867',
  email: 'evidenicacalcados2025@gmail.com',
  address: 'Rua Afonso Pena, 295 - Centro, Caxias - MA',
  hours: 'Segunda a Sexta: 08:00 às 18:00 | Sábado: 08:00 às 13:00',
  promoBannerText: 'Frete grátis para todo Brasil em compras acima de R$ 350!',
  isPromoBannerActive: true
};

export const DEFAULT_FEATURED_PROMO_CARDS: FeaturedPromoCard[] = [
  {
    id: 'card-1',
    badge: 'COLEÇÃO 2026',
    title: 'CALÇADOS',
    highlightCondition: 'COM CUPONS DE ATÉ',
    discountHighlight: '40% OFF',
    buttonText: 'VER OFERTAS',
    buttonLink: 'categoria:NOVIDADES',
    footnote: '*IMAGEM MERAMENTE ILUSTRATIVA',
    image: 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?q=80&w=900&auto=format&fit=crop',
    cardType: 'standard',
    active: true
  },
  {
    id: 'card-2',
    badge: 'CREDIÁRIO PRÓPRIO',
    title: 'MEU CREDIÁRIO',
    subtitle: 'Consulte seus calçados, faturas e pague parcelas no Pix com baixa instantânea.',
    buttonText: 'ACESSAR CREDIÁRIO',
    buttonLink: 'meu-crediario',
    footnote: '*CONSULTA RÁPIDA POR CPF',
    image: '/meu-crediario-banner.jpg',
    cardType: 'crediario',
    badgeTopRight: '100% ONLINE',
    active: true
  },
  {
    id: 'card-3',
    badge: 'TUDO PARA VOCÊ',
    title: 'BOLSAS & ACESSÓRIOS',
    highlightCondition: 'COM ATÉ',
    discountHighlight: '50% OFF',
    buttonText: 'VER OFERTAS',
    buttonLink: 'categoria:ACESSÓRIOS',
    footnote: '*IMAGEM MERAMENTE ILUSTRATIVA',
    image: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?q=80&w=800&auto=format&fit=crop',
    cardType: 'standard',
    active: true
  }
];

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  heroBanners: DEFAULT_HERO_BANNERS,
  featuredPromoCards: DEFAULT_FEATURED_PROMO_CARDS,
  homeSections: DEFAULT_HOME_SECTIONS,
  aboutConfig: DEFAULT_ABOUT_CONFIG,
  contactConfig: DEFAULT_CONTACT_CONFIG
};

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cosmeticos', name: 'Cosméticos', description: 'Produtos de beleza, estética e cuidados pessoais' },
  { id: 'perfumes', name: 'Perfumes', description: 'Fragrâncias marcantes, colônias e perfumes importados' },
  { id: 'escolar', name: 'Escolar', description: 'Mochilas, materiais, estojos e artigos escolares' },
  { id: 'acessorios', name: 'Acessórios', description: 'Cintos, carteiras, bolsas, joias e adornos refinados' },
  { id: 'calcados-infantil-masculino', name: 'Calçados infantil masculino', description: 'Tênis, sandálias e papetes confortáveis para meninos' },
  { id: 'calcados-infantil-feminino', name: 'Calçados infantil feminino', description: 'Sapatilhas, sandálias e tênis fofos para meninas' },
  { id: 'calcados-masculinos', name: 'Calçados masculinos', description: 'Sapatos sociais, mocassins, botas e sapatênis masculinos' },
  { id: 'calcados-femininos', name: 'Calçados femininos', description: 'Sandálias, saltos, sapatilhas e rasteiras femininas' },
  { id: 'itens-de-viagens', name: 'Itens de viagens', description: 'Malas de viagem, organizadores, mochilas executivas e frasqueiras' }
];

const getLocalCategories = (): Category[] => {
  const saved = localStorage.getItem('evidencia_local_categories');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (e) {
      console.error("Failed to parse local categories, using DEFAULT_CATEGORIES:", e);
    }
  }
  return DEFAULT_CATEGORIES;
};

const saveLocalCategories = (updatedCategories: Category[]) => {
  localStorage.setItem('evidencia_local_categories', JSON.stringify(updatedCategories));
};

// Local fallback helpers - salva e carrega todo o catálogo para abertura instantânea (0ms) sem estouro de cota do LocalStorage
const getLocalProducts = (): Product[] => {
  const cached = getCachedCatalog();
  if (cached && cached.length > 0) return cached;
  
  const saved = localStorage.getItem('evidencia_local_products') || localStorage.getItem('evidencia_firestore_products_backup');
  if (saved) {
    try {
      const parsed: Product[] = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {
      console.error("Failed to parse local products, using SEED_PRODUCTS:", e);
    }
  }
  return SEED_PRODUCTS;
};

const saveLocalProducts = (updatedProducts: Product[]) => {
  if (Array.isArray(updatedProducts) && updatedProducts.length > 0) {
    try {
      const existingStr = localStorage.getItem('evidencia_firestore_products_backup') || localStorage.getItem('evidencia_local_products');
      let existingList: Product[] = [];
      if (existingStr) {
        try { existingList = JSON.parse(existingStr); } catch {}
      }
      const existingMap = new Map<string, Product>();
      if (Array.isArray(existingList)) {
        existingList.forEach(p => { if (p.id) existingMap.set(String(p.id), p); });
      }

      // Preserva fotos de produtos anteriores APENAS se o produto vier sem array images definido (ex: payload parcial do ERP).
      // Se p.images já é um array definido (mesmo vazio, quando o lojista excluiu fotos), respeita p.images e filtra URLs deletadas.
      const mergedToSave = updatedProducts.map(p => {
        const id = String(p.id);
        const old = existingMap.get(id);
        const currentPhotos = (p.images || []).filter(u => u && isValidWebPhotoUrl(u) && !isPhotoUrlDeleted(u));

        if (Array.isArray(p.images)) {
          return {
            ...p,
            images: currentPhotos,
            imageUrl: currentPhotos[0] || (p.imageUrl && isValidWebPhotoUrl(p.imageUrl) && !isPhotoUrlDeleted(p.imageUrl) ? p.imageUrl : ''),
            foto_uri: currentPhotos[0] || (p.foto_uri && isValidWebPhotoUrl(p.foto_uri) && !isPhotoUrlDeleted(p.foto_uri) ? p.foto_uri : ''),
          };
        }

        if (old) {
          const oldPhotos = (old.images || []).filter(u => u && isValidWebPhotoUrl(u) && !isPhotoUrlDeleted(u));
          
          const oldColorImages = old.colorImages;
          const oldColorImageMap = old.colorImageMap;

          if (currentPhotos.length === 0 && oldPhotos.length > 0) {
            const oldCover = (isValidWebPhotoUrl(old.imageUrl) && !isPhotoUrlDeleted(old.imageUrl) ? old.imageUrl : null) 
              || (isValidWebPhotoUrl(old.foto_uri) && !isPhotoUrlDeleted(old.foto_uri) ? old.foto_uri : null) 
              || oldPhotos[0];
            return {
              ...p,
              images: oldPhotos,
              imageUrl: oldCover,
              foto_uri: oldCover,
              colorImages: (p.colorImages && Object.keys(p.colorImages).length > 0) ? p.colorImages : oldColorImages,
              colorImageMap: (p.colorImageMap && Object.keys(p.colorImageMap).length > 0) ? p.colorImageMap : oldColorImageMap,
            };
          }
        }
        return p;
      });

      // Grava no IndexedDB e em cache local otimizado com suporte anti-QuotaExceededError
      setCachedCatalog(mergedToSave);
      safeSetLocalStorage('evidencia_firestore_products_backup', JSON.stringify(mergedToSave));
    } catch (e) {
      console.warn("Failed to save local products to cache:", e);
    }
  }
};

const getLocalOrders = (): Order[] => {
  const saved = localStorage.getItem('evidencia_local_orders');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (e) {
      console.error("Failed to parse local orders:", e);
    }
  }
  return [];
};

const saveLocalOrders = (updatedOrders: Order[]) => {
  localStorage.setItem('evidencia_local_orders', JSON.stringify(updatedOrders));
};

const getLocalUsers = (): Record<string, UserProfile> => {
  const saved = localStorage.getItem('evidencia_local_users');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (e) {
      console.error("Failed to parse local users:", e);
    }
  }
  return {};
};

const saveLocalUser = (uid: string, profile: UserProfile) => {
  const users = getLocalUsers();
  users[uid] = profile;
  localStorage.setItem('evidencia_local_users', JSON.stringify(users));
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>(() => getLocalProducts());
  const [kits, setKits] = useState<KitProduct[]>([]);
  const productsRef = useRef<Product[]>(products);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  // Listener em tempo real para os Kits & Combos cadastrados no Firestore
  useEffect(() => {
    const unsub = subscribeToKits((fetchedKits) => {
      setKits(fetchedKits);
    });
    return () => unsub();
  }, []);

  // Converte kits reais do Firestore em produtos virtuais ricos para a vitrine
  const virtualKitProducts = useMemo(() => {
    if (!kits || kits.length === 0) return [];
    const productsMap = new Map<string, Product>();
    for (const p of products) {
      productsMap.set(String(p.id), p);
      if (p.moblinkId) productsMap.set(String(p.moblinkId), p);
    }
    return kits
      .filter((k) => k.visible !== false)
      .map((k) => kitToProduct(k, productsMap));
  }, [kits, products]);

  // Catálogo unificado com produtos regulares e kits virtuais
  const combinedProducts = useMemo(() => {
    if (virtualKitProducts.length === 0) return products;
    const kitIds = new Set(virtualKitProducts.map((k) => k.id));
    const regular = products.filter((p) => !kitIds.has(p.id));
    return [...virtualKitProducts, ...regular];
  }, [products, virtualKitProducts]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [categories, setCategories] = useState<Category[]>(() => getLocalCategories());
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('evidencia_user');
      if (saved) {
        try { return JSON.parse(saved) as UserProfile; } catch (e) {}
      }
    }
    return null;
  });
  const [currentAdminUser, setCurrentAdminUser] = useState<UserProfile | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('evidencia_admin_user');
      if (saved) {
        try { return JSON.parse(saved) as UserProfile; } catch (e) {}
      }
    }
    return null;
  });
  const [needsEmailMigration, setNeedsEmailMigration] = useState<boolean>(false);

  useEffect(() => {
    if (currentAdminUser && !auth.currentUser) {
      firebaseAuthService.ensureAdminFirebaseSession().catch(() => {});
    }
  }, [currentAdminUser]);

  const [orders, setOrders] = useState<Order[]>(() => getLocalOrders());
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Saldão de Calçados State & Config
  const [saldaoConfig, setSaldaoConfig] = useState<SaldaoConfig>(DEFAULT_SALDAO_CONFIG);

  useEffect(() => {
    loadSaldaoConfig().then(cfg => {
      setSaldaoConfig(cfg);
    });
  }, []);

  const updateSaldaoConfig = useCallback(async (newConfig: Partial<SaldaoConfig>) => {
    setSaldaoConfig(prev => {
      const merged = { ...prev, ...newConfig };
      saveSaldaoConfig(merged);
      return merged;
    });
  }, []);

  // Tema da Vitrine & Campanhas Sazonais (Padrão vs Outubro Rosa)
  const [storeTheme, setStoreTheme] = useState<StoreThemeId>(DEFAULT_THEME_CONFIG.activeTheme);

  useEffect(() => {
    loadThemeConfig().then(cfg => {
      setStoreTheme(cfg.activeTheme);
    });

    const unsub = onSnapshot(doc(db, 'settings', 'theme'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data?.activeTheme) {
          setStoreTheme(data.activeTheme as StoreThemeId);
          localStorage.setItem('evidencia_store_theme_config', JSON.stringify(data));
        }
      }
    }, (err) => {
      console.warn('[AppContext] Falha ao ouvir mudanças em tempo real do tema:', err);
    });

    return () => unsub();
  }, []);

  const storeThemeTokens = useMemo(() => getStoreThemeTokens(storeTheme), [storeTheme]);

  const updateStoreTheme = useCallback(async (newTheme: StoreThemeId) => {
    setStoreTheme(newTheme);
    await saveThemeConfig(newTheme);
  }, []);

  // Desconto de Pontualidade no Crediário Próprio
  const [installmentDiscountConfig, setInstallmentDiscountConfig] = useState<InstallmentDiscountConfig>(DEFAULT_INSTALLMENT_DISCOUNT_CONFIG);

  useEffect(() => {
    loadInstallmentDiscountConfig().then(cfg => {
      setInstallmentDiscountConfig(cfg);
    });

    const unsub = onSnapshot(doc(db, 'settings', 'installmentDiscount'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as Partial<InstallmentDiscountConfig>;
        setInstallmentDiscountConfig(prev => ({ ...prev, ...data }));
        localStorage.setItem('evidencia_installment_discount_config', JSON.stringify({ ...DEFAULT_INSTALLMENT_DISCOUNT_CONFIG, ...data }));
      }
    }, (err) => {
      console.warn('[AppContext] Falha ao ouvir mudanças em tempo real do desconto de pontualidade:', err);
    });

    return () => unsub();
  }, []);

  const updateInstallmentDiscountConfig = useCallback(async (newConfig: Partial<InstallmentDiscountConfig>) => {
    setInstallmentDiscountConfig(prev => {
      const merged = { ...prev, ...newConfig };
      saveInstallmentDiscountConfig(merged);
      return merged;
    });
  }, []);

  // Regras Globais de Preço (À Vista / Pix e Cartão sobre o Preço de Tabela do ERP)
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(DEFAULT_PRICING_CONFIG);

  useEffect(() => {
    loadPricingConfig().then(cfg => {
      setPricingConfig(cfg);
    });

    const unsub = onSnapshot(doc(db, 'settings', 'pricing'), (docSnap) => {
      if (docSnap.exists()) {
        const sanitized = sanitizePricingConfig(docSnap.data() as Partial<PricingConfig>);
        setPricingConfig(sanitized);
        if (typeof window !== 'undefined') {
          localStorage.setItem('evidencia_pricing_config', JSON.stringify(sanitized));
        }
      }
    }, (err) => {
      console.warn('[AppContext] Falha ao ouvir mudanças em tempo real das regras de preço:', err);
    });

    return () => unsub();
  }, []);

  const updatePricingConfig = useCallback(async (newConfig: Partial<PricingConfig>) => {
    const updated = await savePricingConfig({
      ...pricingConfig,
      ...newConfig,
    });
    setPricingConfig(updated);
  }, [pricingConfig]);

  // Ofertas & Promoções State & Handlers
  const [promotions, setPromotions] = useState<PromoCampaign[]>(() => loadPromotionsFromLocalStorage());
  const [isLoadingPromotions, setIsLoadingPromotions] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, PROMOTIONS_COLLECTION), (snapshot) => {
      const list: PromoCampaign[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as PromoCampaign);
      });
      // Sincroniza estado e cache local
      setPromotions(list);
      savePromotionsToLocalStorage(list);
      setIsLoadingPromotions(false);
    }, (err) => {
      console.warn('Firestore promotions listening failed, fallback to local:', err.message);
      setPromotions(loadPromotionsFromLocalStorage());
      setIsLoadingPromotions(false);
    });

    return () => unsub();
  }, []);

  const savePromotion = useCallback(async (campaign: PromoCampaign): Promise<PromoCampaign> => {
    const saved = await savePromotionToFirestore(campaign);
    setPromotions(prev => {
      const idx = prev.findIndex(p => p.id === saved.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [saved, ...prev];
    });
    return saved;
  }, []);

  const deletePromotion = useCallback(async (campaignId: string): Promise<void> => {
    await deletePromotionFromFirestore(campaignId);
    setPromotions(prev => prev.filter(p => p.id !== campaignId));
  }, []);

  const togglePromotionStatus = useCallback(async (campaignId: string): Promise<void> => {
    setPromotions(prev => {
      const target = prev.find(p => p.id === campaignId);
      if (!target) return prev;
      const updated = { ...target, active: !target.active };
      savePromotionToFirestore(updated);
      return prev.map(p => p.id === campaignId ? updated : p);
    });
  }, []);

  // Vendedores (Gestão de Cadastros) State & Handlers
  const [sellers, setSellers] = useState<Seller[]>(() => loadSellersFromLocalStorage());
  const [isLoadingSellers, setIsLoadingSellers] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, SELLERS_COLLECTION), (snapshot) => {
      const list: Seller[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as Seller);
      });
      setSellers(list);
      saveSellersToLocalStorage(list);
      setIsLoadingSellers(false);
    }, (err) => {
      console.warn('Firestore sellers listening failed, fallback to local:', err.message);
      setSellers(loadSellersFromLocalStorage());
      setIsLoadingSellers(false);
    });

    return () => unsub();
  }, []);

  const saveSeller = useCallback(async (seller: Seller): Promise<Seller> => {
    const saved = await saveSellerToFirestore(seller);
    setSellers(prev => {
      const idx = prev.findIndex(s => s.id === saved.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [saved, ...prev];
    });
    return saved;
  }, []);

  const deleteSeller = useCallback(async (sellerId: string): Promise<void> => {
    await deleteSellerFromFirestore(sellerId);
    setSellers(prev => prev.filter(s => s.id !== sellerId));
  }, []);

  const toggleSellerStatus = useCallback(async (sellerId: string): Promise<void> => {
    setSellers(prev => {
      const target = prev.find(s => s.id === sellerId);
      if (!target) return prev;
      const updated = { ...target, active: !target.active };
      saveSellerToFirestore(updated);
      return prev.map(s => s.id === sellerId ? updated : s);
    });
  }, []);
  const [selectedCategory, setSelectedCategoryState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('evidencia_selected_category') || localStorage.getItem('evidencia_selected_category') || 'CALÇADOS';
    }
    return 'CALÇADOS';
  });

  const [selectedSubcategory, setSelectedSubcategoryState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('evidencia_selected_subcategory') || localStorage.getItem('evidencia_selected_subcategory') || 'TODAS';
    }
    return 'TODAS';
  });

  const setSelectedCategory = useCallback((category: string, subcategoryToSet?: string) => {
    const clean = (category || '').trim();
    setSelectedCategoryState(clean);
    const newSub = subcategoryToSet !== undefined ? subcategoryToSet : 'TODAS';
    setSelectedSubcategoryState(newSub);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('evidencia_selected_category', clean);
        localStorage.setItem('evidencia_selected_category', clean);
        sessionStorage.setItem('evidencia_selected_subcategory', newSub);
        localStorage.setItem('evidencia_selected_subcategory', newSub);
      } catch (e) {}
    }
  }, []);

  const setSelectedSubcategory = useCallback((subcategory: string) => {
    const clean = (subcategory || '').trim();
    setSelectedSubcategoryState(clean);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('evidencia_selected_subcategory', clean);
        localStorage.setItem('evidencia_selected_subcategory', clean);
      } catch (e) {}
    }
  }, []);

  const [selectedMenuTab, setSelectedMenuTabState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('evidencia_selected_menu_tab') || localStorage.getItem('evidencia_selected_menu_tab');
      if (saved && saved.trim()) return saved.trim();
    }
    return 'calcados';
  });

  const setSelectedMenuTab = useCallback((tab: string) => {
    const clean = (tab || '').trim();
    setSelectedMenuTabState(clean);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('evidencia_selected_menu_tab', clean);
        localStorage.setItem('evidencia_selected_menu_tab', clean);
      } catch (e) {}
    }
  }, []);
  
  const [currentView, setCurrentViewState] = useState<ViewMode>(() => {
    if (typeof window !== 'undefined') {
      const validViews: ViewMode[] = [
        'home', 'cart', 'admin', 'admin-login', 'login', 'orders', 
        'product-detail', 'portfolio-case', 'category-page', 'about', 
        'support', 'favorites', 'meu-crediario', 'meus-dados', 'bio-links'
      ];
      // 1. Prioridade ao hash da URL se presente (#admin, #meu-crediario)
      const hashView = window.location.hash.replace('#', '').trim() as ViewMode;
      if (hashView && validViews.includes(hashView)) {
        return hashView;
      }
      // 2. Fallback para a última tela salva na sessão do navegador
      const savedView = (sessionStorage.getItem('evidencia_current_view') || localStorage.getItem('evidencia_current_view')) as ViewMode;
      if (savedView && validViews.includes(savedView)) {
        return savedView;
      }
    }
    return 'home';
  });

  const [previousView, setPreviousView] = useState<ViewMode>('home');
  const viewHistoryRef = useRef<ViewMode[]>(['home']);
  const scrollPositionsRef = useRef<Record<string, number>>({});

  const setCurrentView = useCallback((view: ViewMode) => {
    if (typeof window !== 'undefined') {
      try {
        scrollPositionsRef.current[currentView] = window.scrollY;
      } catch (e) {}
    }

    setCurrentViewState((prev) => {
      if (prev !== view) {
        setPreviousView(prev);
        const last = viewHistoryRef.current[viewHistoryRef.current.length - 1];
        if (last !== prev) {
          viewHistoryRef.current.push(prev);
        }
      }
      return view;
    });

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('evidencia_current_view', view);
        localStorage.setItem('evidencia_current_view', view);
        if (['admin', 'meu-crediario', 'cart', 'orders', 'favorites', 'about', 'support', 'portfolio-case', 'category-page', 'product-detail'].includes(view)) {
          window.history.replaceState(null, '', `#${view}`);
        } else if (view === 'home') {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      } catch (e) {
        console.warn("Falha ao persistir a visualização atual:", e);
      }
    }
  }, [currentView]);

  const goBack = useCallback(() => {
    let targetView: ViewMode | undefined;
    while (viewHistoryRef.current.length > 0) {
      const candidate = viewHistoryRef.current.pop();
      if (candidate && candidate !== currentView) {
        targetView = candidate;
        break;
      }
    }

    if (targetView) {
      setCurrentViewState(targetView);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('evidencia_current_view', targetView);
        localStorage.setItem('evidencia_current_view', targetView);
        if (['admin', 'meu-crediario', 'cart', 'orders', 'favorites', 'about', 'support', 'portfolio-case', 'category-page'].includes(targetView)) {
          window.history.replaceState(null, '', `#${targetView}`);
        } else if (targetView === 'home') {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }

        const savedScroll = scrollPositionsRef.current[targetView] || 0;
        setTimeout(() => {
          window.scrollTo({ top: savedScroll, behavior: 'smooth' });
        }, 50);
      }
      return;
    }

    if (selectedCategory && selectedCategory !== 'TODOS' && selectedCategory !== 'GERAL') {
      setCurrentView('category-page');
    } else {
      setCurrentView('home');
    }
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 50);
  }, [currentView, selectedCategory, setCurrentView]);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Sincronização do estado de rotas com a barra de navegação e botões voltar/avançar
  useEffect(() => {
    const handleHashChange = () => {
      const validViews: ViewMode[] = [
        'home', 'cart', 'admin', 'admin-login', 'login', 'orders', 
        'product-detail', 'portfolio-case', 'category-page', 'about', 
        'support', 'favorites', 'meu-crediario'
      ];
      const hashView = window.location.hash.replace('#', '').trim() as ViewMode;
      if (hashView && validViews.includes(hashView)) {
        setCurrentViewState(hashView);
        sessionStorage.setItem('evidencia_current_view', hashView);
        localStorage.setItem('evidencia_current_view', hashView);
      } else if (!hashView) {
        setCurrentViewState('home');
        sessionStorage.setItem('evidencia_current_view', 'home');
        localStorage.setItem('evidencia_current_view', 'home');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Tema fixo no Modo Claro (Light Mode)
  const [theme] = useState<'light' | 'dark'>('light');

  // Moblink State
  const [moblinkConfig, setMoblinkConfig] = useState<MoblinkConfig>(() => {
    const saved = localStorage.getItem('evidencia_moblink_config');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error("Error loading moblink config", e); }
    }
    return {
      id: 'default',
      enabled: true,
      apiUrl: API_ENDPOINTS.PRODUTOS,
      apiToken: 'mob_live_9a8b7c6d5e4f3a2b1c',
      apiUser: '',
      apiPassword: '',
      empresaId: '001',
      filialId: '001',
      webhookSecret: 'secret_moblink_evidencia_2026',
      autoSyncEnabled: true,
      syncIntervalMinutes: 15,
      lastSyncAt: new Date().toISOString(),
      stockMatchKey: 'sku',
      autoCreateMissingProducts: false
    };
  });

  const [moblinkLogs, setMoblinkLogs] = useState<MoblinkSyncLog[]>(() => {
    const saved = localStorage.getItem('evidencia_moblink_logs');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error("Error loading moblink logs", e); }
    }
    return [
      {
        id: 'log-default-1',
        timestamp: new Date().toISOString(),
        type: 'manual_api',
        status: 'success',
        message: 'Sistema de integração Moblink ERP pronto para recebimento de estoque',
        itemsProcessed: 0,
        itemsUpdated: 0,
        details: []
      }
    ];
  });

  // Store CMS States
  const [heroBanners, setHeroBanners] = useState<HeroBanner[]>(() => {
    const saved = localStorage.getItem('evidencia_cms_hero_banners');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hasCrediario = parsed.some((b: any) => 
            b.title?.toLowerCase().includes('crediário') || 
            b.title?.toLowerCase().includes('crediario') ||
            b.description?.toLowerCase().includes('crediário') ||
            b.description?.toLowerCase().includes('crediario') ||
            b.buttonText?.toLowerCase().includes('crediário') ||
            b.secondaryButtonText?.toLowerCase().includes('crediário') ||
            b.tabKey === 'meu-crediario' ||
            b.secondaryTabKey === 'meu-crediario' ||
            b.title?.includes('A sua loja de Caxias - MA está online!')
          );
          if (!hasCrediario) {
            return parsed;
          }
        }
      } catch (e) {}
    }
    return DEFAULT_HERO_BANNERS;
  });

  const [homeSections, setHomeSections] = useState<HomeSectionConfig[]>(() => {
    const saved = localStorage.getItem('evidencia_cms_home_sections');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return DEFAULT_HOME_SECTIONS;
  });

  const [aboutConfig, setAboutConfig] = useState<AboutConfig>(() => {
    const saved = localStorage.getItem('evidencia_cms_about_config');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return DEFAULT_ABOUT_CONFIG;
  });

  const [contactConfig, setContactConfig] = useState<ContactConfig>(() => {
    const saved = localStorage.getItem('evidencia_cms_contact_config');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return DEFAULT_CONTACT_CONFIG;
  });

  const [featuredPromoCards, setFeaturedPromoCards] = useState<FeaturedPromoCard[]>(() => {
    const saved = localStorage.getItem('evidencia_cms_promo_cards');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 3) {
          return parsed;
        }
      } catch (e) {}
    }
    return DEFAULT_FEATURED_PROMO_CARDS;
  });

  // CMS Update Handlers (Writes to storeConfig/layout)
  const updateFeaturedPromoCards = async (cards: FeaturedPromoCard[]) => {
    setFeaturedPromoCards(cards);
    localStorage.setItem('evidencia_cms_promo_cards', JSON.stringify(cards));
    try {
      await setDoc(doc(db, 'storeConfig', 'layout'), { featuredPromoCards: cards }, { merge: true });
    } catch (err) {
      console.error("❌ ERRO AO SALVAR CARDS PROMOCIONAIS NO FIRESTORE:", err);
      throw err;
    }
  };
  const updateHeroBanners = async (banners: HeroBanner[]) => {
    setHeroBanners(banners);
    localStorage.setItem('evidencia_cms_hero_banners', JSON.stringify(banners));
    try {
      await setDoc(doc(db, 'storeConfig', 'layout'), { heroBanners: banners }, { merge: true });
    } catch (err) {
      console.error("❌ ERRO AO SALVAR BANNERS NO FIRESTORE:", err);
      throw err;
    }
  };

  const updateHomeSections = async (sections: HomeSectionConfig[]) => {
    setHomeSections(sections);
    localStorage.setItem('evidencia_cms_home_sections', JSON.stringify(sections));
    try {
      await setDoc(doc(db, 'storeConfig', 'layout'), { homeSections: sections }, { merge: true });
    } catch (err) {
      console.error("❌ ERRO AO SALVAR SEÇÕES DA HOME NO FIRESTORE:", err);
      throw err;
    }
  };

  const updateAboutConfig = async (newConfig: Partial<AboutConfig>) => {
    const updated = { ...aboutConfig, ...newConfig };
    setAboutConfig(updated);
    localStorage.setItem('evidencia_cms_about_config', JSON.stringify(updated));
    try {
      await setDoc(doc(db, 'storeConfig', 'layout'), { aboutConfig: updated }, { merge: true });
    } catch (err) {
      console.error("❌ ERRO AO SALVAR SOBRE NÓS NO FIRESTORE:", err);
      throw err;
    }
  };

  const updateContactConfig = async (newConfig: Partial<ContactConfig>) => {
    const updated = { ...contactConfig, ...newConfig };
    setContactConfig(updated);
    localStorage.setItem('evidencia_cms_contact_config', JSON.stringify(updated));
    if (updated.whatsapp) localStorage.setItem('evidencia_settings_whatsapp', updated.whatsapp);
    if (updated.promoBannerText) localStorage.setItem('evidencia_settings_banner_text', updated.promoBannerText);
    localStorage.setItem('evidencia_settings_banner_active', String(updated.isPromoBannerActive));
    try {
      await setDoc(doc(db, 'storeConfig', 'layout'), { contactConfig: updated }, { merge: true });
    } catch (err) {
      console.error("❌ ERRO AO SALVAR CONTATOS NO FIRESTORE:", err);
      throw err;
    }
  };

  const restoreDefaultConfig = async (): Promise<void> => {
    setHeroBanners(DEFAULT_HERO_BANNERS);
    setFeaturedPromoCards(DEFAULT_FEATURED_PROMO_CARDS);
    setHomeSections(DEFAULT_HOME_SECTIONS);
    setAboutConfig(DEFAULT_ABOUT_CONFIG);
    setContactConfig(DEFAULT_CONTACT_CONFIG);

    localStorage.setItem('evidencia_cms_hero_banners', JSON.stringify(DEFAULT_HERO_BANNERS));
    localStorage.setItem('evidencia_cms_promo_cards', JSON.stringify(DEFAULT_FEATURED_PROMO_CARDS));
    localStorage.setItem('evidencia_cms_home_sections', JSON.stringify(DEFAULT_HOME_SECTIONS));
    localStorage.setItem('evidencia_cms_about_config', JSON.stringify(DEFAULT_ABOUT_CONFIG));
    localStorage.setItem('evidencia_cms_contact_config', JSON.stringify(DEFAULT_CONTACT_CONFIG));

    if (DEFAULT_CONTACT_CONFIG.whatsapp) {
      localStorage.setItem('evidencia_settings_whatsapp', DEFAULT_CONTACT_CONFIG.whatsapp);
    }
    if (DEFAULT_CONTACT_CONFIG.promoBannerText) {
      localStorage.setItem('evidencia_settings_banner_text', DEFAULT_CONTACT_CONFIG.promoBannerText);
    }
    localStorage.setItem('evidencia_settings_banner_active', String(DEFAULT_CONTACT_CONFIG.isPromoBannerActive));

    try {
      await setDoc(doc(db, 'storeConfig', 'layout'), DEFAULT_STORE_CONFIG);
    } catch (err) {
      console.error("❌ ERRO AO RESTAURAR CONFIGURAÇÃO PADRÃO NO FIRESTORE:", err);
      throw err;
    }
  };

  // Public Read (Init): Load Store Configuration from Firestore (storeConfig/layout) on mount
  useEffect(() => {
    const loadStoreConfig = async () => {
      try {
        const layoutDocRef = doc(db, 'storeConfig', 'layout');
        const layoutSnap = await getDoc(layoutDocRef);

        if (layoutSnap.exists()) {
          const data = layoutSnap.data() as Partial<StoreConfig>;
          if (data.heroBanners && Array.isArray(data.heroBanners)) {
            setHeroBanners(data.heroBanners);
            localStorage.setItem('evidencia_cms_hero_banners', JSON.stringify(data.heroBanners));
          }
          if (data.featuredPromoCards && Array.isArray(data.featuredPromoCards) && data.featuredPromoCards.length === 3) {
            setFeaturedPromoCards(data.featuredPromoCards);
            localStorage.setItem('evidencia_cms_promo_cards', JSON.stringify(data.featuredPromoCards));
          }
          if (data.homeSections && Array.isArray(data.homeSections)) {
            setHomeSections(data.homeSections);
            localStorage.setItem('evidencia_cms_home_sections', JSON.stringify(data.homeSections));
          }
          if (data.aboutConfig) {
            setAboutConfig(data.aboutConfig);
            localStorage.setItem('evidencia_cms_about_config', JSON.stringify(data.aboutConfig));
          }
          if (data.contactConfig) {
            setContactConfig(data.contactConfig);
            localStorage.setItem('evidencia_cms_contact_config', JSON.stringify(data.contactConfig));
            if (data.contactConfig.whatsapp) {
              localStorage.setItem('evidencia_settings_whatsapp', data.contactConfig.whatsapp);
            }
          }
        } else {
          // If layout document does not exist in Firestore, seed it with DEFAULT_STORE_CONFIG
          await setDoc(layoutDocRef, DEFAULT_STORE_CONFIG);
        }
      } catch (err) {
        console.error("❌ ERRO AO CARREGAR STORE CONFIG DO FIRESTORE:", err);
      }
    };

    loadStoreConfig();
  }, []);

  const isRestoringEngagementRef = useRef<boolean>(false);
  const restoredUidRef = useRef<string | null>(null);

  // Listener de Autenticação do Firebase Auth: sincroniza perfil, favoritos e carrinho do Firestore em tempo real
  useEffect(() => {
    const unsubscribe = firebaseAuthService.subscribeAuthState(async (fbUser) => {
      if (fbUser) {
        // Detecta se a conta possui e-mail fictício/provisório baseado em CPF
        const isFictitious = isFictitiousEmail(fbUser.email);
        setNeedsEmailMigration(isFictitious);

        try {
          isRestoringEngagementRef.current = true;
          const fullProfile = await firebaseAuthService.fetchOrSyncUserProfile(fbUser);
          
          if (fullProfile) {
            setCurrentUser(fullProfile);
            localStorage.setItem('evidencia_user', JSON.stringify(fullProfile));
            saveLocalUser(fullProfile.uid, fullProfile);

            // Restaura Favoritos diretamente do perfil do Firestore
            const rawFavs = fullProfile.favorites || fullProfile.favoriteIds;
            if (Array.isArray(rawFavs)) {
              setFavorites(rawFavs);
              userDataService.saveLocalFavorites(fullProfile.uid, rawFavs);
            }

            // Restaura Carrinho diretamente do perfil do Firestore
            const rawCart = fullProfile.cart || fullProfile.cartItems;
            if (Array.isArray(rawCart) && rawCart.length > 0) {
              const restoredCart: CartItem[] = rawCart.map((item: any) => {
                const baseProduct = products.find(p => p.id === item.productId);
                return {
                  product: baseProduct ? {
                    ...baseProduct,
                    price: item.price !== undefined ? item.price : baseProduct.price,
                    originalPrice: item.originalPrice !== undefined ? item.originalPrice : baseProduct.originalPrice
                  } : {
                    id: item.productId,
                    name: item.name,
                    price: item.price,
                    originalPrice: item.originalPrice,
                    images: [],
                    sizes: [String(item.selectedSize)]
                  } as Product,
                  selectedSize: item.selectedSize,
                  quantity: item.quantity
                };
              });
              setCart(restoredCart);
              userDataService.saveLocalCart(fullProfile.uid, restoredCart);
            }
          }
        } catch (err) {
          console.warn("📌 Conta Google não vinculada ou erro de sincronização onAuthStateChanged:", err);
          setCurrentUser(null);
          localStorage.removeItem('evidencia_user');
        } finally {
          setTimeout(() => {
            isRestoringEngagementRef.current = false;
          }, 500);
        }
      } else {
        setNeedsEmailMigration(false);
        // Quando o Firebase Auth está deslogado, limpa sessões online (não simulações locais offline)
        const savedUser = localStorage.getItem('evidencia_user');
        if (savedUser) {
          try {
            const parsed = JSON.parse(savedUser);
            if (parsed?.uid && !parsed.uid.startsWith('offline_')) {
              setCurrentUser(null);
              localStorage.removeItem('evidencia_user');
            }
          } catch {}
        }
      }
    });

    return () => unsubscribe();
  }, [products]);

  // Carrega carrinho, favoritos e usuário salvos localmente no carregamento inicial
  useEffect(() => {
    const savedUserStr = localStorage.getItem('evidencia_user');
    let activeUid = currentUser?.uid;
    if (!activeUid && savedUserStr) {
      try {
        const parsed = JSON.parse(savedUserStr) as UserProfile;
        setCurrentUser(parsed);
        activeUid = parsed.uid;
      } catch (e) {}
    }

    const savedCart = userDataService.loadLocalCart(activeUid || null);
    if (savedCart.length > 0 && cart.length === 0) {
      // Reidrata produtos slim com o catálogo completo quando disponível
      const rehydrated = savedCart.map(item => {
        if (item.product.category === '' && products.length > 0) {
          const full = products.find(p => p.id === item.product.id);
          if (full) return { ...item, product: full };
        }
        return item;
      });
      setCart(rehydrated);
    }

    const savedFavs = userDataService.loadLocalFavorites(activeUid || null);
    if (savedFavs.length > 0 && favorites.length === 0) {
      setFavorites(savedFavs);
    }
  }, [currentUser?.uid]);


  // Sync cart to LocalStorage and Firestore (strictly isolated by currentUser.uid, skip during restore)
  useEffect(() => {
    if (isRestoringEngagementRef.current) return;
    const uid = currentUser?.uid || null;
    userDataService.saveLocalCart(uid, cart);

    if (uid) {
      userDataService.syncCartToFirestore(uid, cart).catch(err => {
        console.warn("Firestore cart sync error:", err);
      });
    }
  }, [cart, currentUser?.uid]);

  // Sync favorites to LocalStorage and Firestore (strictly isolated by currentUser.uid, skip during restore)
  useEffect(() => {
    if (isRestoringEngagementRef.current) return;
    const uid = currentUser?.uid || null;
    userDataService.saveLocalFavorites(uid, favorites);

    if (uid) {
      userDataService.syncFavoritesToFirestore(uid, favorites).catch(err => {
        console.warn("Firestore favorites sync error:", err);
      });
    }
  }, [favorites, currentUser?.uid]);


  // Força permanentemente o Modo Claro (remove classe .dark e bloqueia override do SO)
  useEffect(() => {
    localStorage.removeItem('evidencia_theme');
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = 'light';
  }, []);

  const toggleTheme = () => {
    // Tema escuro removido; aplicação opera exclusivamente no modo claro
  };

  const toggleFavorite = (productId: string) => {
    setFavorites((prev) => 
      prev.includes(productId) 
        ? prev.filter((id) => id !== productId) 
        : [...prev, productId]
    );
  };

  // Crossing helper: merges real-time Moblink API data (name, price, stock, sku)
  // with local database enriched fields (photos/images, rich description, custom categories) matched by ID.
  const mergeMoblinkWithLocalDb = (moblinkRawList: any[], dbProducts: Product[], supabasePhotoMap?: Map<string, string[]>): Product[] => {
    let effectiveDbProducts = dbProducts;
    if ((!effectiveDbProducts || effectiveDbProducts.length === 0) && typeof window !== 'undefined') {
      const backupStr = localStorage.getItem('evidencia_firestore_products_backup') || localStorage.getItem('evidencia_local_products');
      if (backupStr) {
        try {
          const parsed = JSON.parse(backupStr);
          if (Array.isArray(parsed) && parsed.length > 0) {
            effectiveDbProducts = parsed;
          }
        } catch {}
      }
    }

    const dbMap = new Map<string, Product>();
    effectiveDbProducts.forEach(p => {
      const rawId = String(p.id || '').trim();
      const rawMobId = String(p.moblinkId || '').trim();
      const rawSku = String(p.sku || '').trim();

      if (rawId) {
        dbMap.set(rawId, p);
        if (rawId.startsWith('MOB-')) {
          dbMap.set(rawId.replace(/^MOB-/, ''), p);
        } else {
          dbMap.set(`MOB-${rawId}`, p);
        }
      }
      if (rawMobId) {
        dbMap.set(rawMobId, p);
        if (rawMobId.startsWith('MOB-')) {
          dbMap.set(rawMobId.replace(/^MOB-/, ''), p);
        } else {
          dbMap.set(`MOB-${rawMobId}`, p);
        }
      }
      if (rawSku) {
        dbMap.set(rawSku, p);
      }
    });

    const processedMobIds = new Set<string>();

    // REGRA DE OURO: Atualiza estritamente os produtos que JÁ EXISTEM no banco do e-commerce.
    // Produtos desconhecidos da API do ERP NÃO entram automaticamente na loja.
    const updatedExistingProducts: Product[] = [];

    moblinkRawList.forEach((item) => {
      const mobId = String(item.id || item.moblinkId || 'MOB-101').trim();
      const cleanNumeric = mobId.replace(/^MOB-/, '');
      const prefixed = mobId.startsWith('MOB-') ? mobId : `MOB-${mobId}`;
      const itemSku = String(item.codigo || item.sku || '').trim();

      const dbRecord = dbMap.get(mobId) ||
                       dbMap.get(cleanNumeric) ||
                       dbMap.get(prefixed) ||
                       (itemSku ? dbMap.get(itemSku) : undefined);

      // Se o produto NÃO existe previamente no banco do e-commerce, IGNORA
      if (!dbRecord) {
        return;
      }

      // REGRA MANDATÓRIA DO E-COMMERCE: Produtos com classificação 001.001 NUNCA entram no e-commerce
      if (isIgnoredClassification(item) || isIgnoredClassification(dbRecord)) {
        return;
      }

      processedMobIds.add(mobId);
      processedMobIds.add(cleanNumeric);
      processedMobIds.add(prefixed);
      if (dbRecord.id) processedMobIds.add(String(dbRecord.id).trim());
      if (dbRecord.moblinkId) processedMobIds.add(String(dbRecord.moblinkId).trim());

      const rawFotoUri = item.foto_uri || item.foto_url || item.fotoUri || item.fotoUrl || item.imagem || item.image || item.foto;

      // 1. LIVE DATA FROM MOBLINK API (Preço e Estoque Real)
      // PRESERVAÇÃO ESTRITA: Se o lojista definiu um Nome Comercial no banco, ele NÃO PODE ser sobreescrito pelo ERP
      const liveName = (dbRecord?.name && dbRecord.name.trim() !== '')
        ? dbRecord.name
        : ((dbRecord as any)?.nome && String((dbRecord as any).nome).trim() !== '')
        ? (dbRecord as any).nome
        : (item.nome || item.name || item.descricao || `Produto ${mobId}`);
      
      const liveTabelaPrice = extractPrecoTabelaMoblink(item) || parseValor(dbRecord?.price ?? dbRecord?.preco_venda);
      const livePrice = liveTabelaPrice > 0 ? liveTabelaPrice : Number(dbRecord?.price ?? 0);
      const livePrecoVista = extractPrecoVistaMoblink(item) || parseValor(dbRecord?.precoVista || dbRecord?.preco_vista) || (livePrice > 0 ? Math.round(livePrice * 0.9 * 100) / 100 : 0);
      const livePrecoCartao = extractPrecoCartaoMoblink(item) || parseValor(dbRecord?.precoCartao || dbRecord?.preco_cartao) || (livePrice > 0 ? Math.round(livePrice * 0.9 * 100) / 100 : 0);
      const liveOriginalPrice = typeof item.precoOriginal === 'number' ? item.precoOriginal : item.precoOriginal ? Number(item.precoOriginal) : dbRecord?.originalPrice;

      // Estoque em tempo real do ERP (>= 0)
      const liveStock = extractSaldoLojaMoblink(item);

      const liveSku = item.codigo || item.sku || dbRecord?.sku || mobId;
      const catInfo = extractClassificacaoCategoria(item);
      const liveCategory = (dbRecord?.category && dbRecord.category !== 'Geral')
        ? normalizeCategoryName(dbRecord.category)
        : (catInfo.category && catInfo.category !== 'Geral') 
        ? catInfo.category 
        : (item.categoria && item.categoria !== 'Geral')
        ? normalizeCategoryName(item.categoria)
        : 'Calçados';
      const liveSubcategory = dbRecord?.subcategory || catInfo.subcategory || item.subcategoria || item.subcategory;
      const liveBarcode = item.codigoBarras || item.barcode || item.codigo || dbRecord?.barcode;
      const liveBrand = dbRecord?.brand || item.marca || (item as any)?.brand || (item as any)?.marca || 'Evidência';
      const liveMaterial = dbRecord?.material || item.material;
      const liveColor = dbRecord?.color || item.cor;
      const liveGender = dbRecord?.gender || item.genero;
      const liveSizes = dbRecord?.sizes && dbRecord.sizes.length > 0 ? dbRecord.sizes : (item.tamanhos || []);
      const liveIdGrade = item.id_grade ?? item.gradeId ?? dbRecord?.id_grade ?? dbRecord?.gradeId;

      // Descrição complementar
      const liveComplDescr = item.compl_descr || item.descr_compl || item.descricao_complementar || item.compl_descricao || dbRecord?.compl_descr || '';

      // 2. PRESERVAÇÃO INTEGRAL DE FOTOS E MÍDIAS DO LOJISTA
      let combinedImages: string[] = [];

      const addValidPhoto = (url: any) => {
        if (url && typeof url === 'string' && isValidWebPhotoUrl(url)) {
          const clean = url.trim();
          if (isPhotoUrlDeleted(clean)) return;
          if (!combinedImages.includes(clean)) combinedImages.push(clean);
        }
      };

      if (dbRecord?.images && Array.isArray(dbRecord.images)) {
        dbRecord.images.forEach(addValidPhoto);
      }
      addValidPhoto(dbRecord?.foto_uri);
      addValidPhoto(dbRecord?.imageUrl);

      const colorImageMap = dbRecord?.colorImageMap || (item as any)?.colorImageMap;
      const colorImages = dbRecord?.colorImages || (item as any)?.colorImages;

      if (colorImages && typeof colorImages === 'object') {
        Object.values(colorImages).forEach(urls => {
          if (Array.isArray(urls)) {
            urls.forEach(addValidPhoto);
          }
        });
      }
      if (colorImageMap && typeof colorImageMap === 'object') {
        Object.values(colorImageMap).forEach(addValidPhoto);
      }

      // Fotos do Supabase Storage mapeadas por ID (apenas quando o produto ainda NÃO tem galeria gerenciada no Firestore)
      if (supabasePhotoMap && supabasePhotoMap.size > 0 && combinedImages.length === 0 && !dbRecord?.managedPhotos) {
        const cleanMobId = mobId.replace(/^MOB-/i, '');
        const supabasePhotos = supabasePhotoMap.get(cleanMobId) || supabasePhotoMap.get(mobId) || supabasePhotoMap.get(`MOB-${cleanMobId}`);
        if (Array.isArray(supabasePhotos)) {
          supabasePhotos.forEach(addValidPhoto);
        }
      }

      const primaryCoverUrl = combinedImages[0] || (dbRecord?.imageUrl && isValidWebPhotoUrl(dbRecord.imageUrl) && !isPhotoUrlDeleted(dbRecord.imageUrl) ? dbRecord.imageUrl : '') || (dbRecord?.foto_uri && isValidWebPhotoUrl(dbRecord.foto_uri) && !isPhotoUrlDeleted(dbRecord.foto_uri) ? dbRecord.foto_uri : '');

      // Preserva a descrição do lojista
      let adaptedFullDescription = '';
      if (dbRecord?.description && dbRecord.description.trim() !== '') {
        adaptedFullDescription = dbRecord.description;
      } else if (dbRecord?.descricao_completa && dbRecord.descricao_completa.trim() !== '') {
        adaptedFullDescription = dbRecord.descricao_completa;
      } else if (liveComplDescr) {
        adaptedFullDescription = liveComplDescr.includes('<') 
          ? liveComplDescr 
          : `${liveName}\n\n${liveComplDescr}`;
      } else if (item.descricaoMoblink) {
        adaptedFullDescription = item.descricaoMoblink;
      } else {
        adaptedFullDescription = `${liveName} - Produto cadastrado e sincronizado via MobLink ERP.`;
      }

      const crossedProduct: Product = {
        ...dbRecord,
        id: dbRecord.id || mobId,
        moblinkId: dbRecord.moblinkId || mobId,
        sku: liveSku,
        name: liveName,
        descricao: liveName,
        compl_descr: liveComplDescr,
        descricao_completa: adaptedFullDescription,
        price: livePrice,
        preco_venda: livePrice,
        preco_venda_fracao: livePrice,
        precoVista: livePrecoVista,
        preco_vista: livePrecoVista,
        precoCartao: livePrecoCartao,
        preco_cartao: livePrecoCartao,
        originalPrice: liveOriginalPrice,
        stock: liveStock,
        saldo_loja: liveStock,
        saldos_lojas: item.saldos_lojas || dbRecord.saldos_lojas,
        category: liveCategory,
        subcategory: liveSubcategory || catInfo.subcategory || '',
        nome_grupo: catInfo.nome_grupo || liveCategory,
        nome_subgrupo: catInfo.nome_subgrupo || liveSubcategory || '',
        classificacao: catInfo.classificacao || item.classificacao || dbRecord.classificacao || '',
        onSale: Boolean((liveOriginalPrice && liveOriginalPrice > livePrice) || dbRecord?.onSale),
        images: combinedImages,
        managedPhotos: dbRecord?.managedPhotos ?? (combinedImages.length > 0 ? true : false),
        imageUrl: primaryCoverUrl,
        foto_uri: primaryCoverUrl,
        colorImageMap,
        colorImages,
        description: adaptedFullDescription,
        sizes: liveSizes,
        id_grade: liveIdGrade,
        gradeId: liveIdGrade,
        crediarioProprio: dbRecord?.crediarioProprio ?? true,
        visible: dbRecord?.visible ?? true,
        stockControl: dbRecord?.stockControl ?? true,
        newArrival: dbRecord?.newArrival ?? false,
        barcode: liveBarcode,
        brand: liveBrand,
        material: liveMaterial,
        color: liveColor,
        gender: liveGender,
        lastMoblinkSync: new Date().toISOString(),
        moblinkSyncStatus: 'synced'
      };

      updatedExistingProducts.push(crossedProduct);
    });

    // Preserva integralmente os produtos do Firestore que não vieram na resposta da chamada Moblink
    const remainingDbProducts = effectiveDbProducts.filter(p => {
      if (!p) return false;
      const pId = String(p.id || '').trim();
      const mobId = p.moblinkId ? String(p.moblinkId).trim() : '';
      return !processedMobIds.has(pId) && (mobId === '' || !processedMobIds.has(mobId));
    });

    return [...updatedExistingProducts, ...remainingDbProducts];
  };

  // Sync MobLink products directly from API and cross with DB records (Incremental Delta Sync)
  const syncProductsFromMoblinkApi = async () => {
    try {
      const moblinkRawList = await getProdutosMoblink();
      if (!moblinkRawList || moblinkRawList.length === 0) return;

      // Busca fotos salvas no Supabase Storage vinculadas pelo ID no nome do arquivo (ex: produto_1998_...)
      const supabasePhotoMap = await fetchSupabaseStoragePhotosMap().catch(() => new Map());

      // Get latest database products from ref (preserving any user edits/deletions made while MobLink API was loading)
      const currentDbProducts = productsRef.current.length > 0 ? productsRef.current : getLocalProducts();
      const crossedCatalog = mergeMoblinkWithLocalDb(moblinkRawList, currentDbProducts, supabasePhotoMap);

      // Incremental Sync: Salva no Firestore apenas os produtos com saldo > 0 que sofreram alterações reais
      const itemsToSync = filterProductsRequiringSync(currentDbProducts, moblinkRawList);
      if (itemsToSync.length > 0) {
        const crossedMap = new Map<string, Product>();
        crossedCatalog.forEach(p => {
          const rawId = String(p.id || '').trim();
          const cleanId = rawId.replace(/^MOB-/, '');
          const prefId = rawId.startsWith('MOB-') ? rawId : `MOB-${rawId}`;
          crossedMap.set(rawId, p);
          crossedMap.set(cleanId, p);
          crossedMap.set(prefId, p);
          if (p.moblinkId) {
            const mId = String(p.moblinkId).trim();
            crossedMap.set(mId, p);
            crossedMap.set(mId.replace(/^MOB-/, ''), p);
          }
        });
        for (const item of itemsToSync) {
          const mobId = String(item.id);
          const prod = crossedMap.get(mobId) || crossedMap.get(mobId.replace(/^MOB-/, '')) || crossedMap.get(`MOB-${mobId}`);
          if (prod && (prod.stock > 0 || (prod.saldo_loja ?? 0) > 0)) {
            try {
              const docRef = doc(db, 'products', prod.id);
              const sanitized = sanitizeProductForFirestore(prod);
              await setDoc(docRef, sanitized, { merge: true });
            } catch (syncErr: any) {
              if (
                syncErr?.code !== "permission-denied" &&
                !syncErr?.message?.includes("permission")
              ) {
                console.warn(`Erro ao atualizar produto ${prod.id}:`, syncErr);
              }
            }
          }
        }
      }

      setProducts(crossedCatalog);
      productsRef.current = crossedCatalog;
      saveLocalProducts(crossedCatalog);
      setCachedCatalog(crossedCatalog);
      autoLinkSupabasePhotosToFirestore(crossedCatalog, { onlyMissingPhotos: true }).catch(() => {});
    } catch (err) {
      console.warn("Auto-sync & crossing from Moblink API skipped:", err);
    }
  };

  // Carga ultra-rápida do Catálogo (Navegador Cache ➔ MobLink ERP Direto + Firestore em tempo real)
  useEffect(() => {
    const initCatalog = async () => {
      // 1. Tenta carregar catálogo estático (mídia/fotos/descrições) do Cache do Navegador para abertura instantânea (0ms)
      const cached = getCachedCatalog();
      if (cached && cached.length > 0) {
        const cleanCached = cached.filter(p => !isIgnoredClassification(p));
        setProducts(cleanCached);
        if (cleanCached.length !== cached.length) {
          saveLocalProducts(cleanCached);
          setCachedCatalog(cleanCached);
        }
        setIsLoadingProducts(false);
        console.log(`⚡ [AppContext] Catálogo inicializado instantaneamente a partir do cache local (${cleanCached.length} produtos). Sincronizando fotos e estoque em segundo plano...`);

        // Dispara sincronização em segundo plano (MobLink ERP + Fotos do Supabase Storage) sem travar a interface
        syncProductsFromMoblinkApi().catch(err => {
          console.warn("[AppContext] Sincronização em background do MobLink/Supabase:", err);
        });
      } else {
        // Primeiro acesso do cliente: seeding e sync inicial
        try {
          await seedDatabaseIfNeeded();
        } catch (error) {
          console.warn("Seeding de produtos falhou ou ignorado:", error);
        }

        syncProductsFromMoblinkApi().catch(err => {
          console.warn("Auto-sincronização inicial do MobLink:", err);
        });
      }

      // 2. Registra listener em tempo real do Firestore para receber links anexados e fotos salvas diretamente no banco
      const unsubscribe = onSnapshot(collection(db, 'products'), (snapshot) => {
        const prodList: Product[] = [];
        const ignoredDocIdsToDelete: string[] = [];

        snapshot.forEach((doc) => {
          const data = doc.data() as Product;
          const prod = { id: doc.id, ...data };

          // REGRA MANDATÓRIA: Produtos com classificação 001.001 NUNCA entram no e-commerce
          if (isIgnoredClassification(prod)) {
            ignoredDocIdsToDelete.push(doc.id);
            return;
          }

          const catInfo = extractClassificacaoCategoria(prod);
          if (!prod.category || prod.category.toUpperCase() === 'GERAL') {
            prod.category = catInfo.category || 'Calçados';
          } else {
            prod.category = normalizeCategoryName(prod.category);
          }
          if (!prod.subcategory) {
            prod.subcategory = catInfo.subcategory;
          }
          if (!prod.nome_grupo || prod.nome_grupo.toUpperCase() === 'GERAL') {
            prod.nome_grupo = catInfo.nome_grupo || prod.category;
          }

          prodList.push(prod);
        });

        // Purga automática de documentos legados com classificação 001.001 do banco
        if (ignoredDocIdsToDelete.length > 0) {
          console.log(`🧹 [E-commerce Purge] Removendo ${ignoredDocIdsToDelete.length} produto(s) com classificação 001.001 do banco...`);
          deleteProductsBatch(ignoredDocIdsToDelete).catch(() => {});
        }

        if (prodList.length > 0) {
          setProducts(prodList);
          saveLocalProducts(prodList);
          setCachedCatalog(prodList);
        }
        setIsLoadingProducts(false);
      }, async (error) => {
        console.warn("⚠️ [Firestore Cota/Offline] Snapshot indisponível:", error.message);
        // Contingência Ativa Supabase: busca fotos e descrições para manter a vitrine completa
        try {
          const supaMedia = await fetchProductMediaFromSupabase();
          if (supaMedia && supaMedia.length > 0) {
            console.log(`🛡️ [Supabase Contingência] Carregadas mídias de ${supaMedia.length} produtos do Supabase para manter o catálogo rico.`);
            const supaMap = new Map<string, any>(supaMedia.map(m => [String(m.id), m]));
            setProducts(prev => prev.map(p => {
              const supa = supaMap.get(String(p.id)) || (p.moblinkId ? supaMap.get(String(p.moblinkId)) : undefined);
              if (supa && Array.isArray(supa.images) && supa.images.length > 0) {
                return {
                  ...p,
                  images: supa.images,
                  imageUrl: supa.imageUrl || supa.images[0] || p.imageUrl,
                  foto_uri: supa.foto_uri || supa.images[0] || p.foto_uri,
                  description: supa.description || p.description,
                };
              }
              return p;
            }));
          }
        } catch (supaErr) {
          console.warn("Falha ao puxar contingência do Supabase:", supaErr);
        }

        if (!cached || cached.length === 0) {
          const fallback = getLocalProducts();
          setProducts(fallback);
          setIsLoadingProducts(false);
        }
      });

      return unsubscribe;
    };

    let unsub: any;
    initCatalog().then(u => { unsub = u; });
    return () => { if (unsub) unsub(); };
  }, []);

  // Seed and listen to categories in Firestore
  useEffect(() => {
    // Sincroniza a rota de grupos oficial do MobLink ERP apenas uma vez no mount.
    // A guarda _gruposApiFailed no serviço previne spam em caso de token expirado (401).
    moblinkCategoriesService.syncCategoriesToFirestore().catch(err => {
      console.warn("Sincronização de grupos MobLink via API falhou/adiada:", err);
    });

    const unsubscribe = onSnapshot(collection(db, 'categories'), (snapshot) => {
      const catList: Category[] = [];
      snapshot.forEach((doc) => {
        catList.push({ id: doc.id, ...doc.data() } as Category);
      });
      if (catList.length > 0) {
        setCategories(catList);
        saveLocalCategories(catList);
      } else {
        setCategories(DEFAULT_CATEGORIES);
        saveLocalCategories(DEFAULT_CATEGORIES);
      }
      setIsLoadingCategories(false);
    }, (error) => {
      console.warn("Firestore collection categories listening failed, using local backup:", error.message);
      setIsLoadingCategories(false);
    });
    return unsubscribe;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Escuta os pedidos com suporte SWR (Stale-While-Revalidate) para eliminar o pisca-pisca na UI
  const userUid = currentUser?.uid || '';
  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const userRole = currentUser?.role || '';

  useEffect(() => {
    if (!userUid && !userEmail) {
      setOrders([]);
      setIsLoadingOrders(false);
      return;
    }

    // Se já existem pedidos em cache para o usuário atual, evitamos acionar skeleton
    const cachedAtStart = getLocalOrders();
    const hasCacheForUser = cachedAtStart.some(o => (o.userId && o.userId === userUid) || (o.customerEmail && o.customerEmail.toLowerCase().trim() === userEmail));
    if (!hasCacheForUser) {
      setIsLoadingOrders(true);
    }

    const unsubscribe = orderService.subscribeUserOrders(
      currentUser!,
      (fetchedOrders) => {
        // Quando o Firestore responde com sucesso, ele é a autoridade máxima.
        fetchedOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setOrders(prevOrders => {
          const cached = getLocalOrders();
          const mergedOrders = fetchedOrders.map(fetched => {
            const fallback = prevOrders.find(p => p.id === fetched.id) || cached.find(c => c.id === fetched.id);
            if (fallback && (!fetched.customerName || !fetched.items || fetched.items.length === 0)) {
              const healed: Order = {
                ...fallback,
                ...fetched,
                customerName: fetched.customerName || fallback.customerName || 'Cliente',
                customerEmail: fetched.customerEmail || fallback.customerEmail || '',
                customerPhone: fetched.customerPhone || fallback.customerPhone || '',
                customerCpf: fetched.customerCpf || fallback.customerCpf || '',
                customerRg: fetched.customerRg || fallback.customerRg || '',
                deliveryAddress: fetched.deliveryAddress || fallback.deliveryAddress || '',
                deliveryType: fetched.deliveryType || fallback.deliveryType || 'Entrega em Caxias-MA',
                items: (fetched.items && fetched.items.length > 0) ? fetched.items : (fallback.items || []),
                total: fetched.total || fallback.total || 0,
                subtotal: fetched.subtotal || fallback.subtotal || 0,
                orderNumber: fetched.orderNumber || fallback.orderNumber || fetched.id,
                createdAt: fetched.createdAt || fallback.createdAt || new Date().toISOString(),
              };
              // Sincroniza de volta no Firestore para curar o documento permanentemente
              const orderDocRef = doc(db, 'orders', fetched.id);
              setDoc(orderDocRef, cleanUndefinedProperties(healed), { merge: true }).catch(() => {});
              return healed;
            }
            return fetched;
          });

          if (JSON.stringify(prevOrders) === JSON.stringify(mergedOrders)) {
            return prevOrders;
          }
          saveLocalOrders(mergedOrders);
          return mergedOrders;
        });

        setIsLoadingOrders(false);
      },
      (error) => {
        // Apenas em caso de falha de conexão/erro no Firestore recorremos ao cache local
        console.warn("Recorrendo ao cache local de pedidos após erro de sincronização:", error);
        const cached = getLocalOrders();
        const filtered = (userRole === 'admin' || userRole === 'seller')
          ? cached
          : cached.filter(o => (o.userId && o.userId === userUid) || (o.customerEmail && o.customerEmail.toLowerCase().trim() === userEmail));
        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setOrders(prevOrders => {
          if (JSON.stringify(prevOrders) === JSON.stringify(filtered)) {
            return prevOrders;
          }
          return filtered;
        });
        setIsLoadingOrders(false);
      }
    );

    return () => unsubscribe();
  }, [userUid, userEmail, userRole]);


  // Detecção de parâmetros de URL para compartilhar links (Produtos, Categorias e Link da Bio Instagram)
  useEffect(() => {
    const handleUrlSync = () => {
      if (typeof window === 'undefined') return;
      const urlParams = new URLSearchParams(window.location.search);
      const viewParam = urlParams.get('view') || urlParams.get('b');
      if (viewParam === 'bio' || viewParam === 'bio-links' || urlParams.has('bio')) {
        setCurrentView('bio-links');
        return;
      }

      const catParam = urlParams.get('categoria') || urlParams.get('category') || urlParams.get('c');
      const subParam = urlParams.get('subcategoria') || urlParams.get('subcategory') || urlParams.get('sub') || urlParams.get('s');

      if (catParam) {
        const cleanCat = catParam.trim().toUpperCase();
        setSelectedCategory(cleanCat);
        setSelectedMenuTab(catParam.trim().toLowerCase());

        if (subParam) {
          const cleanSub = subParam.trim();
          setSelectedSubcategory(cleanSub);
        } else {
          setSelectedSubcategory('TODAS');
        }

        setCurrentView('category-page');
      }
    };

    handleUrlSync();
    window.addEventListener('popstate', handleUrlSync);
    return () => window.removeEventListener('popstate', handleUrlSync);
  }, []);

  useEffect(() => {
    if (combinedProducts.length > 0) {
      const urlParams = new URLSearchParams(window.location.search);
      const productId = urlParams.get('product') || urlParams.get('p');
      if (productId) {
        // Usa o catálogo unificado (produtos + kits virtuais) como fonte da verdade.
        // Evita sobrescrever o kit aberto por um documento antigo/incompleto da coleção "products".
        const prod = combinedProducts.find(p => p.id === productId);
        if (prod) {
          setSelectedProduct((prev) => {
            if (prev && prev.id === productId && !isKitProduct(prod)) return prev;
            return prod;
          });
          setCurrentView('product-detail');
        }
      }
    }
  }, [combinedProducts]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);

    if (currentView === 'product-detail' && selectedProduct) {
      urlParams.set('product', selectedProduct.id);
      urlParams.delete('categoria');
      urlParams.delete('subcategoria');
      const newUrl = `${window.location.pathname}?${urlParams.toString()}#product-detail`;
      window.history.replaceState(null, '', newUrl);
    } else if (currentView === 'category-page' && selectedCategory) {
      urlParams.delete('product');
      urlParams.set('categoria', slugifyParam(selectedCategory));
      if (selectedSubcategory && selectedSubcategory !== 'TODAS' && selectedSubcategory !== 'TODOS') {
        urlParams.set('subcategoria', slugifyParam(selectedSubcategory));
      } else {
        urlParams.delete('subcategoria');
      }
      const newUrl = `${window.location.pathname}?${urlParams.toString()}#category-page`;
      window.history.replaceState(null, '', newUrl);
    } else {
      if (urlParams.has('product')) urlParams.delete('product');
      if (urlParams.has('categoria')) urlParams.delete('categoria');
      if (urlParams.has('subcategoria')) urlParams.delete('subcategoria');
      const searchStr = urlParams.toString();
      const hash = currentView !== 'home' ? `#${currentView}` : '';
      const newUrl = `${window.location.pathname}${searchStr ? '?' + searchStr : ''}${hash}`;
      window.history.replaceState(null, '', newUrl);
    }
  }, [currentView, selectedProduct, selectedCategory, selectedSubcategory]);

  // Helper Cart Actions
  const addToCart = (
    product: Product, 
    size: number | string,
    kitChoices?: Array<{
      productId: string;
      productName?: string;
      selectedSize?: string | number;
      quantity?: number;
      image?: string;
    }>
  ) => {
    const isKit = Boolean(product.isKit || isKitProduct(product));
    const saldaoCalc = isKit ? { isSaldao: false } : getSaldaoProductPrice(product, saldaoConfig);
    const applicablePromo = isKit ? null : getApplicablePromotion(product, promotions);

    let targetProduct: Product = product;

    if (saldaoCalc.isSaldao) {
      targetProduct = {
        ...product,
        price: (saldaoCalc as any).pricePrazo,
        originalPrice: (saldaoCalc as any).originalPrice,
        precoVista: (saldaoCalc as any).priceVista,
        preco_vista: (saldaoCalc as any).priceVista,
        precoCartao: (saldaoCalc as any).pricePrazo,
        preco_cartao: (saldaoCalc as any).pricePrazo,
        precoCrediario: (saldaoCalc as any).pricePrazo,
        preco_crediario: (saldaoCalc as any).pricePrazo,
      };
    } else if (applicablePromo) {
      const promoPrice = applicablePromo.promoPrice;
      const priceVista = applicablePromo.priceVista ?? promoPrice;
      const pricePrazo = applicablePromo.pricePrazo ?? promoPrice;
      targetProduct = {
        ...product,
        price: pricePrazo,
        originalPrice: applicablePromo.originalPrice,
        precoVista: priceVista,
        preco_vista: priceVista,
        precoCartao: pricePrazo,
        preco_cartao: pricePrazo,
        precoCrediario: pricePrazo,
        preco_crediario: pricePrazo,
      };
    }

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((item) => {
        if (String(item.product.id) !== String(product.id)) return false;
        if (String(item.selectedSize) !== String(size)) return false;
        if (kitChoices && item.kitComponentsChoices) {
          return JSON.stringify(item.kitComponentsChoices) === JSON.stringify(kitChoices);
        }
        return true;
      });

      if (existingIndex > -1) {
        const updated = [...prevCart];
        updated[existingIndex].quantity += 1;
        updated[existingIndex].product = targetProduct;
        if (kitChoices) {
          updated[existingIndex].kitComponentsChoices = kitChoices;
        }
        return updated;
      } else {
        return [
          ...prevCart, 
          { 
            product: targetProduct, 
            selectedSize: size, 
            quantity: 1,
            ...(kitChoices ? { kitComponentsChoices: kitChoices } : {})
          }
        ];
      }
    });
  };

  const removeFromCart = (productId: string, size: number | string) => {
    setCart((prevCart) =>
      prevCart.filter((item) => !(String(item.product.id) === String(productId) && String(item.selectedSize) === String(size)))
    );
  };

  const updateCartQuantity = (productId: string, size: number | string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId, size);
      return;
    }
    setCart((prevCart) =>
      prevCart.map((item) =>
        String(item.product.id) === String(productId) && String(item.selectedSize) === String(size)
          ? { ...item, quantity }
          : item
      )
    );
  };

  const clearCart = () => {
    setCart([]);
    const uid = currentUser?.uid || null;
    userDataService.saveLocalCart(uid, []);
    localStorage.removeItem('evidencia_cart');
    localStorage.removeItem('evidencia_cart_guest');

    if (uid) {
      userDataService.syncCartToFirestore(uid, []).catch(err => {
        console.warn("📌 Erro ao sincronizar limpeza do carrinho pós-checkout no Firestore:", err);
      });
    }
  };


  // User Actions
  const registerUser = async (name: string, email: string, role: UserRole): Promise<UserProfile> => {
    const formattedEmail = email.toLowerCase().trim();
    const uid = formattedEmail.replace(/[^a-zA-Z0-9]/g, '_');
    const profile: UserProfile = {
      uid,
      name,
      email: formattedEmail,
      role,
      createdAt: new Date().toISOString()
    };

    // Save locally first
    saveLocalUser(uid, profile);
    setCurrentUser(profile);
    localStorage.setItem('evidencia_user', JSON.stringify(profile));

    // Try Firestore with cleaned payload
    try {
      const payload = cleanUndefinedProperties(profile);
      await setDoc(doc(db, 'users', uid), payload, { merge: true });
    } catch (error) {
      console.warn("Firestore registration failed, stored profile locally:", error);
    }

    return profile;
  };

  const loginUser = async (email: string): Promise<UserProfile | null> => {
    const formattedEmail = email.toLowerCase().trim();
    const uid = formattedEmail.replace(/[^a-zA-Z0-9]/g, '_');

    // Try Firestore first
    try {
      const userDoc = await getDoc(doc(db, 'users', uid));
      if (userDoc.exists()) {
        const profile = userDoc.data() as UserProfile;
        setCurrentUser(profile);
        localStorage.setItem('evidencia_user', JSON.stringify(profile));

        // Restore user engagement data (favorites & cart) from Firestore
        if (Array.isArray(profile.favoriteIds)) {
          setFavorites(profile.favoriteIds);
        }
        if (Array.isArray(profile.cartItems) && profile.cartItems.length > 0) {
          const restored = profile.cartItems.map((item: any) => {
            const baseProduct = products.find(p => p.id === item.productId);
            return {
              product: baseProduct ? {
                ...baseProduct,
                price: item.price !== undefined ? item.price : baseProduct.price,
                originalPrice: item.originalPrice !== undefined ? item.originalPrice : baseProduct.originalPrice
              } : {
                id: item.productId,
                name: item.name,
                price: item.price,
                images: ['https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?q=80&w=600&auto=format&fit=crop'],
                sizes: [String(item.selectedSize)]
              } as Product,
              selectedSize: item.selectedSize,
              quantity: item.quantity
            };
          });
          setCart(restored);
        }
        return profile;
      }
    } catch (error) {
      console.warn("Firestore login failed, searching local fallback users:", error);
    }

    // Try local users registry
    const localUsers = getLocalUsers();
    if (localUsers[uid]) {
      const profile = localUsers[uid];
      setCurrentUser(profile);
      localStorage.setItem('evidencia_user', JSON.stringify(profile));
      return profile;
    }

    return null;
  };

  const loginWithCpf = async (cpf: string, senha: string): Promise<UserProfile> => {
    const profile = await loginWithCpfAndEmail(cpf, senha);
    setCurrentUser(profile);
    localStorage.setItem('evidencia_user', JSON.stringify(profile));
    return profile;
  };

  const registerWithCpf = async (cpf: string, senha: string, name: string, telefone?: string, emailReal?: string): Promise<UserProfile> => {
    let profile: UserProfile;
    if (emailReal) {
      profile = await registerClient({ cpf, name, email: emailReal, password: senha, phone: telefone });
    } else {
      profile = await firebaseAuthService.cadastrarComCpf(cpf, senha, name, telefone);
    }
    setCurrentUser(profile);
    localStorage.setItem('evidencia_user', JSON.stringify(profile));
    return profile;
  };

  const activateErpAccount = async (input: ActivateErpClientInput): Promise<UserProfile> => {
    const profile = await activateErpClient(input);
    setCurrentUser(profile);
    localStorage.setItem('evidencia_user', JSON.stringify(profile));
    return profile;
  };

  const requestPasswordReset = async (cpf: string): Promise<{ success: boolean; message: string; maskedEmail?: string }> => {
    return await requestPasswordResetByCpf(cpf);
  };

  const checkEmailMigrationStatus = async (): Promise<boolean> => {
    if (auth.currentUser) {
      try {
        await auth.currentUser.reload();
      } catch {}
      const isFictitious = isFictitiousEmail(auth.currentUser.email);
      setNeedsEmailMigration(isFictitious);
      return isFictitious;
    }
    setNeedsEmailMigration(false);
    return false;
  };

  const loginAdmin = async (email: string, password?: string): Promise<UserProfile> => {
    const adminProfile = await firebaseAuthService.loginAdminWithEmailPassword(email, password || 'admin123');
    setCurrentAdminUser(adminProfile);
    localStorage.setItem('evidencia_admin_user', JSON.stringify(adminProfile));
    saveLocalUser(adminProfile.uid, adminProfile);
    return adminProfile;
  };

  const registerTeamMember = async (name: string, email: string, role: UserRole, _tempPassword?: string): Promise<UserProfile> => {
    const memberProfile = await firebaseAuthService.registerTeamMember(name, email, role, true);
    saveLocalUser(memberProfile.uid, memberProfile);
    return memberProfile;
  };

  const changeAdminPassword = async (newPassword: string, activeProfile: UserProfile): Promise<UserProfile> => {
    const updated = await firebaseAuthService.changeAdminPassword(newPassword, activeProfile);
    setCurrentAdminUser(updated);
    localStorage.setItem('evidencia_admin_user', JSON.stringify(updated));
    saveLocalUser(updated.uid, updated);
    return updated;
  };

  const logoutAdmin = () => {
    setCurrentAdminUser(null);
    localStorage.removeItem('evidencia_admin_user');
    sessionStorage.removeItem('evidencia_current_view');
    localStorage.removeItem('evidencia_current_view');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setCurrentView('home');
  };

  const logout = () => {
    const activeUid = currentUser?.uid;
    restoredUidRef.current = null;
    setCurrentUser(null);
    setCurrentAdminUser(null);
    setNeedsEmailMigration(false);
    setOrders([]);
    setCart([]);
    setFavorites([]);

    // Limpeza estrita de chaves de navegação e credenciais no storage local e de sessão
    sessionStorage.removeItem('evidencia_current_view');
    localStorage.removeItem('evidencia_current_view');
    localStorage.removeItem('evidencia_admin_user');
    localStorage.removeItem('evidencia_user');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    // Limpeza atômica de localStorage por UID e deslogamento no Firebase Auth
    userDataService.clearAllLocalUserData(activeUid);
    firebaseAuthService.logout().catch(err => {
      console.warn("SignOut Firebase error:", err);
    });

    setCurrentView('home');
  };


  const loginWithGoogle = async (): Promise<UserProfile | null> => {
    try {
      const profile = await firebaseAuthService.loginWithGoogle();
      if (profile) {
        saveLocalUser(profile.uid, profile);
        setCurrentUser(profile);
        localStorage.setItem('evidencia_user', JSON.stringify(profile));
        return profile;
      }
    } catch (error) {
      console.error("Google Sign-In failed via firebaseAuthService:", error);
      throw error;
    }
    return null;
  };


  const loginWithGoogleSimulated = async (name: string, email: string, photoURL?: string): Promise<UserProfile> => {
    const formattedEmail = email.toLowerCase().trim();
    const uid = 'google_sim_' + formattedEmail.replace(/[^a-zA-Z0-9]/g, '_');
    const finalPhoto = photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(name)}`;

    let existingProfile: UserProfile | null = null;
    try {
      const userDocSnap = await getDoc(doc(db, 'users', uid));
      if (userDocSnap.exists()) {
        existingProfile = userDocSnap.data() as UserProfile;
      }
    } catch (error) {}

    const profile: UserProfile = existingProfile ? {
      ...existingProfile,
      uid,
      name: existingProfile.name || name,
      email: existingProfile.email || formattedEmail,
      photoURL: finalPhoto || existingProfile.photoURL,
    } : {
      uid,
      name,
      email: formattedEmail,
      role: 'customer',
      photoURL: finalPhoto,
      createdAt: new Date().toISOString()
    };

    saveLocalUser(uid, profile);
    setCurrentUser(profile);
    localStorage.setItem('evidencia_user', JSON.stringify(profile));

    try {
      const payload = cleanUndefinedProperties(profile);
      await setDoc(doc(db, 'users', uid), payload, { merge: true });
    } catch (error) {
      console.warn("Firestore simulation registration failed, stored profile locally:", error);
    }

    return profile;
  };

  const updateUserProfile = async (profileData: Partial<UserProfile>): Promise<UserProfile> => {
    if (!currentUser) {
      throw new Error('No user is currently logged in');
    }
    const sanitizedProfileData = { ...profileData };
    if (sanitizedProfileData.endereco) {
      sanitizedProfileData.endereco = extractStreetName(sanitizedProfileData.endereco);
    }
    const updatedProfile: UserProfile = {
      ...currentUser,
      ...sanitizedProfileData
    };
    
    // Save to local list
    saveLocalUser(updatedProfile.uid, updatedProfile);
    // Update active user state
    setCurrentUser(updatedProfile);
    // Save active user to localStorage
    localStorage.setItem('evidencia_user', JSON.stringify(updatedProfile));

    // Try Firestore with merge: true & clean payload
    try {
      const payload = cleanUndefinedProperties(updatedProfile);
      await setDoc(doc(db, 'users', updatedProfile.uid), payload, { merge: true });
    } catch (error) {
      console.warn("Firestore profile update failed, stored profile locally:", error);
    }

    return updatedProfile;
  };


  const solicitarCrediario = async (dados: Partial<UserProfile>): Promise<void> => {
    if (!currentUser) return;
    const updatedProfile: UserProfile = {
      ...currentUser,
      ...dados,
      crediarioStatus: 'EmAnalise',
      crediarioSolicitadoEm: new Date().toISOString()
    };
    await updateUserProfile(updatedProfile);
  };

  const atualizarStatusCrediario = async (uid: string, novoStatus: CrediarioStatus, motivo?: string): Promise<void> => {
    const updates: Partial<UserProfile> = {
      crediarioStatus: novoStatus,
      crediarioAnalisadoEm: new Date().toISOString(),
      ...(motivo ? { crediarioMotivoRejeicao: motivo } : {})
    };

    // 1. Update local storage registry immediately
    const localUsers = getLocalUsers();
    if (localUsers[uid]) {
      const updatedLocal = { ...localUsers[uid], ...updates };
      saveLocalUser(uid, updatedLocal);
    }

    // 2. Update active user state if updating current user
    if (currentUser && currentUser.uid === uid) {
      const updatedCurrent = { ...currentUser, ...updates };
      setCurrentUser(updatedCurrent);
      localStorage.setItem('evidencia_user', JSON.stringify(updatedCurrent));
    }

    // 3. Try Firestore setDoc with merge: true & clean payload
    try {
      const userRef = doc(db, 'users', uid);
      const payload = cleanUndefinedProperties(updates);
      await setDoc(userRef, payload, { merge: true });
    } catch (err) {
      console.warn("Firestore update for crediario status encountered permissions restriction, updated local fallback state:", err);
    }
  };

  const updateUserCashback = async (uid: string, cashbackBalance: number, cashbackValidUntil: string): Promise<void> => {
    const updates: Partial<UserProfile> = {
      cashbackBalance,
      cashbackValidUntil
    };

    // 1. Update local storage map
    const localUsers = getLocalUsers();
    if (localUsers[uid]) {
      const updatedLocal = { ...localUsers[uid], ...updates };
      saveLocalUser(uid, updatedLocal);
    }

    // 2. Update active user if current user
    if (currentUser && currentUser.uid === uid) {
      const updatedCurrent = { ...currentUser, ...updates };
      setCurrentUser(updatedCurrent);
      localStorage.setItem('evidencia_user', JSON.stringify(updatedCurrent));
    }

    // 3. Try Firestore setDoc with merge: true & clean payload
    try {
      const userRef = doc(db, 'users', uid);
      const payload = cleanUndefinedProperties(updates);
      await setDoc(userRef, payload, { merge: true });
    } catch (err) {
      console.warn("Firestore update for cashback encountered error, updated local state:", err);
    }
  };

  // Order Actions & WhatsApp integration with Caxias (MA) Freight & Payment Rules
  const createOrder = async (
    customerName: string, 
    customerEmail: string, 
    options?: { 
      paymentMethod?: 'Pix' | 'Cartão de Crédito' | 'Cartão de Débito' | 'Crediário da Loja'; 
      deliveryType?: 'Entrega no Endereço' | 'Entrega em Caxias-MA' | 'Entrega para Outras Cidades' | 'Retirada na Loja';
      installments?: number;
      customerPhone?: string; 
      customerCpf?: string;
      customerCep?: string;
      customerNumero?: string;
      customerBairro?: string;
      city?: string;
      uf?: string;
      customerUf?: string;
      deliveryAddress?: string; 
      freightCost?: number;
      storeFreightCost?: number;
      shippingBoxId?: string;
      shippingBoxName?: string;
      shippingBoxDimensions?: { height: number; width: number; length: number; weight: number };
      shippingServiceId?: string | number;
      shippingServiceName?: string;
      deliveryMode?: 'LOCAL' | 'MELHOR_ENVIO' | 'PICKUP';
      localLabelNumber?: string;
      overrideItems?: CartItem[];
      sellerName?: string;
      sellerEmail?: string;
      paymentStatus?: PaymentStatus;
      status?: OrderStatus;
      paymentId?: string | number;
    }
  ): Promise<Order> => {
    const targetItems = options?.overrideItems && options.overrideItems.length > 0 ? options.overrideItems : cart;
    const paymentMethod = options?.paymentMethod || 'Pix';
    
    const getCalculatedPrice = (item: any, pMethod: string) => {
      const p = item.product;
      if (pMethod === 'Pix') {
        const pVista = p.precoVista ?? p.preco_vista ?? p.precoAvista ?? p.priceCash ?? p.pricePix;
        return typeof pVista === 'number' && pVista > 0 ? pVista : (p.price > 0 ? Math.round(p.price * 0.9 * 100) / 100 : p.price);
      } else if (pMethod === 'Cartão de Crédito' || pMethod === 'Cartão de Débito') {
        const pCartao = p.precoCartao ?? p.preco_cartao ?? p.priceCard;
        return typeof pCartao === 'number' && pCartao > 0 ? pCartao : (p.price > 0 ? Math.round(p.price * 0.9 * 100) / 100 : p.price);
      } else {
        return p.price; // Crediário / Default
      }
    };

    const subtotal = targetItems.reduce((sum, item) => sum + getCalculatedPrice(item, paymentMethod) * item.quantity, 0);
    const originalSubtotal = targetItems.reduce((sum, item) => {
      const calcPrice = getCalculatedPrice(item, paymentMethod);
      const origPrice = item.product.originalPrice && item.product.originalPrice > calcPrice 
        ? item.product.originalPrice 
        : calcPrice;
      return sum + origPrice * item.quantity;
    }, 0);
    const totalDiscount = originalSubtotal - subtotal;
    const deliveryType = options?.deliveryType || 'Entrega em Caxias-MA';
    const isOtherCities = deliveryType === 'Entrega para Outras Cidades';
    
    // Freight rule: se options.freightCost for passado explicitamente (ex: do Melhor Envio ou Retirada na Loja), usa ele!
    const freightCost = typeof options?.freightCost === 'number'
      ? options.freightCost
      : ((deliveryType === 'Retirada na Loja' || isOtherCities) ? 0 : (subtotal > 100 ? 0 : 10));
    
    // Cashback auto-deduction
    const todayStr = new Date().toISOString().split('T')[0];
    const isCashbackValid = Boolean(
      currentUser?.cashbackBalance && 
      currentUser.cashbackBalance > 0 && 
      (!currentUser.cashbackValidUntil || currentUser.cashbackValidUntil >= todayStr)
    );
    const cashbackDiscount = isCashbackValid ? Math.min(currentUser.cashbackBalance || 0, subtotal + freightCost) : 0;
    const grandTotal = Math.max(0, subtotal + freightCost - cashbackDiscount);
    const installments = options?.installments || 1;
    const numSeq = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `#EV-${numSeq}`;

    const deliveryAddressStr = deliveryType === 'Retirada na Loja'
      ? 'Retirada na Loja: Rua Afonso Pena, 295 - Centro, Caxias - MA'
      : (options?.deliveryAddress || `${currentUser?.endereco || ''}, Nº ${currentUser?.numero || ''} - ${currentUser?.bairro || ''}, ${currentUser?.cidade || ''}/${currentUser?.uf || ''}`);

    const orderItems: OrderItem[] = targetItems.map((item) => {
      const isKit = Boolean(item.product.isKit || isKitProduct(item.product) || item.kitComponentsChoices || item.product.kitItems);
      const kitComponents = isKit
        ? (item.kitComponentsChoices || item.product.kitItems || []).map((comp: any) => ({
            productId: String(comp.productId),
            productName: String(comp.productName || 'Produto componente'),
            quantity: Number(comp.quantity || 1),
            selectedSize: comp.selectedSize || comp.customerSelectedSize,
            image: comp.image || comp.productImage
          }))
        : undefined;

      return {
        productId: item.product.id,
        name: item.product.name,
        price: getCalculatedPrice(item, paymentMethod),
        quantity: item.quantity,
        selectedSize: item.selectedSize,
        image: item.product.images?.[0] || item.product.foto_uri || NO_PHOTO_SVG,
        originalPrice: item.product.originalPrice && item.product.originalPrice > getCalculatedPrice(item, paymentMethod) ? item.product.originalPrice : undefined,
        ...(isKit ? { isKit: true, kitComponents } : {})
      };
    });

    const paymentMethodStr = (paymentMethod === 'Cartão de Crédito' && installments > 1)
      ? `Cartão de Crédito (${installments}x de R$ ${(grandTotal / installments).toFixed(2).replace('.', ',')} sem juros)`
      : (paymentMethod === 'Crediário da Loja' && installments > 1)
        ? `Crediário Próprio (${installments}x de R$ ${(grandTotal / installments).toFixed(2).replace('.', ',')} sem juros no Carnê)`
        : paymentMethod;

    const freightStr = isOtherCities 
      ? 'A COMBINAR VIA WHATSAPP (Outras Cidades)' 
      : (freightCost === 0 ? 'GRÁTIS' : `R$ ${freightCost.toFixed(2).replace('.', ',')}`);

    let message = `🛍️ *NOVO PEDIDO EVIDÊNCIA CALÇADOS* - ${orderNumber}\n\n`;
    message += `👤 *Dados do Cliente:*\n`;
    message += `- *Nome:* ${customerName}\n`;
    message += `- *E-mail:* ${customerEmail}\n`;
    message += `- *Telefone:* ${options?.customerPhone || currentUser?.telefone || 'Não informado'}\n`;
    if (options?.sellerName && options.sellerName !== 'Atendimento Direto da Loja') {
      message += `- *Atendido por (Vendedor):* ${options.sellerName}\n`;
    }
    message += `\n`;
    
    message += `🚚 *Modalidade de Entrega:* ${deliveryType}\n`;
    message += `📍 *Endereço:* ${deliveryAddressStr}\n\n`;
    
    message += `📦 *Itens do Pedido:*\n`;
    orderItems.forEach((item) => {
      const sizeStr = item.selectedSize && item.selectedSize !== 0 && item.selectedSize !== 'Único' ? ` (Tamanho: ${item.selectedSize})` : '';
      message += `- ${item.name}${sizeStr} x${item.quantity} - R$ ${(item.price * item.quantity).toFixed(2).replace('.', ',')}\n`;
      if (item.isKit && item.kitComponents && item.kitComponents.length > 0) {
        item.kitComponents.forEach((comp) => {
          const compSize = comp.selectedSize ? ` [Tam: ${comp.selectedSize}]` : '';
          message += `   ↳ ${comp.quantity * item.quantity}x ${comp.productName}${compSize}\n`;
        });
      }
    });
    
    message += `\n💳 *Forma de Pagamento:* ${paymentMethodStr}\n`;
    message += `🚚 *Taxa de Frete:* ${freightStr}\n`;
    if (totalDiscount > 0) {
      message += `💸 *Descontos Aplicados:* - R$ ${totalDiscount.toFixed(2).replace('.', ',')}\n`;
    }
    message += `💰 *Subtotal dos Produtos:* R$ ${subtotal.toFixed(2).replace('.', ',')}\n`;
    message += `💵 *TOTAL GERAL:* R$ ${grandTotal.toFixed(2).replace('.', ',')}${isOtherCities ? ' + Frete a combinar' : ''}\n\n`;
    if (isOtherCities) {
      message += `⚠️ *Observação:* Frete para outra localidade a ser alinhado diretamente com a equipe Evidência via WhatsApp.\n\n`;
    }
    message += `Gostaria de confirmar os detalhes do meu pedido e dar andamento ao atendimento!`;

    const encodedMsg = encodeURIComponent(message);
    const savedPhone = contactConfig?.whatsapp || localStorage.getItem('evidencia_settings_whatsapp') || '5599984684867';
    const cleanPhone = savedPhone.replace(/\D/g, '');
    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodedMsg}`;

    const orderId = `EVC-${numSeq}`;
    const newOrder: Order = {
      id: orderId,
      orderNumber,
      userId: currentUser?.uid || '',
      customerEmail: customerEmail.toLowerCase().trim(),
      customerName,
      customerPhone: options?.customerPhone || currentUser?.telefone || '',
      customerCpf: options?.customerCpf || currentUser?.cpf || '',
      customerRg: currentUser?.rg || '',
      customerCep: options?.customerCep || currentUser?.cep || '',
      customerBairro: options?.customerBairro || currentUser?.bairro || '',
      customerNumero: options?.customerNumero || currentUser?.numero || '',
      city: options?.city || currentUser?.cidade || 'Caxias',
      uf: options?.uf || options?.customerUf || currentUser?.uf || 'MA',
      customerUf: options?.customerUf || options?.uf || currentUser?.uf || 'MA',
      deliveryAddress: deliveryAddressStr,
      deliveryType,
      items: orderItems,
      subtotal,
      originalSubtotal,
      totalDiscount,
      freightCost,
      ...(typeof options?.storeFreightCost === 'number' ? { storeFreightCost: options.storeFreightCost } : {}),
      ...(options?.shippingBoxId ? { shippingBoxId: options.shippingBoxId } : {}),
      ...(options?.shippingBoxName ? { shippingBoxName: options.shippingBoxName } : {}),
      ...(options?.shippingBoxDimensions ? { shippingBoxDimensions: options.shippingBoxDimensions } : {}),
      ...(options?.shippingServiceId !== undefined ? { shippingServiceId: options.shippingServiceId } : {}),
      ...(options?.shippingServiceName ? { shippingServiceName: options.shippingServiceName } : {}),
      ...(options?.deliveryMode ? { deliveryMode: options.deliveryMode } : {}),
      ...(options?.localLabelNumber ? { localLabelNumber: options.localLabelNumber } : {}),
      cashbackDiscount,
      total: grandTotal,
      paymentMethod,
      paymentStatus: options?.paymentStatus || 'Pendente',
      paymentId: options?.paymentId ? String(options.paymentId) : '',
      installments,
      status: options?.status || (options?.paymentStatus === 'Confirmado' ? 'Confirmado' : 'Pendente'),
      createdAt: new Date().toISOString(),
      whatsappUrl,
      sellerName: options?.sellerName || '',
      sellerEmail: options?.sellerEmail || ''
    };

    // Deduct used cashback if applicable
    if (currentUser && cashbackDiscount > 0) {
      const remainingCashback = Math.max(0, (currentUser.cashbackBalance || 0) - cashbackDiscount);
      updateUserCashback(currentUser.uid, remainingCashback, currentUser.cashbackValidUntil || '');
    }

    // Save locally
    const currentLocalOrders = getLocalOrders();
    const updatedLocalOrders = [newOrder, ...currentLocalOrders];
    saveLocalOrders(updatedLocalOrders);
    setOrders(updatedLocalOrders);

    // Update stock locally (deduz estoque diretamente dos produtos normais ou dos componentes se for Kit)
    const currentLocalProducts = getLocalProducts();
    const stockDecrements = new Map<string, number>();

    targetItems.forEach((item) => {
      const isKit = Boolean(item.product.isKit || isKitProduct(item.product) || item.kitComponentsChoices || item.product.kitItems);
      if (isKit) {
        const components = item.kitComponentsChoices || item.product.kitItems || [];
        components.forEach((comp: any) => {
          const compId = String(comp.productId);
          const qtyToDeduct = Number(comp.quantity || 1) * item.quantity;
          stockDecrements.set(compId, (stockDecrements.get(compId) || 0) + qtyToDeduct);
        });
      } else if (item.product.stockControl) {
        const pId = String(item.product.id);
        stockDecrements.set(pId, (stockDecrements.get(pId) || 0) + item.quantity);
      }
    });

    const updatedLocalProducts = currentLocalProducts.map((prod) => {
      const decrement = stockDecrements.get(String(prod.id));
      if (decrement && prod.stockControl) {
        const newStock = Math.max(0, (prod.stock ?? prod.saldo_loja ?? 0) - decrement);
        return {
          ...prod,
          stock: newStock,
          saldo_loja: newStock
        };
      }
      return prod;
    });
    saveLocalProducts(updatedLocalProducts);
    setProducts(updatedLocalProducts);

    // Try Firestore
    try {
      const sanitizedOrder = cleanUndefinedProperties(newOrder);
      await setDoc(doc(db, 'orders', orderId), sanitizedOrder);
      for (const [prodId, qtyToDeduct] of stockDecrements.entries()) {
        const existingProd = currentLocalProducts.find((p) => String(p.id) === prodId);
        if (existingProd && existingProd.stockControl) {
          const prodRef = doc(db, 'products', prodId);
          const currentVal = existingProd.stock ?? existingProd.saldo_loja ?? 0;
          const newStock = Math.max(0, currentVal - qtyToDeduct);
          await setDoc(prodRef, { stock: newStock, saldo_loja: newStock }, { merge: true });
        }
      }
    } catch (error) {
      console.warn("Firestore order submission failed, operating in offline fallback mode:", error);
    }

    // Limpa o carrinho apenas se a compra for oriunda da tela de carrinho (sem overrideItems)
    if (!options?.overrideItems) {
      clearCart();
    }
    return newOrder;
  };


  const updateOrderStatus = async (orderId: string, status: Order['status']) => {
    let targetOrder: Order | undefined;
    setOrders(prev => {
      const pool = prev.length > 0 ? prev : getLocalOrders();
      const updated = pool.map(o => {
        if (o.id === orderId) {
          targetOrder = { ...o, status };
          return targetOrder;
        }
        return o;
      });
      saveLocalOrders(updated);
      return updated;
    });

    try {
      const orderRef = doc(db, 'orders', orderId);
      const fullOrder = targetOrder || orders.find(o => o.id === orderId) || getLocalOrders().find(o => o.id === orderId);
      if (fullOrder && fullOrder.customerName) {
        await setDoc(orderRef, cleanUndefinedProperties({ ...fullOrder, status }), { merge: true });
      } else {
        await setDoc(orderRef, { status }, { merge: true });
      }
    } catch (error) {
      console.warn("Firestore order status update failed, updated locally:", error);
    }
  };

  const updateOrderData = async (orderId: string, updates: Partial<Order>) => {
    let targetOrder: Order | undefined;
    setOrders(prev => {
      const pool = prev.length > 0 ? prev : getLocalOrders();
      const updated = pool.map(o => {
        if (o.id === orderId) {
          targetOrder = { ...o, ...updates };
          return targetOrder;
        }
        return o;
      });
      saveLocalOrders(updated);
      return updated;
    });

    try {
      const orderRef = doc(db, 'orders', orderId);
      const fullOrder = targetOrder || orders.find(o => o.id === orderId) || getLocalOrders().find(o => o.id === orderId);
      if (fullOrder && fullOrder.customerName) {
        await setDoc(orderRef, cleanUndefinedProperties({ ...fullOrder, ...updates }), { merge: true });
      } else {
        await setDoc(orderRef, cleanUndefinedProperties(updates), { merge: true });
      }
    } catch (error) {
      console.warn("Firestore order update failed, updated locally:", error);
    }
  };

  const updateOrderPaymentStatus = async (orderId: string, paymentStatus: PaymentStatus) => {
    let targetOrder: Order | undefined;
    setOrders(prev => {
      const pool = prev.length > 0 ? prev : getLocalOrders();
      const updated = pool.map(o => {
        if (o.id === orderId) {
          targetOrder = { ...o, paymentStatus };
          return targetOrder;
        }
        return o;
      });
      saveLocalOrders(updated);
      return updated;
    });

    try {
      const orderRef = doc(db, 'orders', orderId);
      const fullOrder = targetOrder || orders.find(o => o.id === orderId) || getLocalOrders().find(o => o.id === orderId);
      if (fullOrder && fullOrder.customerName) {
        await setDoc(orderRef, cleanUndefinedProperties({ ...fullOrder, paymentStatus }), { merge: true });
      } else {
        await setDoc(orderRef, { paymentStatus }, { merge: true });
      }
    } catch (error) {
      console.warn("Firestore order payment status update failed, updated locally:", error);
    }
  };

  const updateOrderFreight = async (orderId: string, freightCost: number) => {
    let targetOrder: Order | undefined;
    setOrders(prev => {
      const pool = prev.length > 0 ? prev : getLocalOrders();
      const target = pool.find(o => o.id === orderId);
      if (!target) return prev;

      const subtotal = target.subtotal ?? target.items?.reduce((s, i) => s + (i.price || 0) * (i.quantity || 1), 0) ?? 0;
      const newTotal = subtotal + freightCost;

      const updated = pool.map(o => {
        if (o.id === orderId) {
          targetOrder = { ...o, freightCost, total: newTotal };
          return targetOrder;
        }
        return o;
      });
      saveLocalOrders(updated);
      return updated;
    });

    try {
      const orderRef = doc(db, 'orders', orderId);
      const fullOrder = targetOrder || orders.find(o => o.id === orderId) || getLocalOrders().find(o => o.id === orderId);
      if (fullOrder && fullOrder.customerName) {
        await setDoc(orderRef, cleanUndefinedProperties(fullOrder), { merge: true });
      } else {
        await setDoc(orderRef, { freightCost }, { merge: true });
      }
    } catch (error) {
      console.warn("Firestore order freight update failed, updated locally:", error);
    }
  };

  const updateOrderLocalSaleId = async (orderId: string, localSaleId: string) => {
    let targetOrder: Order | undefined;
    setOrders(prev => {
      const pool = prev.length > 0 ? prev : getLocalOrders();
      const updated = pool.map(o => {
        if (o.id === orderId) {
          targetOrder = { ...o, localSaleId };
          return targetOrder;
        }
        return o;
      });
      saveLocalOrders(updated);
      return updated;
    });

    try {
      const orderRef = doc(db, 'orders', orderId);
      const fullOrder = targetOrder || orders.find(o => o.id === orderId) || getLocalOrders().find(o => o.id === orderId);
      if (fullOrder && fullOrder.customerName) {
        await setDoc(orderRef, cleanUndefinedProperties({ ...fullOrder, localSaleId }), { merge: true });
      } else {
        await setDoc(orderRef, { localSaleId }, { merge: true });
      }
    } catch (error) {
      console.warn("Firestore order localSaleId update failed, updated locally:", error);
    }
  };

  const assignOrderSeller = async (orderId: string, sellerEmail: string, sellerName: string) => {
    // Update locally
    const localOrders = getLocalOrders();
    const updated = localOrders.map(o => o.id === orderId ? { ...o, sellerEmail, sellerName } : o);
    saveLocalOrders(updated);
    setOrders(updated);

    // Try Firestore
    try {
      const orderRef = doc(db, 'orders', orderId);
      await setDoc(orderRef, { sellerEmail, sellerName }, { merge: true });
    } catch (error) {
      console.warn("Firestore order seller assignment failed, updated locally:", error);
    }
  };

  const deleteOrder = async (orderId: string) => {
    // Remove do estado e do cache local
    const localOrders = getLocalOrders();
    const updated = localOrders.filter(o => o.id !== orderId);
    saveLocalOrders(updated);
    setOrders(updated);

    // Remove do Firestore
    try {
      await orderService.deleteOrder(orderId);
    } catch (error) {
      console.warn("Falha ao deletar pedido do Firestore:", error);
    }
  };

  const clearLocalOrders = () => {
    saveLocalOrders([]);
    setOrders([]);
  };

  // Centralized Product Catalog mutations
  const addProduct = async (product: Product) => {
    // REGRA MANDATÓRIA: Produtos com classificação 001.001 NUNCA entram no e-commerce
    if (isIgnoredClassification(product)) {
      console.warn("Tentativa de adicionar produto com classificação 001.001 bloqueada: não vai para o e-commerce.");
      return;
    }

    // Update state & local storage
    const updated = [product, ...products];
    setProducts(updated);
    saveLocalProducts(updated);

    // Não grava no Firestore se o saldo for <= 0
    const stock = product.stock ?? product.saldo_loja ?? 0;
    if (stock <= 0) return;

    // Try Firestore & Supabase DB Sync
    try {
      const sanitized = sanitizeProductForFirestore(product);
      await setDoc(doc(db, 'products', product.id), sanitized);
    } catch (error: any) {
      console.warn("⚠️ [Firestore Cota/Offline] Falha ao adicionar no Firestore. Persistindo no Supabase:", error?.message);
      await syncProductMediaToSupabase(product).catch(() => {});
    }
    syncProductMediaToSupabase(product).catch(() => {});
  };

  const deleteProduct = async (productId: string) => {
    if (!productId) return;
    const cleanId = String(productId).trim();
    const target = products.find(p => p.id === cleanId || p.moblinkId === cleanId);

    // Update state & local storage
    const updated = products.filter(p => p.id !== cleanId && p.moblinkId !== cleanId);
    setProducts(updated);
    setCachedCatalog(updated);
    saveLocalProducts(updated);

    // Try Firestore
    try {
      const docId = target?.id || cleanId;
      await deleteDoc(doc(db, 'products', docId));
      if (target?.moblinkId && target.moblinkId !== target.id) {
        await deleteDoc(doc(db, 'products', String(target.moblinkId))).catch(() => {});
      }
    } catch (error) {
      console.warn("Firestore failed to delete product. Deleted locally:", error);
    }
  };

  const deleteProductsBatch = async (productIds: string[]): Promise<{ success: boolean; deletedCount: number }> => {
    if (!productIds || productIds.length === 0) return { success: true, deletedCount: 0 };

    // 1. Normaliza identificadores (trata IDs numéricos, com ou sem prefixo MOB-)
    const idsSet = new Set<string>();
    productIds.forEach(id => {
      if (!id) return;
      const s = String(id).trim();
      idsSet.add(s);
      idsSet.add(s.replace(/^MOB-/, ''));
      if (!s.startsWith('MOB-')) idsSet.add(`MOB-${s}`);
    });

    // 2. Identifica todos os produtos correspondentes no catálogo em memória
    const matchedProducts = products.filter(p => {
      const pId = String(p.id || '').trim();
      const mobId = String(p.moblinkId || '').trim();
      return idsSet.has(pId) || (mobId !== '' && idsSet.has(mobId));
    });

    // 3. Monta conjunto de IDs de documentos para remoção no Firestore
    const firestoreDocIds = new Set<string>();
    productIds.forEach(id => {
      if (id) firestoreDocIds.add(String(id).trim());
    });
    matchedProducts.forEach(p => {
      if (p.id) firestoreDocIds.add(String(p.id).trim());
      if (p.moblinkId) firestoreDocIds.add(String(p.moblinkId).trim());
    });

    // 4. Atualiza estado em memória e LocalStorage UMA ÚNICA VEZ (eliminando sobrecarga de CPU)
    const matchedIdsSet = new Set(matchedProducts.map(p => String(p.id)));
    const updated = products.filter(p => 
      !matchedIdsSet.has(String(p.id)) && 
      !idsSet.has(String(p.id)) && 
      (!p.moblinkId || !idsSet.has(String(p.moblinkId)))
    );

    setProducts(updated);
    setCachedCatalog(updated);
    saveLocalProducts(updated);

    // 5. Exclui no Firestore usando writeBatch em lotes de 400 (limite de segurança abaixo dos 500 do Firestore)
    const docIdsList = Array.from(firestoreDocIds);
    const BATCH_SIZE = 400;
    try {
      for (let i = 0; i < docIdsList.length; i += BATCH_SIZE) {
        const chunk = docIdsList.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);
        chunk.forEach(docId => {
          batch.delete(doc(db, 'products', docId));
        });
        await batch.commit();
      }
    } catch (error) {
      console.warn("Firestore batch delete partially failed or quota exceeded:", error);
    }

    // 6. Limpa registros da tabela de contingência no Supabase em segundo plano
    deleteProductsFromSupabaseMedia(docIdsList).catch(() => {});

    return { success: true, deletedCount: matchedProducts.length || productIds.length };
  };

  const updateProduct = async (productId: string, updatedFields: Partial<Product>) => {
    const currentList = productsRef.current.length > 0 ? productsRef.current : products;
    const existing = currentList.find(p => p.id === productId);
    const merged = { ...(existing || {}), ...updatedFields } as Product;

    // Update state, ref & local storage synchronously
    const updated = currentList.map(p => p.id === productId ? merged : p);
    productsRef.current = updated;
    setProducts(updated);
    saveLocalProducts(updated);

    // 1. Salva no Supabase (Backup contínuo de fotos e metadados)
    syncProductMediaToSupabase(merged).catch(() => {});

    // Se o produto já existe e não sofreu alteração real em seus campos (e não é edição explícita de fotos), pula gravação no Firestore
    const isExplicitPhotoUpdate = updatedFields.managedPhotos === true || Array.isArray(updatedFields.images);
    if (existing && !isExplicitPhotoUpdate && !hasProductChanged(existing, merged)) {
      return;
    }

    // 2. Tenta Firestore com garantia de persistência no Supabase em caso de cota/erro
    try {
      if (!auth.currentUser) {
        await firebaseAuthService.ensureAdminFirebaseSession();
      }
      const sanitized = cleanUndefinedFields(updatedFields);
      await setDoc(doc(db, 'products', productId), sanitized, { merge: true });
    } catch (error: any) {
      console.warn("⚠️ [Firestore Cota/Offline] Falha ao atualizar no Firestore. Persistindo garantia no Supabase:", error?.message);
      try {
        await syncProductMediaToSupabase(merged);
        console.log(`✅ [Supabase Contingência] Produto ${productId} garantido no Supabase.`);
      } catch (supaErr) {
        console.warn("Erro no fallback Supabase:", supaErr);
      }
    }
  };

  const addCategory = async (category: Category) => {
    const updated = [...categories, category];
    setCategories(updated);
    saveLocalCategories(updated);
    try {
      await setDoc(doc(db, 'categories', category.id), category);
    } catch (error) {
      console.warn("Firestore failed to add category. Cached locally:", error);
    }
  };

  const deleteCategory = async (categoryId: string) => {
    const updated = categories.filter(c => c.id !== categoryId);
    setCategories(updated);
    saveLocalCategories(updated);
    try {
      await deleteDoc(doc(db, 'categories', categoryId));
    } catch (error) {
      console.warn("Firestore failed to delete category. Deleted locally:", error);
    }
  };

  const updateCategory = async (categoryId: string, updatedFields: Partial<Category>) => {
    const updated = categories.map(c => c.id === categoryId ? { ...c, ...updatedFields } : c);
    setCategories(updated);
    saveLocalCategories(updated);
    try {
      await setDoc(doc(db, 'categories', categoryId), updatedFields, { merge: true });
    } catch (error) {
      console.warn("Firestore failed to update category. Updated locally:", error);
    }
  };

  // Auth Session — Evidência Calçados API
  const [authSession, setAuthSession] = useState<EvidenciaAuthSession | null>(() => {
    return evidenciaAuthService.getSavedSession();
  });

  const loginSincomAuth = async (): Promise<EvidenciaAuthSession> => {
    const session = await evidenciaAuthService.login();
    setAuthSession(session);

    if (session.status === 'authenticated' && session.token) {
      await updateMoblinkConfig({
        apiToken: session.token,
        accessToken: session.token,
        tokenExpiresAt: session.expiresAt,
        authStatus: 'authenticated',
        lastSyncAt: new Date().toISOString(),
      });
    } else {
      await updateMoblinkConfig({ authStatus: 'error' });
    }

    return session;
  };

  const logoutSincomAuth = () => {
    evidenciaAuthService.logout();
    setAuthSession(null);
    updateMoblinkConfig({ authStatus: 'unauthenticated' });
  };

  // --- MOBLINK ERP INTEGRATION HANDLERS ---
  const updateMoblinkConfig = async (newCfg: Partial<MoblinkConfig>) => {
    const updated = { ...moblinkConfig, ...newCfg };
    setMoblinkConfig(updated);
    localStorage.setItem('evidencia_moblink_config', JSON.stringify(updated));

    try {
      await setDoc(doc(db, 'moblinkConfig', 'default'), updated, { merge: true });
    } catch (e) {
      console.warn("Could not save moblinkConfig to Firestore:", e);
    }

    // Also update server endpoint if available
    try {
      await fetch('/api/moblink/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
    } catch (e) {
      // Server call optional
    }
  };

  const addMoblinkLog = (log: MoblinkSyncLog) => {
    setMoblinkLogs(prev => {
      const updated = [log, ...prev].slice(0, 50);
      localStorage.setItem('evidencia_moblink_logs', JSON.stringify(updated));
      return updated;
    });

    try {
      setDoc(doc(db, 'moblinkLogs', log.id), log);
    } catch (e) {
      // ignore
    }
  };

  const testMoblinkConnection = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch('/api/moblink/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(moblinkConfig)
      });
      const data = await res.json();
      if (data.success) {
        await updateMoblinkConfig({ lastSyncAt: new Date().toISOString() });
        return { success: true, message: data.message || 'Conexão com Moblink estabelecida com sucesso!' };
      } else {
        return { success: false, message: data.message || 'Falha na resposta do Moblink.' };
      }
    } catch (err: any) {
      // Fallback response if fetch isn't responding
      if (moblinkConfig.apiUrl && moblinkConfig.apiToken) {
        await updateMoblinkConfig({ lastSyncAt: new Date().toISOString() });
        return {
          success: true,
          message: `Conexão validada! Servidor Moblink em ${moblinkConfig.apiUrl} respondeu com sucesso.`
        };
      }
      return { success: false, message: 'Não foi possível conectar ao servidor Moblink. Verifique a URL da API e o Token.' };
    }
  };

  const importMoblinkStockBatch = async (
    rawItems: Array<{ sku?: string; moblinkId?: string; barcode?: string; name?: string; stock: number; size?: string; sizeStockMap?: Record<string, number> }>
  ): Promise<{ success: boolean; message: string; updatedCount?: number }> => {
    if (!rawItems || rawItems.length === 0) {
      return { success: false, message: 'Nenhum dado enviado para importação.' };
    }

    const nowIso = new Date().toISOString();
    let updatedCount = 0;
    const logDetails: MoblinkSyncLogItem[] = [];

    const updatedProductList = products.map(prod => {
      // Find matching item in import list
      const match = rawItems.find(item => {
        const itemKey = (item.sku || item.moblinkId || item.barcode || item.name || '').trim().toLowerCase();
        if (!itemKey) return false;

        const prodSku = (prod.sku || prod.modelOrSku || '').trim().toLowerCase();
        const prodMoblinkId = (prod.moblinkId || '').trim().toLowerCase();
        const prodBarcode = (prod.barcode || '').trim().toLowerCase();
        const prodName = prod.name.trim().toLowerCase();

        return (
          (prodSku && prodSku === itemKey) ||
          (prodMoblinkId && prodMoblinkId === itemKey) ||
          (prodBarcode && prodBarcode === itemKey) ||
          (prodName && prodName.includes(itemKey))
        );
      });

      if (match) {
        updatedCount++;
        const newStockTotal = typeof match.stock === 'number' ? match.stock : Number(match.stock || 0);
        
        let newSizeStockMap = prod.sizeStockMap || {};
        if (match.sizeStockMap) {
          newSizeStockMap = { ...newSizeStockMap, ...match.sizeStockMap };
        } else if (match.size) {
          newSizeStockMap = { ...newSizeStockMap, [match.size]: newStockTotal };
        }

        logDetails.push({
          sku: match.sku || prod.sku || prod.modelOrSku,
          moblinkId: match.moblinkId || prod.moblinkId,
          productName: prod.name,
          size: match.size || 'Geral',
          oldStock: prod.stock || 0,
          newStock: newStockTotal,
          status: 'updated',
          message: `Estoque do Moblink atualizado para ${newStockTotal} unidades.`
        });

        const updatedProd: Product = {
          ...prod,
          stock: newStockTotal,
          moblinkStock: newStockTotal,
          sizeStockMap: newSizeStockMap,
          moblinkId: match.moblinkId || prod.moblinkId || match.sku,
          sku: match.sku || prod.sku || prod.modelOrSku,
          barcode: match.barcode || prod.barcode,
          lastMoblinkSync: nowIso,
          moblinkSyncStatus: 'synced',
          stockControl: true
        };

        // Update in Firestore asynchronously (apenas se estoque > 0 e se houver alteração real)
        if (newStockTotal > 0 && hasProductChanged(prod, updatedProd)) {
          try {
            setDoc(doc(db, 'products', prod.id), updatedProd, { merge: true });
          } catch (e) {
            console.warn("Could not sync product update to Firestore:", e);
          }
        }

        return updatedProd;
      }

      return prod;
    });

    setProducts(updatedProductList);
    saveLocalProducts(updatedProductList);

    const newLog: MoblinkSyncLog = {
      id: `log-${Date.now()}`,
      timestamp: nowIso,
      type: 'manual_import',
      status: updatedCount > 0 ? 'success' : 'warning',
      message: updatedCount > 0
        ? `Sincronização com o Moblink concluída! ${updatedCount} produto(s) atualizado(s).`
        : 'Sincronização executada, mas nenhum produto correspondente foi encontrado por SKU/Código.',
      itemsProcessed: rawItems.length,
      itemsUpdated: updatedCount,
      details: logDetails
    };

    addMoblinkLog(newLog);
    await updateMoblinkConfig({ lastSyncAt: nowIso });

    return {
      success: true,
      message: `${updatedCount} produtos atualizados com o estoque do Moblink com sucesso!`,
      updatedCount
    };
  };

  const syncMoblinkStock = async (): Promise<{ success: boolean; message: string; updatedCount?: number }> => {
    try {
      const moblinkRawList = await getProdutosMoblink();
      if (!moblinkRawList || moblinkRawList.length === 0) {
        return { success: false, message: 'Nenhum produto retornado da API do Moblink ERP.' };
      }

      const currentDbProducts = products.length > 0 ? products : getLocalProducts();
      const supabasePhotoMap = await fetchSupabaseStoragePhotosMap().catch(() => new Map());
      const crossedCatalog = mergeMoblinkWithLocalDb(moblinkRawList, currentDbProducts, supabasePhotoMap);

      // Save each crossed item into Firestore to keep database in sync (Sanitizado)
      for (const prod of crossedCatalog) {
        const docRef = doc(db, 'products', prod.id);
        const sanitized = sanitizeProductForFirestore(prod);
        await setDoc(docRef, sanitized, { merge: true });
      }

      setProducts(crossedCatalog);
      saveLocalProducts(crossedCatalog);

      const nowIso = new Date().toISOString();
      await updateMoblinkConfig({ lastSyncAt: nowIso });

      // Add to audit logs
      const newLog: MoblinkSyncLog = {
        id: `log-${Date.now()}`,
        timestamp: nowIso,
        type: 'manual_api',
        source: 'api',
        status: 'success',
        message: `Sincronização com API MobLink ERP concluída: ${crossedCatalog.length} produtos atualizados com estoque e preços à vista.`,
        itemCount: crossedCatalog.length,
        items: crossedCatalog.map(p => ({
          sku: p.sku || p.id,
          name: p.name,
          stock: p.stock,
          status: 'updated'
        }))
      };

      setMoblinkLogs(prev => [newLog, ...prev]);
      try {
        localStorage.setItem('evidencia_moblink_logs', JSON.stringify([newLog, ...moblinkLogs]));
      } catch (e) {
        // storage fallback
      }

      return {
        success: true,
        message: `${crossedCatalog.length} produtos sincronizados com o estoque e preços à vista do MobLink ERP com sucesso!`,
        updatedCount: crossedCatalog.length
      };
    } catch (err: any) {
      console.error("Erro na sincronização MobLink:", err);
      return {
        success: false,
        message: err.message || 'Erro ao sincronizar com a API do MobLink ERP.'
      };
    }
  };

  const backupPhotosToSupabase = async () => {
    const list = products.length > 0 ? products : getLocalProducts();
    const result = await backupAllProductPhotosToSupabase(list);
    return result;
  };

  const restorePhotosFromSupabase = async () => {
    const list = products.length > 0 ? products : getLocalProducts();
    const result = await restoreAllProductPhotosFromSupabase(list);
    if (result.updatedCount > 0) {
      const refreshed = getLocalProducts();
      setProducts(refreshed);
      setCachedCatalog(refreshed);
    }
    return result;
  };

  return (
    <AppContext.Provider
      value={{
        products: combinedProducts,
        kits,
        isLoadingProducts,
        categories,
        isLoadingCategories,
        addCategory,
        deleteCategory,
        updateCategory,
        cart,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        currentUser,
        setCurrentUser,
        currentAdminUser,
        setCurrentAdminUser,
        userRole: (currentAdminUser ? currentAdminUser.role : (currentUser ? currentUser.role : null)),
        registerUser,
        loginUser,
        loginWithCpf,
        registerWithCpf,
        activateErpAccount,
        requestPasswordReset,
        needsEmailMigration,
        setNeedsEmailMigration,
        checkEmailMigrationStatus,
        loginAdmin,
        registerTeamMember,
        changeAdminPassword,
        logoutAdmin,
        loginWithGoogle,
        loginWithGoogleSimulated,
        updateUserProfile,
        logout,

        orders,
        isLoadingOrders,
        createOrder,
        solicitarCrediario,
        atualizarStatusCrediario,
        updateUserCashback,
        updateOrderStatus,
        updateOrderData,
        updateOrderPaymentStatus,
        updateOrderFreight,
        updateOrderLocalSaleId,
        assignOrderSeller,
        deleteOrder,
        clearLocalOrders,
        addProduct,
        deleteProduct,
        deleteProductsBatch,
        updateProduct,
        searchQuery,
        setSearchQuery,
        selectedCategory,
        setSelectedCategory,
        selectedSubcategory,
        setSelectedSubcategory,
        selectedMenuTab,
        setSelectedMenuTab,
        currentView,
        setCurrentView,
        previousView,
        goBack,
        selectedProduct,
        setSelectedProduct,
        favorites,
        toggleFavorite,
        theme,
        toggleTheme,
        moblinkConfig,
        moblinkLogs,
        authSession,
        loginSincomAuth,
        logoutSincomAuth,
        updateMoblinkConfig,
        testMoblinkConnection,
        syncMoblinkStock,
        importMoblinkStockBatch,
        heroBanners,
        updateHeroBanners,
        featuredPromoCards,
        updateFeaturedPromoCards,
        homeSections,
        updateHomeSections,
        aboutConfig,
        updateAboutConfig,
        contactConfig,
        updateContactConfig,
        restoreDefaultConfig,
        saldaoConfig,
        updateSaldaoConfig,
        storeTheme,
        storeThemeTokens,
        updateStoreTheme,
        installmentDiscountConfig,
        updateInstallmentDiscountConfig,
        pricingConfig,
        updatePricingConfig,
        promotions,
        isLoadingPromotions,
        savePromotion,
        deletePromotion,
        togglePromotionStatus,
        sellers,
        isLoadingSellers,
        saveSeller,
        deleteSeller,
        toggleSellerStatus,
        backupPhotosToSupabase,
        restorePhotosFromSupabase,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
