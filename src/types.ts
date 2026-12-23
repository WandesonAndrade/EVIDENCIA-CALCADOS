export interface GradeProduto {
  id: number | string;
  descricao: string;
  descr_linha: string;
  descr_coluna: string;
}

export interface ProdutoGradeVariacao {
  id?: string;
  tamanho: string;
  cor: string;
  saldo_loja: number;
  cod_barras?: string;
  pos_grade?: string;
}

export interface ProdutoGradesResult {
  id_produto: string;
  hasGrade: boolean;
  descr_linha?: string;
  descr_coluna?: string;
  tamanhos: string[];
  cores: string[];
  variacoes: ProdutoGradeVariacao[];
}

export interface MoblinkPrecoTabela {
  nome_tab_preco?: string;  // Ex: "A VISTA", "CREDIARIO", "CARTAO"
  tabela?: string;
  tipo?: string;
  nome?: string;
  preco?: number;
  valor?: number;
  preco_venda?: number;
  price?: number;
}

export interface MoblinkProduto {
  id: number | string;
  moblinkId?: string;
  descricao: string;
  descr_compl?: string;
  nome?: string;
  name?: string;
  sku?: string;
  compl_descr?: string;
  descricao_completa?: string;
  /** Código de classificação da categoria no ERP (ex: "002.004") */
  classificacao?: string | number;
  preco_venda: number;
  /** Preço promocional (quando houver) */
  preco_promocao?: number;
  preco_venda_fracao?: number;
  preco_vista?: number;
  precoVista?: number;
  preco_cartao?: number;
  precoCartao?: number;
  precos?: MoblinkPrecoTabela[];
  saldo_loja?: number;
  saldos_lojas?: any[];
  foto_uri?: string;
  id_grade?: number | string;
  tamanhos?: (number | string)[];
  categoria?: string;
  category?: string;
  subcategoria?: string;
  subcategory?: string;
  nome_grupo?: string;
  nome_subgrupo?: string;
  id_grupo?: string | number;
  id_subgrupo?: string | number;
  id_pai?: string | number;
  barcode?: string;
  referencia?: string;
  referenceCode?: string;
  marca?: string;
  brand?: string;
  material?: string;
  cor?: string;
  genero?: string;
  gender?: string;
  hasGrade?: boolean;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  price: number;
  promoPrice?: number | null;
  precoVista?: number;
  precoCartao?: number;
  preco_cartao?: number;
  priceManualOverride?: {
    vista?: boolean;
    cartao?: boolean;
  };
  precoCrediario?: number;
  preco_crediario?: number;
  originalPrice?: number;
  createdAt?: string;
  updatedAt?: string;
  onSale?: boolean;
  category: string;
  subcategory?: string;
  nome_grupo?: string;
  nome_subgrupo?: string;
  id_grupo?: string | number;
  id_subgrupo?: string | number;
  id_pai?: string | number;
  images: string[];
  managedPhotos?: boolean;
  sizes: (number | string)[];
  crediarioProprio: boolean;
  visible: boolean;
  hasGrade?: boolean;
  stockControl: boolean;
  stock: number;
  newArrival?: boolean;
  productType?: 'calçados' | 'roupas' | 'acessórios' | 'perfumes' | 'eletrônicos' | 'geral';
  brand?: string;
  gender?: string;
  material?: string;
  color?: string;
  colorImageMap?: Record<string, string>;
  colorImages?: Record<string, string[]>;
  modelOrSku?: string;
  referencia?: string;
  warrantyOrVolume?: string;
  customAttributes?: { label: string; value: string }[];
  // Moblink ERP specific properties
  foto_uri?: string;
  descricao?: string;
  compl_descr?: string;
  descricao_completa?: string;
  /** Código de classificação do ERP (ex: "002.004") */
  classificacao?: string | number;
  preco_venda?: number;
  preco_venda_fracao?: number;
  preco_vista?: number;
  /** Preço promocional vindo do ERP */
  preco_promocao?: number;
  saldo_loja?: number;
  saldos_lojas?: any;
  id_grade?: number | string;
  gradeId?: number | string;
  grade?: GradeProduto;
  // Moblink ERP Integration fields
  moblinkId?: string;
  sku?: string;
  barcode?: string;
  sizeStockMap?: Record<string, number>;
  stockBySize?: Record<string, number>;
  moblinkStock?: number;
  lastMoblinkSync?: string;
  moblinkSyncStatus?: 'synced' | 'pending' | 'error' | 'not_linked';
  modelCode?: string;
  referenceCode?: string;
  cor?: string;
  isSaldao?: boolean;
  shippingBoxId?: string;
  isKit?: boolean;
  kitItems?: KitItemComponent[];
  kitPricingMode?: 'sum_with_discount' | 'item_discounts' | 'fixed_price';
  kitTotalDiscountPercent?: number;
  kitOriginalTotal?: number;
}

export interface SaldaoConfig {
  enabled: boolean;
  maxStock: number;
  discountPercent: number;          // Desconto padrão / geral
  discountPercentVista?: number;    // Desconto % À Vista (PIX / Dinheiro)
  discountPercentPrazo?: number;    // Desconto % A Prazo (Cartão / Crediário)
  bannerText?: string;
  tagLabel?: string;          // Nome personalizado da tag (Ex: "SALDÃO", "LIQUIDAÇÃO", "OUTLET")
  tagColor?: string;          // Cor primária / início do gradiente da tag (Ex: "#FF4500")
  tagColorEnd?: string;       // Cor secundária / fim do gradiente da tag (Ex: "#FFA000")
  tagTextColor?: string;      // Cor do texto da tag (Ex: "#FFFFFF")
  tagBgPreset?: string;       // ID do preset de cor selecionado
  updatedAt?: string;
}

export interface PromoCampaign {
  id: string;
  title: string;
  description?: string;
  bannerUrl?: string;                // Imagem de capa / banner da campanha (opcional)
  startDate: string; // Formato YYYY-MM-DD ou YYYY-MM-DDTHH:mm
  endDate: string;   // Formato YYYY-MM-DD ou YYYY-MM-DDTHH:mm
  discountType: 'percentage' | 'fixed';
  discountValue: number;             // Valor padrão / fallback
  discountValueVista?: number;       // Valor de desconto À Vista (% ou R$)
  discountValuePrazo?: number;       // Valor de desconto A Prazo (% ou R$)
  maxStock?: number;                 // Estoque Máximo / Saldo de estoque para entrar na promoção (opcional, como no Saldão)
  tagLabel?: string;                 // Nome personalizado da tag no card (ex: "OFERTA", "BLACK WEEK", "PROMO")
  headerLabel?: string;              // Rótulo renomeável para cabeçalhos e páginas (ex: "Semana do Consumidor")
  tagColor?: string;                 // Cor primária / início do gradiente da tag
  tagColorEnd?: string;              // Cor secundária / fim do gradiente da tag
  tagTextColor?: string;             // Cor do texto da tag
  tagBgPreset?: string;              // ID do preset de cor selecionado
  productIds: string[];
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface KitItemComponent {
  productId: string;
  productName?: string;
  productImage?: string;
  quantity: number;
  selectedSize?: string | number; // Tamanho fixo selecionado pelo admin
  allowCustomerSize?: boolean;    // Se true, o cliente pode selecionar o tamanho na vitrine
  customerSelectedSize?: string | number; // Tamanho escolhido pelo cliente ao comprar
  unitPrice?: number;            // Preço original do produto
  itemDiscountPercent?: number;  // Desconto individual no item (%)
  itemPrice?: number;            // Preço final do item após desconto individual
}

export interface KitProduct {
  id: string;
  name: string;
  description: string;
  images: string[];
  items: KitItemComponent[];
  pricingMode: 'sum_with_discount' | 'item_discounts' | 'fixed_price';
  totalDiscountPercent?: number;  // Desconto geral sobre a soma (%)
  originalTotal?: number;         // Soma dos preços normais
  price: number;                  // Preço final de venda do Kit
  category?: string;
  subcategory?: string;
  visible: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface EvidenciaAuthSession {
  token: string;
  expiresAt?: string;
  authenticatedAt?: string;
  status: 'authenticated' | 'unauthenticated' | 'error';
  message?: string;
}

/** @deprecated Use EvidenciaAuthSession */
export type SincomAuthSession = EvidenciaAuthSession;

export interface MoblinkConfig {
  id: string;
  enabled: boolean;
  apiUrl: string;
  apiToken: string;
  apiUser?: string;
  apiPassword?: string;
  accessToken?: string;
  tokenExpiresAt?: string;
  authStatus?: 'authenticated' | 'unauthenticated' | 'error';
  empresaId: string;
  filialId: string;
  webhookSecret: string;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  lastSyncAt?: string;
  stockMatchKey: 'sku' | 'moblinkId' | 'barcode' | 'name';
  autoCreateMissingProducts?: boolean;
}

export interface MoblinkSyncLogItem {
  sku?: string;
  moblinkId?: string;
  productName?: string;
  size?: string;
  oldStock?: number;
  newStock?: number;
  status: 'updated' | 'created' | 'not_found' | 'error';
  message?: string;
}

export type ViewMode = 'home' | 'cart' | 'checkout' | 'admin' | 'admin-login' | 'login' | 'orders' | 'product-detail' | 'portfolio-case' | 'category-page' | 'about' | 'support' | 'favorites' | 'meu-crediario' | 'meus-dados' | 'bio-links';

export interface MoblinkSyncLog {
  id: string;
  timestamp: string;
  type: 'webhook' | 'manual_api' | 'manual_import' | 'cron';
  source?: string;
  status: 'success' | 'warning' | 'error';
  message: string;
  itemsProcessed?: number;
  itemsUpdated?: number;
  itemCount?: number;
  items?: any[];
  details?: MoblinkSyncLogItem[];
}

export interface CartItem {
  product: Product;
  selectedSize: number | string;
  quantity: number;
  kitComponentsChoices?: Array<{
    productId: string;
    productName?: string;
    selectedSize?: string | number;
    quantity?: number;
    image?: string;
  }>;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  selectedSize: number | string;
  image: string;
  originalPrice?: number;
  isKit?: boolean;
  kitComponents?: Array<{
    productId: string;
    productName: string;
    quantity: number;
    selectedSize?: string | number;
    image?: string;
  }>;
}

export type OrderStatus = 'Pendente' | 'Confirmado' | 'Em Preparação' | 'Em Trânsito' | 'Entregue' | 'Cancelado';

export type PaymentStatus = 'Pendente' | 'Confirmado' | 'Em Análise' | 'Recusado';

export interface Order {
  id: string;
  orderNumber?: string;
  userId?: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  customerCpf?: string;
  customerRg?: string;
  customerCep?: string;
  customerBairro?: string;
  customerNumero?: string;
  customerComplemento?: string;
  city?: string;
  uf?: string;
  customerUf?: string;
  deliveryAddress?: string;
  deliveryType?: 'Entrega no Endereço' | 'Entrega em Caxias-MA' | 'Entrega para Outras Cidades' | 'Retirada na Loja';
  items: OrderItem[];
  subtotal?: number;
  originalSubtotal?: number;
  totalDiscount?: number;
  freightCost?: number;
  storeFreightCost?: number;
  shippingBoxId?: string;
  shippingBoxName?: string;
  shippingBoxDimensions?: {
    height: number;
    width: number;
    length: number;
    weight: number;
  };
  shippingServiceId?: string | number;
  shippingServiceName?: string;
  cashbackDiscount?: number;
  total: number;
  paymentMethod?: 'Pix' | 'Cartão de Crédito' | 'Cartão de Débito' | 'Crediário da Loja';
  paymentStatus?: PaymentStatus;
  paymentId?: string | number;
  installments?: number;
  status: OrderStatus;
  createdAt: string;
  whatsappUrl: string;
  sellerEmail?: string;
  sellerName?: string;
  localSaleId?: string;
  deliveryMode?: 'LOCAL' | 'MELHOR_ENVIO' | 'PICKUP';
  localLabelNumber?: string;
  localCourierName?: string;
  localDeliveryNotes?: string;
  deliveredAt?: string;
  melhorEnvioId?: string;
  trackingCode?: string;
  labelUrl?: string;
  labelStatus?: 'gerada' | 'impressa' | 'cancelada' | 'pendente' | 'postado' | 'em_transito' | 'entregue' | 'liberada';
  trackingEvents?: Array<{
    status: string;
    description: string;
    location?: string;
    createdAt: string;
  }>;
  metricDivergence?: {
    originalPrice: number;
    difference: number;
    finalPrice: number;
    originalWeight?: number;
    measuredWeight?: number;
    occurredAt: string;
  };
  lastTrackingCheck?: string;
}

export type UserRole = 'admin' | 'seller' | 'customer';

export interface Seller {
  id: string;
  name: string;
  code?: string;
  cpf?: string;
  phone?: string;
  email?: string;
  active: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Subcategory {
  id: string;
  name: string;
  subCode?: string;
  parentId?: string;
  id_subgrupo?: string | number;
  id_pai?: string | number;
  description?: string;
  visible?: boolean;
  active?: boolean;
}

export interface Category {
  id: string;
  code?: string;
  name: string;
  description?: string;
  subcategories?: Subcategory[];
  id_grupo?: string | number;
  createdAt?: string;
  updatedAt?: string;
  active?: boolean;
  visible?: boolean;
}

export type CrediarioStatus = 'NaoSolicitado' | 'EmAnalise' | 'Aprovado' | 'Rejeitado';

export interface SavedAddress {
  id: string;
  label?: string; // Ex: 'Casa', 'Trabalho', 'Endereço 2'
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep?: string;
  complemento?: string;
  formattedAddress?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
  photoURL?: string;
  rg?: string;
  cpf?: string;
  nomePai?: string;
  nomeMae?: string;
  dataNascimento?: string;
  naturalidade?: string;
  endereco?: string;
  formattedAddress?: string;
  telefone?: string;
  cep?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  complemento?: string;
  pontoReferencia?: string;
  savedAddresses?: SavedAddress[];
  // Professional & Emergency Contacts for Store Credit
  profissao?: string;
  rendaMensal?: string;
  referenciaPessoal?: string;
  // Crediário Status & MobLink ERP fields
  solicitarCrediario?: boolean;
  crediarioStatus?: CrediarioStatus;
  crediarioSolicitadoEm?: string;
  crediarioAnalisadoEm?: string;
  crediarioMotivoRejeicao?: string;
  moblinkId?: string;
  isErpCustomer?: boolean;
  sit_cred?: string;
  limite_cred?: number;
  valor_vencido?: number;
  valor_vencer?: number;
  // CRM, Intent Tags & Cashback fields
  isProfileComplete?: boolean;
  cartItemsCount?: number;
  favoriteItemsCount?: number;
  favoriteIds?: string[];
  favorites?: string[];
  cartItems?: Array<{ productId: string; name: string; price: number; selectedSize: number | string; quantity: number }>;
  cart?: Array<{ productId: string; name: string; price: number; selectedSize: number | string; quantity: number }>;
  cashbackBalance?: number;
  cashbackValidUntil?: string;
  requiresPasswordChange?: boolean;
  tempPassword?: string;
  isSeller?: boolean;
  isAuthorizedCollaborator?: boolean;
  emailReal?: string;
  temEmailVinculado?: boolean;
  googleEmail?: string;
}


export interface HeroBanner {
  id: string;
  badge: string;
  title: string;
  description: string;
  image: string;
  buttonText: string;
  tabKey: string;
  active: boolean;
  secondaryButtonText?: string;
  secondaryTabKey?: string;
  hideLeftOverlay?: boolean;
  hideContentOverlay?: boolean;
}

export interface HomeSectionConfig {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface AboutConfig {
  title: string;
  subtitle: string;
  description: string;
  highlightImage: string;
  badgeText: string;
  stats?: { label: string; value: string }[];
}

export interface ContactConfig {
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  promoBannerText: string;
  isPromoBannerActive: boolean;
}

export interface FeaturedPromoCard {
  id: string; // 'card-1' | 'card-2' | 'card-3'
  badge: string; // Ex: 'COLEÇÃO 2026', 'CREDIÁRIO PRÓPRIO', 'TUDO PARA VOCÊ'
  title: string; // Ex: 'CALÇADOS', 'MEU CREDIÁRIO', 'BOLSAS & ACESSÓRIOS'
  subtitle?: string; // Ex: 'Consulte seus calçados, faturas e pague parcelas no Pix com baixa instantânea.'
  highlightCondition?: string; // Ex: 'COM CUPONS DE ATÉ', 'COM ATÉ'
  discountHighlight?: string; // Ex: '40% OFF', '50% OFF'
  buttonText: string; // Ex: 'VER OFERTAS', 'ACESSAR CREDIÁRIO'
  buttonLink: string; // Ex: 'categoria:NOVIDADES', 'meu-crediario', 'categoria:ACESSÓRIOS'
  footnote?: string; // Ex: '*IMAGEM MERAMENTE ILUSTRATIVA', '*CONSULTA RÁPIDA POR CPF'
  image: string; // URL da imagem do lado direito
  cardType?: 'standard' | 'crediario'; // 'standard' ou 'crediario'
  badgeTopRight?: string; // Ex: '100% ONLINE'
  active: boolean;
}

export interface StoreConfig {
  heroBanners: HeroBanner[];
  featuredPromoCards?: FeaturedPromoCard[];
  homeSections: HomeSectionConfig[];
  aboutConfig: AboutConfig;
  contactConfig: ContactConfig;
}

export interface PricingConfig {
  vistaDiscountPercent: number;
  cartaoDiscountPercent: number;
  maxInstallments?: number;
  updatedAt?: string;
}

export interface ICreditEvaluation {
  id: string;
  userId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerCpf?: string;
  customerRg?: string;
  income?: string;
  profession?: string;
  referenceContact?: string;
  requestedLimit?: number;
  approvedLimit?: number;
  status: 'Pendente' | 'Aprovado' | 'Rejeitado';
  notes?: string;
  createdAt: string;
  analyzedAt?: string;
  analyzedBy?: string;
}

export interface ICreditOrder {
  id: string;
  userId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerCpf?: string;
  items: OrderItem[];
  totalAmount: number;
  subtotal?: number;
  freightCost?: number;
  installmentsRequested?: number;
  deliveryType?: string;
  deliveryAddress?: string;
  status: 'Pendente' | 'Aprovado' | 'Rejeitado';
  adminNotes?: string;
  createdAt: string;
  analyzedAt?: string;
  analyzedBy?: string;
}

export type StoreThemeId = 'default' | 'outubro-rosa' | 'black-friday';

export interface StoreThemeConfig {
  activeTheme: StoreThemeId;
  updatedAt: string;
}

export interface ThemeDefinition {
  id: StoreThemeId;
  name: string;
  badge: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  previewBg: string;
}

export const AVAILABLE_STORE_THEMES: ThemeDefinition[] = [
  {
    id: 'default',
    name: 'Tema Padrão (Azul Evidência)',
    badge: 'Identidade Clássica',
    description: 'Visual oficial da loja com azul marinho profundo (#001736 / #002554), azul ciano neon (#0071E3) e acabamento elegante.',
    primaryColor: '#002554',
    secondaryColor: '#0071E3',
    accentColor: '#FF7A00',
    previewBg: 'linear-gradient(135deg, #001838 0%, #00244F 50%, #0052A3 100%)',
  },
  {
    id: 'outubro-rosa',
    name: 'Outubro Rosa',
    badge: 'Campanha de Conscientização',
    description: 'Visual especial para a campanha com tons rosa radiante (#5B0836 / #831843), pink vibrante (#EC4899) e rosa suave iluminado (#F472B6).',
    primaryColor: '#5B0836',
    secondaryColor: '#EC4899',
    accentColor: '#F472B6',
    previewBg: 'linear-gradient(135deg, #5B0836 0%, #831843 45%, #DB2777 80%, #F472B6 100%)',
  },
  {
    id: 'black-friday',
    name: 'Black Friday',
    badge: 'Super Campanha',
    description: 'Visual imersivo de alta conversão com preto profundo (#0A0A0A), dourado âmbar radiante (#F59E0B) e detalhes em vermelho de urgência (#DC2626).',
    primaryColor: '#0A0A0A',
    secondaryColor: '#F59E0B',
    accentColor: '#DC2626',
    previewBg: 'linear-gradient(135deg, #050505 0%, #141414 45%, #B45309 80%, #F59E0B 100%)',
  },
];

export interface InstallmentDiscountConfig {
  active: boolean;
  percentage: number; // Porcentagem do desconto (ex: 10 para 10%)
  cutoffHour: string; // Horário limite no dia do vencimento (padrão '22:00')
  latePenaltyPercentage?: number; // Multa por atraso em % (padrão 3 para 3%)
  latePenaltyGraceDays?: number; // Dias de carência após o vencimento antes de aplicar a multa do site (padrão 5)
  bannerTitle?: string;
  bannerSubtitle?: string;
  financeWhatsApp?: string; // Telefone do financeiro para recebimento de comprovantes (ex: '5599984125572')
  updatedAt?: string;
}

