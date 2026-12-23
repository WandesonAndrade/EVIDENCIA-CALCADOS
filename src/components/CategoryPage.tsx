import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { 
  Percent, 
  ChevronLeft, 
  ChevronRight, 
  ArrowLeft, 
  Timer, 
  Filter, 
  X, 
  ChevronDown, 
  ChevronUp, 
  Check, 
  SlidersHorizontal,
  RotateCcw,
  Tag,
  Ruler,
  Sparkles,
  Gift,
  ShoppingBag,
  LayoutGrid,
  ArrowUpDown,
  Footprints
} from 'lucide-react';
import { Hero } from './Hero';
import { ProductCard } from './ProductList';
import { scrollToSectionWithOffset } from '../lib/scrollUtils';
import { normalizeCategoryName, normalizeSubcategoryName, isProductInCategory } from '../services/moblinkCategoriesService';
import { isSaldaoProduct } from '../services/saldaoService';
import { getApplicablePromotion, isCampaignActive } from '../services/promotionsService';
import { hasProductValidPhoto, extractClassificacaoCategoria, isIgnoredClassification } from '../services/moblinkProductsService';
import { matchProductSearch } from './products/utils/productFilterUtils';
import { isProductInAudience, resolveProductSubcategoryName, matchSubcategorySlug, isSubcategoryMatch } from './products/utils/categoryNavigationUtils';
import { resolveProductBrand } from '../utils/brandUtils';
import { extractAvailableSizes } from './products/storefront/StorefrontProductCard';
import { calculateProductPriceDetails } from './products/atomic/ProductPriceDisplay';

interface TabConfig {
  title: string;
  subtitle: string;
  bannerImage: string;
  badgeText: string;
  isDealsPage?: boolean;
  filter: (prod: Product) => boolean;
}

const TAB_CONFIGS: Record<string, TabConfig> = {
  'cosmeticos': {
    title: 'Cosméticos & Beleza',
    subtitle: 'Linha completa de cuidados pessoais, maquiagem, itens de estética e beleza.',
    bannerImage: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'BELEZA & BEM-ESTAR',
    filter: (prod) => isProductInCategory(prod, 'COSMÉTICOS')
  },
  'perfumes': {
    title: 'Perfumes & Fragrâncias',
    subtitle: 'Fragrâncias exclusivas, eau de parfum e colônias importadas para encantar.',
    bannerImage: 'https://images.unsplash.com/photo-1541643600914-78b084683601?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'FRAGRÂNCIAS NOBRES',
    filter: (prod) => isProductInCategory(prod, 'PERFUMES')
  },
  'escolar': {
    title: 'Artigos Escolares & Mochilas',
    subtitle: 'Mochilas duráveis, estojos e utilitários escolares para o dia a dia de estudos.',
    bannerImage: 'https://images.unsplash.com/photo-1588072432836-e10032774350?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'VOLTA ÀS AULAS',
    filter: (prod) => isProductInCategory(prod, 'ESCOLAR')
  },
  'acessorios': {
    title: 'Acessórios Sofisticados',
    subtitle: 'Cintos, carteiras, bolsas e adornos refinados para complementar seu estilo.',
    bannerImage: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'DETALHES PREMIUM',
    filter: (prod) => isProductInCategory(prod, 'ACESSÓRIOS')
  },
  'acessórios': {
    title: 'Acessórios Sofisticados',
    subtitle: 'Cintos, carteiras, bolsas e adornos refinados para complementar seu estilo.',
    bannerImage: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'DETALHES PREMIUM',
    filter: (prod) => isProductInCategory(prod, 'ACESSÓRIOS')
  },
  'calcados': {
    title: 'Coleção de Calçados',
    subtitle: 'Tênis, sandálias, sapatos, botas e papetes com o máximo conforto e elegância.',
    bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CALÇADOS PREMIUM',
    filter: (prod) => {
      const catInfo = extractClassificacaoCategoria(prod);
      if (catInfo.isDefined && catInfo.category && catInfo.category !== 'Calçados') return false;
      return isProductInCategory(prod, 'CALÇADOS');
    }
  },
  'calçados': {
    title: 'Coleção de Calçados',
    subtitle: 'Tênis, sandálias, sapatos, botas e papetes com o máximo conforto e elegância.',
    bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CALÇADOS PREMIUM',
    filter: (prod) => {
      const catInfo = extractClassificacaoCategoria(prod);
      if (catInfo.isDefined && catInfo.category && catInfo.category !== 'Calçados') return false;
      return isProductInCategory(prod, 'CALÇADOS');
    }
  },
  'diversos': {
    title: 'Produtos Diversos',
    subtitle: 'Variedade de artigos selecionados com qualidade garantida Evidência Calçados.',
    bannerImage: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'DIVERSOS & NOVIDADES',
    filter: () => true
  },
  'confecções': {
    title: 'Moda & Confecções',
    subtitle: 'Roupas e peças de vestuário contemporâneas para renovar seu estilo.',
    bannerImage: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CONFECÇÕES & VESTUÁRIO',
    filter: (prod) => isProductInCategory(prod, 'CONFECÇÕES')
  },
  'confeccoes': {
    title: 'Moda & Confecções',
    subtitle: 'Roupas e peças de vestuário contemporâneas para renovar seu estilo.',
    bannerImage: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CONFECÇÕES & VESTUÁRIO',
    filter: (prod) => isProductInCategory(prod, 'CONFECÇÕES')
  },
  'confecção': {
    title: 'Moda & Confecções',
    subtitle: 'Roupas e peças de vestuário contemporâneas para renovar seu estilo.',
    bannerImage: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CONFECÇÕES & VESTUÁRIO',
    filter: (prod) => isProductInCategory(prod, 'CONFECÇÕES')
  },
  'lançamentos': {
    title: 'Novidades & Lançamentos',
    subtitle: 'Confira as últimas novidades e as maiores tendências exclusivas da Evidência Calçados.',
    bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'NOVA COLEÇÃO 2026',
    filter: (prod) => !!prod.newArrival
  },
  'novidades': {
    title: 'Novidades & Lançamentos',
    subtitle: 'Confira as últimas novidades e as maiores tendências exclusivas da Evidência Calçados.',
    bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'NOVA COLEÇÃO 2026',
    filter: (prod) => !!prod.newArrival
  },
  'promoções': {
    title: 'Super Campanhas de Ofertas',
    subtitle: 'Descontos especiais com parcelamento em até 10x sem juros no cartão ou 10% OFF no Pix.',
    bannerImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CAMPANHA PROMOCIONAL',
    filter: (prod) => !!prod.onSale || (prod.originalPrice && prod.originalPrice > prod.price)
  },
  'promocoes': {
    title: 'Super Campanhas de Ofertas',
    subtitle: 'Descontos especiais com parcelamento em até 10x sem juros no cartão ou 10% OFF no Pix.',
    bannerImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CAMPANHA PROMOCIONAL',
    filter: (prod) => !!prod.onSale || (prod.originalPrice && prod.originalPrice > prod.price)
  },
  'ofertas': {
    title: 'Super Campanhas de Ofertas',
    subtitle: 'Descontos especiais com parcelamento em até 10x sem juros no cartão ou 10% OFF no Pix.',
    bannerImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=1600&auto=format&fit=crop',
    badgeText: 'CAMPANHA PROMOCIONAL',
    filter: (prod) => !!prod.onSale || (prod.originalPrice && prod.originalPrice > prod.price)
  },
  'feminino': {
    title: 'Coleção Feminina',
    subtitle: 'Sandálias, sapatilhas, rasteiras, saltos, tênis e calçados femininos com elegância e conforto.',
    bannerImage: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=1600&auto=format&fit=crop',
    badgeText: '✨ COLEÇÃO FEMININA',
    filter: (prod) => isProductInAudience(prod, 'feminino')
  },
  'masculino': {
    title: 'Coleção Masculina',
    subtitle: 'Tênis, sapatênis, sapatos, chinelos e calçados masculinos com máxima sofisticação.',
    bannerImage: 'https://images.unsplash.com/photo-1514989940723-e8e51635b782?q=80&w=1600&auto=format&fit=crop',
    badgeText: '✨ COLEÇÃO MASCULINA',
    filter: (prod) => isProductInAudience(prod, 'masculino')
  },
  'infantil-feminino': {
    title: 'Coleção Infantil Feminino',
    subtitle: 'Sandálias, sapatilhas, tênis e calçados infantis femininos com charme, conforto e segurança.',
    bannerImage: 'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?q=80&w=1600&auto=format&fit=crop',
    badgeText: '✨ COLEÇÃO INFANTIL FEMININO',
    filter: (prod) => isProductInAudience(prod, 'infantil-feminino')
  },
  'infantil-masculino': {
    title: 'Coleção Infantil Masculino',
    subtitle: 'Tênis, papetes, chinelos e calçados infantis masculinos resistentes e anatômicos.',
    bannerImage: 'https://images.unsplash.com/photo-1514989940723-e8e51635b782?q=80&w=1600&auto=format&fit=crop',
    badgeText: '✨ COLEÇÃO INFANTIL MASCULINO',
    filter: (prod) => isProductInAudience(prod, 'infantil-masculino')
  },
  'infantil': {
    title: 'Coleção Infantil & Bebê',
    subtitle: 'Calçados infantis resistentes, anatômicos e divertidos para todas as idades.',
    bannerImage: 'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?q=80&w=1600&auto=format&fit=crop',
    badgeText: '✨ COLEÇÃO INFANTIL & BEBÊ',
    filter: (prod) => isProductInAudience(prod, 'infantil')
  },
  'unissex': {
    title: 'Coleção Unissex',
    subtitle: 'Calçados, mochilas, malas e acessórios versáteis para todos os estilos.',
    bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
    badgeText: '✨ COLEÇÃO UNISSEX',
    filter: (prod) => isProductInAudience(prod, 'unissex')
  }
};

export const CategoryPage: React.FC = () => {
  const { 
    products, 
    selectedMenuTab, 
    setSelectedMenuTab,
    setCurrentView, 
    setSelectedProduct,
    searchQuery,
    setSearchQuery,
    theme,
    categories,
    favorites = [],
    toggleFavorite,
    selectedSubcategory: globalSubcategory,
    setSelectedSubcategory: setGlobalSubcategory,
    selectedCategory,
    setSelectedCategory,
    saldaoConfig,
    promotions = [],
    pricingConfig,
    storeTheme,
    storeThemeTokens,
  } = useApp();
  const navTokens = storeThemeTokens.navigation;

  const isOutubroRosa = storeTheme === 'outubro-rosa';
  const isDark = theme === 'dark';
  const [cardsPerPage, setCardsPerPage] = useState(4);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(() => {
    if (globalSubcategory && globalSubcategory !== 'TODAS' && globalSubcategory !== 'TODOS') {
      return globalSubcategory;
    }
    return 'TODAS';
  });
  const [timeLeft, setTimeLeft] = useState({ horas: 23, minutos: 59, segundos: 59 });
  const gridSectionRef = useRef<HTMLDivElement | null>(null);

  // ESTADO DA ABA/SEÇÃO NA PÁGINA UNIFICADA DE OFERTAS & SALDÃO ('all' | 'saldao' | 'promotions')
  const [offersSectionTab, setOffersSectionTab] = useState<'all' | 'saldao' | 'promotions'>('all');

  // Se o Saldão estiver desativado e a aba selecionada for 'saldao', redireciona automaticamente para 'all'
  useEffect(() => {
    if (!saldaoConfig?.enabled && offersSectionTab === 'saldao') {
      setOffersSectionTab('all');
    }
  }, [saldaoConfig?.enabled, offersSectionTab]);

  // ESTADOS DOS FILTROS (MARCA, GRADE/TAMANHO, PREÇO, OFERTAS, ORDENAÇÃO)
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<string>('all');
  const [onlySale, setOnlySale] = useState<boolean>(false);
  const [brandSearch, setBrandSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<'relevant' | 'price-asc' | 'price-desc' | 'launches'>('relevant');

  // ESTADOS DOS ACCORDIONS DA BARRA LATERAL DE FILTROS
  const [isBrandOpen, setIsBrandOpen] = useState<boolean>(true);
  const [isGradeOpen, setIsGradeOpen] = useState<boolean>(true);
  const [isPriceOpen, setIsPriceOpen] = useState<boolean>(true);

  // MODAL / DRAWER MOBILE DE FILTROS
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState<boolean>(false);

  // Reseta automaticamente os filtros laterais ao trocar de categoria/aba principal
  useEffect(() => {
    setSelectedBrands([]);
    setSelectedSizes([]);
    setPriceRange('all');
    setOnlySale(false);
    setBrandSearch('');
    setOffersSectionTab('all');
    setActiveIndex(0);
  }, [selectedMenuTab, selectedCategory]);

  useEffect(() => {
    if (globalSubcategory && globalSubcategory !== 'TODAS' && globalSubcategory !== 'TODOS') {
      setSelectedSubcategory(globalSubcategory);
    } else if (globalSubcategory === 'TODAS' || globalSubcategory === 'TODOS') {
      setSelectedSubcategory('TODAS');
    }
  }, [globalSubcategory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToSectionWithOffset(gridSectionRef.current || 'category-all-items-section');
    }, 120);

    return () => clearTimeout(timer);
  }, [selectedMenuTab, globalSubcategory]);

  const activeSubcategory = (selectedSubcategory && selectedSubcategory !== 'TODAS' && selectedSubcategory !== 'TODOS')
    ? selectedSubcategory
    : (globalSubcategory && globalSubcategory !== 'TODAS' && globalSubcategory !== 'TODOS')
    ? globalSubcategory
    : null;

  const getTabConfig = () => {
    const cleanTabKey = (selectedMenuTab || '').trim().toLowerCase();
    const cleanSubKey = (globalSubcategory || '').trim().toLowerCase();
    const cleanCatKey = (selectedCategory || '').trim().toLowerCase();

    // Mapeamento prioritário para público-alvo e coleções especiais
    const effectiveKey = (cleanTabKey === 'feminino' || cleanCatKey === 'feminino')
      ? 'feminino'
      : (cleanTabKey === 'masculino' || cleanCatKey === 'masculino')
      ? 'masculino'
      : (cleanTabKey === 'infantil-feminino' || cleanCatKey === 'infantil-feminino' || cleanTabKey === 'infantil feminino' || cleanCatKey === 'infantil feminino')
      ? 'infantil-feminino'
      : (cleanTabKey === 'infantil-masculino' || cleanCatKey === 'infantil-masculino' || cleanTabKey === 'infantil masculino' || cleanCatKey === 'infantil masculino')
      ? 'infantil-masculino'
      : (cleanTabKey === 'infantil' || cleanCatKey === 'infantil' || cleanTabKey.includes('infantil') || cleanCatKey.includes('infantil'))
      ? 'infantil'
      : (cleanTabKey === 'unissex' || cleanCatKey === 'unissex' || cleanTabKey === 'unisex' || cleanCatKey === 'unisex')
      ? 'unissex'
      : (cleanTabKey === 'novidades' || cleanCatKey === 'novidades' || cleanTabKey === 'lançamentos' || cleanCatKey === 'lançamentos')
      ? 'novidades'
      : cleanTabKey;

    // 0. Verifica se é uma campanha promocional específica cadastrada (ex: promo:ID)
    const promoKeySource = cleanTabKey.startsWith('promo:') ? cleanTabKey : (cleanCatKey.startsWith('promo:') ? cleanCatKey : '');
    if (promoKeySource) {
      const promoId = promoKeySource.replace('promo:', '').trim();
      const specificPromo = promotions.find(p => p.id === promoId);
      if (specificPromo) {
        return {
          title: specificPromo.title.toUpperCase(),
          subtitle: specificPromo.description || `Confira todos os produtos com desconto exclusivo da campanha ${specificPromo.title}!`,
          bannerImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=1600&auto=format&fit=crop',
          badgeText: `🏷️ ${specificPromo.discountType === 'percentage' ? `${specificPromo.discountValue}% OFF` : `R$ ${specificPromo.discountValue} OFF`}`,
          isDealsPage: true,
          filter: (prod: Product) => {
            const prodIdStr = String(prod.id || '').trim();
            const mobIdStr = prod.moblinkId ? String(prod.moblinkId).trim() : '';
            const inList = Array.isArray(specificPromo.productIds) && specificPromo.productIds.some(id => {
              const sId = String(id).trim();
              return (prodIdStr !== '' && sId === prodIdStr) || (mobIdStr !== '' && sId === mobIdStr);
            });
            if (inList) return true;
            return !!getApplicablePromotion(prod, [specificPromo]);
          }
        };
      }
    }

    // 0.1 Verifica se é uma subcategoria específica cadastrada (ex: subcategoria:Sandálias)
    if (cleanTabKey.startsWith('subcategoria:')) {
      const parts = cleanTabKey.replace('subcategoria:', '').split(':');
      const subName = parts.length > 1 ? parts[1].trim() : parts[0].trim();
      const catName = parts.length > 1 ? parts[0].trim() : '';
      return {
        title: subName.toUpperCase(),
        subtitle: `Confira todos os modelos de ${subName} disponíveis na Evidência Calçados.`,
        bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
        badgeText: `SUBCATEGORIA: ${subName.toUpperCase()}`,
        filter: (prod: Product) => {
          if (catName && !isProductInCategory(prod, catName)) return false;
          return isSubcategoryMatch(prod, subName);
        }
      };
    }

    // 0.2 Verifica se é uma categoria específica cadastrada (ex: categoria:CALÇADOS)
    if (cleanTabKey.startsWith('categoria:')) {
      const rawCat = cleanTabKey.replace('categoria:', '').trim();
      const normCat = normalizeCategoryName(rawCat);
      return {
        title: normCat.toUpperCase(),
        subtitle: `Confira nossa coleção completa de ${normCat} com qualidade e conforto exclusivos Evidência Calçados.`,
        bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
        badgeText: `CATEGORIA: ${normCat.toUpperCase()}`,
        filter: (prod: Product) => isProductInCategory(prod, rawCat)
      };
    }

    const isKitSection = (
      cleanTabKey === 'kits' ||
      cleanTabKey === 'kits-e-combos' ||
      cleanTabKey === 'kits & combos' ||
      cleanCatKey === 'kits' ||
      cleanCatKey === 'kits-e-combos' ||
      cleanCatKey === 'kits & combos'
    );

    if (isKitSection) {
      return {
        title: 'KITS & COMBOS ESPECIAIS',
        subtitle: 'Conjuntos completos e combos inteligentes com descontos exclusivos para você economizar.',
        bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
        badgeText: '📦 COMBOS EXCLUSIVOS',
        filter: (prod: Product) => Boolean(prod.isKit || prod.category === 'Kits & Combos' || String(prod.id || '').startsWith('kit_'))
      };
    }

    const isSaldaoOrOfertas = (
      cleanTabKey.includes('saldão') || cleanTabKey.includes('saldao') || cleanTabKey.includes('oferta') || cleanTabKey.includes('promoção') || cleanTabKey.includes('promocao') ||
      cleanSubKey.includes('saldão') || cleanSubKey.includes('saldao') || cleanSubKey.includes('oferta') || cleanSubKey.includes('promoção') || cleanSubKey.includes('promocao') ||
      cleanCatKey.includes('saldão') || cleanCatKey.includes('saldao') || cleanCatKey.includes('oferta') || cleanCatKey.includes('promoção') || cleanCatKey.includes('promocao')
    );

    if (isSaldaoOrOfertas) {
      const isSaldaoEnabled = Boolean(saldaoConfig?.enabled);
      return {
        title: isSaldaoEnabled ? 'OFERTAS & SALDÃO DE CALÇADOS' : 'OFERTAS & PROMOÇÕES',
        subtitle: (isSaldaoEnabled && saldaoConfig?.bannerText)
          ? saldaoConfig.bannerText
          : 'Confira todas as campanhas de ofertas ativas com os melhores descontos do catálogo!',
        bannerImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=1600&auto=format&fit=crop',
        badgeText: isSaldaoEnabled ? 'OFERTAS & SALDÃO' : 'OFERTAS & PROMOÇÕES',
        isDealsPage: true,
        filter: (prod: Product) => {
          const inSaldao = isSaldaoProduct(prod, saldaoConfig);
          const inPromo = Boolean(getApplicablePromotion(prod, promotions));
          return inSaldao || inPromo;
        }
      };
    }

    // 1. Resolve o filtro da categoria pai principal (ex: Feminino, Masculino, Infantil, Perfumes, Calçados, etc.)
    let parentCategoryName = '';
    let parentFilter: (prod: Product) => boolean = () => true;

    if (TAB_CONFIGS[effectiveKey]) {
      parentCategoryName = TAB_CONFIGS[effectiveKey].title;
      parentFilter = TAB_CONFIGS[effectiveKey].filter;
    } else if (cleanTabKey === 'todos') {
      parentCategoryName = 'TODOS OS PRODUTOS';
      parentFilter = () => true;
    } else {
      const foundCategory = categories.find(c => c.id === selectedMenuTab || c.name.toLowerCase() === selectedMenuTab.toLowerCase() || normalizeCategoryName(c.name).toLowerCase() === selectedMenuTab.toLowerCase());
      if (foundCategory) {
        parentCategoryName = normalizeCategoryName(foundCategory.name);
        parentFilter = (prod: Product) => isProductInCategory(prod, foundCategory.name);
      } else if (selectedMenuTab) {
        const cleanTabStr = (selectedMenuTab || '').trim();
        parentCategoryName = normalizeCategoryName(cleanTabStr);
        parentFilter = (prod: Product) => isProductInCategory(prod, cleanTabStr);
      }
    }

    // 2. Se houver subcategoria ativa, combina o filtro pai obrigatório com a subcategoria selecionada
    if (activeSubcategory) {
      const displayTitle = (!parentCategoryName || parentCategoryName === 'TODOS OS PRODUTOS' || parentCategoryName === 'COLEÇÃO EVIDÊNCIA' || parentCategoryName.toUpperCase() === activeSubcategory.toUpperCase())
        ? activeSubcategory.toUpperCase()
        : `${parentCategoryName.toUpperCase()} - ${activeSubcategory.toUpperCase()}`;

      return {
        title: displayTitle,
        subtitle: `Confira todos os modelos de ${activeSubcategory} disponíveis com pronta entrega na Evidência Calçados.`,
        bannerImage: TAB_CONFIGS[effectiveKey]?.bannerImage || 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
        badgeText: `SUBCATEGORIA: ${activeSubcategory.toUpperCase()}`,
        filter: (prod: Product) => {
          // Garante pertencimento à categoria pai primeiro (ex: Feminino não traz Calçados masculinos)
          if (!parentFilter(prod)) return false;

          return isSubcategoryMatch(prod, activeSubcategory);
        }
      };
    }

    if (TAB_CONFIGS[effectiveKey]) {
      return TAB_CONFIGS[effectiveKey];
    }

    if (cleanTabKey === 'todos') {
      return {
        title: 'TODOS OS PRODUTOS',
        subtitle: 'Confira nosso catálogo completo de calçados, bolsas e acessórios.',
        bannerImage: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=1600&auto=format&fit=crop',
        badgeText: 'CATÁLOGO COMPLETO',
        filter: () => true
      };
    }

    if (parentCategoryName) {
      return {
        title: parentCategoryName.toUpperCase(),
        subtitle: `Confira nossa coleção de ${parentCategoryName} com condições e qualidade exclusivas Evidência Calçados.`,
        bannerImage: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=1600&auto=format&fit=crop',
        badgeText: parentCategoryName.toUpperCase(),
        filter: parentFilter
      };
    }

    const cleanTabStr = (selectedMenuTab || '').trim();
    const normTabName = normalizeCategoryName(cleanTabStr);
    return {
      title: normTabName ? normTabName.toUpperCase() : 'COLEÇÃO EVIDÊNCIA',
      subtitle: `Confira nossa coleção de ${normTabName} com condições e qualidade exclusivas Evidência Calçados.`,
      bannerImage: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=1600&auto=format&fit=crop',
      badgeText: normTabName.toUpperCase(),
      filter: (prod: Product) => isProductInCategory(prod, cleanTabStr)
    };
  };

  const config = getTabConfig();

  useEffect(() => {
    const updateCardsPerPage = () => {
      if (window.innerWidth >= 1280) setCardsPerPage(5);
      else if (window.innerWidth >= 1024) setCardsPerPage(4);
      else if (window.innerWidth >= 768) setCardsPerPage(3);
      else setCardsPerPage(2);
    };
    
    updateCardsPerPage();
    window.addEventListener('resize', updateCardsPerPage);
    return () => window.removeEventListener('resize', updateCardsPerPage);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev.segundos > 0) return { ...prev, segundos: prev.segundos - 1 };
        if (prev.minutos > 0) return { ...prev, minutos: prev.minutos - 1, segundos: 59 };
        if (prev.horas > 0) return { horas: prev.horas - 1, minutos: 59, segundos: 59 };
        return { horas: 23, minutos: 59, segundos: 59 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [selectedMenuTab]);

  const handleVerDetalhes = (prod: Product) => {
    setSelectedProduct(prod);
    setCurrentView('product-detail');
  };

  const formatNumber = (num: number) => num.toString().padStart(2, '0');

  // PRODUTOS BASE QUE PERTENCEM À CATEGORIA OU SUBCATEGORIA ATIVA
  const baseCategoryItems = useMemo(() => {
    return products.filter((prod) => {
      // Regra de E-commerce: Produtos com classificação 001.001 NUNCA entram no e-commerce
      if (isIgnoredClassification(prod)) return false;
      const matchesSearch = matchProductSearch(prod, searchQuery);
      const isAvailable = (prod.stock !== undefined ? prod.stock > 0 : (prod.saldo_loja ?? 0) > 0);
      const catInfo = extractClassificacaoCategoria(prod);
      const isUnclassified = catInfo.category === 'Sem Classificação Definida' || !catInfo.isDefined;

      return prod.visible && isAvailable && hasProductValidPhoto(prod) && !isUnclassified && matchesSearch && config.filter(prod);
    });
  }, [products, searchQuery, config]);

  // EXTRATOR DINÂMICO DE MARCAS DISPONÍVEIS (UNIFICADO COM brandUtils.ts)
  const availableBrands = useMemo(() => {
    const brandMap = new Map<string, number>();
    
    baseCategoryItems.forEach(prod => {
      const b = resolveProductBrand(prod) || 'Outras Marcas';
      brandMap.set(b, (brandMap.get(b) || 0) + 1);
    });

    return Array.from(brandMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [baseCategoryItems]);

  // EXTRATOR DINÂMICO DE GRADES E TAMANHOS DISPONÍVEIS COM SALDO > 0
  const availableSizes = useMemo(() => {
    const sizeSet = new Set<string>();

    baseCategoryItems.forEach(prod => {
      extractAvailableSizes(prod).forEach(s => sizeSet.add(s));
    });

    return Array.from(sizeSet).sort((a, b) => {
      const numA = parseFloat(a.replace(',', '.'));
      const numB = parseFloat(b.replace(',', '.'));
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.localeCompare(b);
    });
  }, [baseCategoryItems]);

  // EXTRATOR DINÂMICO DE SUBCATEGORIAS DISPONÍVEIS NA CATEGORIA ATIVA E TOTAL DA CATEGORIA PAI
  const { availableSubcategories, totalParentCategoryCount } = useMemo(() => {
    const subMap = new Map<string, number>();
    let parentCount = 0;
    const cleanTabKey = (selectedMenuTab || '').trim().toLowerCase();
    const cleanCatKey = (selectedCategory || '').trim().toLowerCase();
    const effectiveKey = (cleanTabKey === 'feminino' || cleanCatKey === 'feminino')
      ? 'feminino'
      : (cleanTabKey === 'masculino' || cleanCatKey === 'masculino')
      ? 'masculino'
      : (cleanTabKey === 'infantil-feminino' || cleanCatKey === 'infantil-feminino' || cleanTabKey === 'infantil feminino' || cleanCatKey === 'infantil feminino')
      ? 'infantil-feminino'
      : (cleanTabKey === 'infantil-masculino' || cleanCatKey === 'infantil-masculino' || cleanTabKey === 'infantil masculino' || cleanCatKey === 'infantil masculino')
      ? 'infantil-masculino'
      : (cleanTabKey === 'infantil' || cleanCatKey === 'infantil' || cleanTabKey.includes('infantil') || cleanCatKey.includes('infantil'))
      ? 'infantil'
      : (cleanTabKey === 'unissex' || cleanCatKey === 'unissex' || cleanTabKey === 'unisex' || cleanCatKey === 'unisex')
      ? 'unissex'
      : (cleanTabKey === 'novidades' || cleanCatKey === 'novidades' || cleanTabKey === 'lançamentos' || cleanCatKey === 'lançamentos')
      ? 'novidades'
      : (cleanTabKey === 'calcados' || cleanTabKey === 'calçados' || cleanCatKey === 'calcados' || cleanCatKey === 'calçados')
      ? 'calçados'
      : cleanTabKey;

    const isFootwearScope = effectiveKey === 'calçados' || effectiveKey === 'calcados' || cleanTabKey.includes('calcad') || cleanTabKey.includes('calçad') || cleanCatKey.includes('calcad') || cleanCatKey.includes('calçad');

    let parentCheck: (prod: Product) => boolean = () => true;
    const promoKeySource = cleanTabKey.startsWith('promo:') ? cleanTabKey : (cleanCatKey.startsWith('promo:') ? cleanCatKey : '');
    if (promoKeySource) {
      const pId = promoKeySource.replace('promo:', '').trim();
      const p = promotions.find(item => item.id === pId);
      parentCheck = (prod: Product) => (p?.productIds || []).includes(prod.id);
    } else if (cleanTabKey.startsWith('categoria:')) {
      const cat = cleanTabKey.replace('categoria:', '').trim();
      parentCheck = (prod: Product) => isProductInCategory(prod, cat);
    } else if (cleanTabKey.startsWith('subcategoria:')) {
      const parts = cleanTabKey.replace('subcategoria:', '').split(':');
      const sub = parts.length > 1 ? parts[1].trim() : parts[0].trim();
      const cat = parts.length > 1 ? parts[0].trim() : '';
      parentCheck = (prod: Product) => {
        if (cat && !isProductInCategory(prod, cat)) return false;
        return isSubcategoryMatch(prod, sub);
      };
    } else if (TAB_CONFIGS[effectiveKey]) {
      parentCheck = TAB_CONFIGS[effectiveKey].filter;
    } else if (cleanTabKey !== 'todos') {
      const foundCategory = categories.find(c => c.id === selectedMenuTab || c.name.toLowerCase() === selectedMenuTab.toLowerCase() || normalizeCategoryName(c.name).toLowerCase() === selectedMenuTab.toLowerCase());
      if (foundCategory) {
        parentCheck = (prod: Product) => isProductInCategory(prod, foundCategory.name);
      } else if (selectedMenuTab) {
        const cleanTabStr = (selectedMenuTab || '').trim();
        parentCheck = (prod: Product) => isProductInCategory(prod, cleanTabStr);
      }
    }

    const NON_FOOTWEAR_SUBS = new Set([
      'CAPILAR', 'SKINCARE', 'HIDRATANTE', 'SHAMPOO', 'MÁSCARA', 'MASCARA',
      'PERFUMES', 'PERFUME MASCULINO', 'PERFUME FEMININO', 'COLÔNIAS', 'COLONIAS', 'BODY SPLASH',
      'CONFECÇÕES & MODA', 'CAMISETA GOLA O', 'CAMISA Gola POLO', 'CALÇA JEANS', 'BERMUDA',
      'SHORT FEMININO', 'BLUSA FEMININA', 'MACAQUINHO', 'CUECA'
    ]);

    products.forEach(prod => {
      if (isIgnoredClassification(prod)) return;
      const isAvailable = (prod.stock !== undefined ? prod.stock > 0 : (prod.saldo_loja ?? 0) > 0);
      const catInfo = extractClassificacaoCategoria(prod);
      const isUnclassified = catInfo.category === 'Sem Classificação Definida' || !catInfo.isDefined;
      if (!prod.visible || !isAvailable || !hasProductValidPhoto(prod) || isUnclassified) return;
      if (isFootwearScope && catInfo.category && catInfo.category !== 'Calçados') return;
      if (!matchProductSearch(prod, searchQuery)) return;
      if (!parentCheck(prod)) return;

      parentCount += 1;

      const resolvedSub = resolveProductSubcategoryName(prod);
      if (resolvedSub && !resolvedSub.toUpperCase().includes('SEM CLASSIFICA')) {
        if (isFootwearScope && NON_FOOTWEAR_SUBS.has(resolvedSub.toUpperCase())) return;
        subMap.set(resolvedSub, (subMap.get(resolvedSub) || 0) + 1);
      }
    });

    return {
      availableSubcategories: Array.from(subMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      totalParentCategoryCount: parentCount,
    };
  }, [products, categories, selectedMenuTab, selectedCategory, promotions, searchQuery]);

  // PRODUTOS FILTRADOS PELOS CRITÉRIOS SELECIONADOS (MARCA, TAMANHO, PREÇO EFETIVO, OFERTA E ORDENAÇÃO)
  const filteredItems = useMemo(() => {
    const items = baseCategoryItems.filter(prod => {
      // 1. Filtro por Marca (unificado com resolveProductBrand)
      if (selectedBrands.length > 0) {
        const prodBrand = resolveProductBrand(prod) || 'Outras Marcas';
        if (!selectedBrands.includes(prodBrand)) {
          return false;
        }
      }

      // 2. Filtro por Grade / Tamanho (unificado com extractAvailableSizes considerando saldo > 0)
      if (selectedSizes.length > 0) {
        const prodSizes = extractAvailableSizes(prod);
        const hasMatchingSize = selectedSizes.some(sz => prodSizes.includes(sz));
        if (!hasMatchingSize) {
          return false;
        }
      }

      // Calcula preço efetivo e status promocional (Campanhas Ativas > Saldão > Regra Global)
      const priceDetails = calculateProductPriceDetails(prod, saldaoConfig, promotions, pricingConfig);
      const isPromoProduct =
        priceDetails.isSaldao ||
        Boolean(priceDetails.applicablePromo) ||
        Boolean(prod.onSale) ||
        priceDetails.discountPercent > 0;

      // 3. Filtro por Faixa de Preço (baseado no preço efetivo de venda)
      if (priceRange !== 'all') {
        const effectivePrice = priceDetails.mainPrice;
        if (priceRange === 'under100' && effectivePrice > 100) return false;
        if (priceRange === '100to200' && (effectivePrice < 100 || effectivePrice > 200)) return false;
        if (priceRange === '200to300' && (effectivePrice < 200 || effectivePrice > 300)) return false;
        if (priceRange === 'above300' && effectivePrice < 300) return false;
      }

      // 4. Filtro por Apenas Promoções (contempla Saldão, Campanhas Ativas e onSale)
      if (onlySale) {
        if (!isPromoProduct) return false;
      }

      return true;
    });

    if (sortBy === 'price-asc') {
      return [...items].sort(
        (a, b) =>
          calculateProductPriceDetails(a, saldaoConfig, promotions, pricingConfig).mainPrice -
          calculateProductPriceDetails(b, saldaoConfig, promotions, pricingConfig).mainPrice
      );
    }
    if (sortBy === 'price-desc') {
      return [...items].sort(
        (a, b) =>
          calculateProductPriceDetails(b, saldaoConfig, promotions, pricingConfig).mainPrice -
          calculateProductPriceDetails(a, saldaoConfig, promotions, pricingConfig).mainPrice
      );
    }
    if (sortBy === 'launches') {
      return [...items].sort((a, b) => (b.newArrival ? 1 : 0) - (a.newArrival ? 1 : 0));
    }
    return items;
  }, [baseCategoryItems, selectedBrands, selectedSizes, priceRange, onlySale, sortBy, saldaoConfig, promotions, pricingConfig]);

  const saldaoItems = useMemo(() => {
    return filteredItems.filter(prod => isSaldaoProduct(prod, saldaoConfig));
  }, [filteredItems, saldaoConfig]);

  const promoCampaignItems = useMemo(() => {
    return filteredItems.filter(prod => Boolean(getApplicablePromotion(prod, promotions)));
  }, [filteredItems, promotions]);

  const activeCampaignsWithProducts = useMemo(() => {
    const activePromos = promotions.filter(c => isCampaignActive(c));
    
    return activePromos.map(campaign => {
      const campaignProducts = filteredItems.filter(prod => {
        if (!Array.isArray(campaign.productIds) || campaign.productIds.length === 0) return false;
        const prodIdStr = String(prod.id || '').trim();
        const mobIdStr = prod.moblinkId ? String(prod.moblinkId).trim() : '';
        return campaign.productIds.some(id => {
          const sId = String(id).trim();
          return (prodIdStr !== '' && sId === prodIdStr) || (mobIdStr !== '' && sId === mobIdStr);
        });
      });

      return {
        campaign,
        products: campaignProducts
      };
    }).filter(group => group.products.length > 0);
  }, [promotions, filteredItems]);

  const offersItems = useMemo(
    () =>
      baseCategoryItems.filter(prod => {
        const details = calculateProductPriceDetails(prod, saldaoConfig, promotions, pricingConfig);
        return details.isSaldao || Boolean(details.applicablePromo) || Boolean(prod.onSale) || details.discountPercent > 0;
      }),
    [baseCategoryItems, saldaoConfig, promotions, pricingConfig]
  );
  const maxIndex = Math.max(0, offersItems.length - cardsPerPage);
  const finalActiveIndex = Math.min(activeIndex, maxIndex);

  const toggleBrandFilter = (brandName: string) => {
    setSelectedBrands(prev => 
      prev.includes(brandName) ? prev.filter(b => b !== brandName) : [...prev, brandName]
    );
  };

  const toggleSizeFilter = (size: string) => {
    setSelectedSizes(prev => 
      prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]
    );
  };

  const clearAllFilters = () => {
    setSelectedBrands([]);
    setSelectedSizes([]);
    setPriceRange('all');
    setOnlySale(false);
  };

  const handleClearAllFilters = () => {
    clearAllFilters();
    setSelectedSubcategory('TODAS');
    if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
    setSortBy('relevant');
  };

  const handleCategoryChange = (val: string) => {
    if (val === 'TODOS' || !val) {
      if (setSelectedCategory) setSelectedCategory('TODOS', 'TODAS');
      if (setSelectedMenuTab) setSelectedMenuTab('todos');
      setSelectedSubcategory('TODAS');
      if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
    } else {
      if (setSelectedCategory) setSelectedCategory(val.toUpperCase(), 'TODAS');
      if (setSelectedMenuTab) setSelectedMenuTab(val.toLowerCase());
      setSelectedSubcategory('TODAS');
      if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
    }
  };

  const currentCategoryValue = useMemo(() => {
    const cleanTabKey = (selectedMenuTab || '').trim().toLowerCase();
    const cleanCatKey = (selectedCategory || '').trim().toLowerCase();
    
    if (cleanTabKey === 'feminino' || cleanCatKey === 'feminino') return 'feminino';
    if (cleanTabKey === 'masculino' || cleanCatKey === 'masculino') return 'masculino';
    if (cleanTabKey.includes('infantil-fem') || cleanCatKey.includes('infantil-fem') || cleanTabKey.includes('infantil feminino') || cleanCatKey.includes('infantil feminino')) return 'infantil-feminino';
    if (cleanTabKey.includes('infantil-masc') || cleanCatKey.includes('infantil-masc') || cleanTabKey.includes('infantil masculino') || cleanCatKey.includes('infantil masculino')) return 'infantil-masculino';
    if (cleanTabKey === 'infantil' || cleanCatKey === 'infantil') return 'infantil';
    if (cleanTabKey === 'unissex' || cleanCatKey === 'unissex') return 'unissex';
    if (cleanTabKey.includes('calcad') || cleanCatKey.includes('calcad')) return 'calcados';
    if (cleanTabKey.includes('acessor') || cleanCatKey.includes('acessor')) return 'acessorios';
    if (cleanTabKey.includes('cosmet') || cleanCatKey.includes('cosmet')) return 'cosmeticos';
    if (cleanTabKey.includes('perfum') || cleanCatKey.includes('perfum')) return 'perfumes';
    if (cleanTabKey.includes('confec') || cleanCatKey.includes('confec')) return 'confeccoes';
    if (cleanTabKey === 'novidades' || cleanCatKey === 'novidades' || cleanTabKey === 'lançamentos' || cleanCatKey === 'lançamentos') return 'novidades';
    if (cleanTabKey === 'ofertas' || cleanCatKey === 'ofertas' || cleanTabKey.includes('salda') || cleanCatKey.includes('salda')) return 'ofertas';
    
    return cleanTabKey || cleanCatKey || 'TODOS';
  }, [selectedMenuTab, selectedCategory]);

  const hasActiveFilters = selectedBrands.length > 0 || selectedSizes.length > 0 || priceRange !== 'all' || onlySale;

  // COMPONENTE SIDEBAR DE FILTROS (ESTILO REFRIGERANTE E-COMMERCE CONFORME IMAGEM DE REFERÊNCIA)
  const FilterSidebarContent = () => (
    <div className="space-y-6">
      {/* Cabeçalho do Filtro com Botão de Limpar */}
      <div className="flex items-center justify-between pb-3 border-b border-blue-900/10">
        <div className="flex items-center space-x-2">
          <SlidersHorizontal className="h-4 w-4 text-[#003B73]" />
          <h3 className="font-extrabold text-sm uppercase tracking-wider text-[#003B73]">
            Filtros da Loja
          </h3>
        </div>
        {hasActiveFilters && (
          <button
            onClick={clearAllFilters}
            className={`text-[11px] font-bold ${
              storeThemeTokens.isBlackFriday ? 'text-amber-400 hover:text-amber-300' : isOutubroRosa ? 'text-[#BE185D] hover:text-[#9D174D]' : 'text-[#006EDB] hover:text-[#00509E]'
            } flex items-center space-x-1 transition-colors cursor-pointer`}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Limpar</span>
          </button>
        )}
      </div>

      {/* 1. SEÇÃO MARCA (ACCORDION SANFONADO CONFORME REFERÊNCIA DO CLIENTE) */}
      <div className="border-b border-blue-900/10 pb-5">
        <button
          onClick={() => setIsBrandOpen(!isBrandOpen)}
          className={`w-full flex items-center justify-between font-extrabold text-sm text-[#003B73] py-1 cursor-pointer transition-colors ${
            storeThemeTokens.isBlackFriday ? 'hover:text-amber-400' : isOutubroRosa ? 'hover:text-[#EC4899]' : 'hover:text-[#006EDB]'
          }`}
        >
          <div className="flex items-center space-x-2">
            <Tag className={`h-4 w-4 ${storeThemeTokens.isBlackFriday ? 'text-amber-400' : isOutubroRosa ? 'text-[#EC4899]' : 'text-[#006EDB]'}`} />
            <span>Marca</span>
          </div>
          {isBrandOpen ? <ChevronUp className="h-4 w-4 text-[#003B73]" /> : <ChevronDown className="h-4 w-4 text-[#003B73]" />}
        </button>

        {isBrandOpen && (
          <div className="mt-3 space-y-3 pt-1">
            {/* Busca rápida de marca se houver muitas marcas */}
            {availableBrands.length > 6 && (
              <input
                type="text"
                placeholder="Buscar marca..."
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
                className="w-full text-xs px-3 py-1.5 rounded-lg border border-blue-900/15 bg-white text-[#003B73] focus:outline-none focus:border-[#006EDB] placeholder:text-[#52708F]"
              />
            )}

            <div className="max-h-60 overflow-y-auto no-scrollbar space-y-2 pr-1">
              {availableBrands
                .filter(b => !brandSearch || b.name.toLowerCase().includes(brandSearch.toLowerCase()))
                .map(({ name, count }) => {
                  const isChecked = selectedBrands.includes(name);
                  return (
                    <label
                      key={name}
                      onClick={() => toggleBrandFilter(name)}
                      className={`flex items-center justify-between text-xs py-1 px-1.5 rounded-lg cursor-pointer transition-all select-none ${
                        isChecked 
                          ? isOutubroRosa
                            ? 'bg-pink-50 text-[#9D174D] font-bold'
                            : 'bg-[#DDF1FF] text-[#003B73] font-bold' 
                          : isOutubroRosa
                          ? 'text-[#003B73] hover:bg-pink-50/60'
                          : 'text-[#00509E] hover:bg-blue-50/60'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5">
                        <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                          isChecked 
                            ? isOutubroRosa
                              ? 'bg-[#EC4899] border-[#EC4899] text-white'
                              : 'bg-[#003B73] border-[#003B73] text-white' 
                            : isOutubroRosa
                            ? 'border-pink-900/20 bg-white hover:border-[#EC4899]'
                            : 'border-blue-900/20 bg-white hover:border-[#006EDB]'
                        }`}>
                          {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>
                        <span className="capitalize">{name}</span>
                      </div>
                      <span className="text-[10px] font-semibold text-[#52708F] px-1.5 py-0.5 rounded-md bg-white border border-blue-900/10">
                        {count}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* 2. SEÇÃO GRADE / TAMANHO (GRADE EM PÍLULAS ESTÍLO VITRINE E-COMMERCE) */}
      {availableSizes.length > 0 && (
        <div className="border-b border-blue-900/10 pb-5">
          <button
            onClick={() => setIsGradeOpen(!isGradeOpen)}
            className={`w-full flex items-center justify-between font-extrabold text-sm text-[#003B73] py-1 cursor-pointer transition-colors ${
              storeThemeTokens.isBlackFriday ? 'hover:text-amber-400' : isOutubroRosa ? 'hover:text-[#EC4899]' : 'hover:text-[#006EDB]'
            }`}
          >
            <div className="flex items-center space-x-2">
              <Ruler className={`h-4 w-4 ${storeThemeTokens.isBlackFriday ? 'text-amber-400' : isOutubroRosa ? 'text-[#EC4899]' : 'text-[#006EDB]'}`} />
              <span>Tamanho / Grade</span>
            </div>
            {isGradeOpen ? <ChevronUp className="h-4 w-4 text-[#003B73]" /> : <ChevronDown className="h-4 w-4 text-[#003B73]" />}
          </button>

          {isGradeOpen && (
            <div className="mt-3 grid grid-cols-4 gap-1.5 pt-1">
              {availableSizes.map((size) => {
                const isSelected = selectedSizes.includes(size);
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => toggleSizeFilter(size)}
                    className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer text-center ${
                      isSelected
                        ? isOutubroRosa
                          ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white border-[#EC4899] shadow-pink-500/25 scale-[1.03]'
                          : 'bg-[#003B73] text-white border-[#003B73] shadow-xs scale-[1.03]'
                        : isOutubroRosa
                        ? 'bg-white text-[#9D174D] border-pink-900/15 hover:border-[#EC4899] hover:bg-pink-50'
                        : 'bg-white text-[#00509E] border-blue-900/15 hover:border-[#006EDB] hover:bg-[#DDF1FF]'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. SEÇÃO FAIXA DE PREÇO */}
      <div className="border-b border-blue-900/10 pb-5">
        <button
          onClick={() => setIsPriceOpen(!isPriceOpen)}
          className={`w-full flex items-center justify-between font-extrabold text-sm text-[#003B73] py-1 cursor-pointer transition-colors ${
            storeThemeTokens.isBlackFriday ? 'hover:text-amber-400' : isOutubroRosa ? 'hover:text-[#EC4899]' : 'hover:text-[#006EDB]'
          }`}
        >
          <span>Faixa de Preço</span>
          {isPriceOpen ? <ChevronUp className="h-4 w-4 text-[#003B73]" /> : <ChevronDown className="h-4 w-4 text-[#003B73]" />}
        </button>

        {isPriceOpen && (
          <div className="mt-3 space-y-2 pt-1 text-xs">
            {[
              { id: 'all', label: 'Todos os preços' },
              { id: 'under100', label: 'Até R$ 100,00' },
              { id: '100to200', label: 'R$ 100,00 até R$ 200,00' },
              { id: '200to300', label: 'R$ 200,00 até R$ 300,00' },
              { id: 'above300', label: 'Acima de R$ 300,00' },
            ].map(option => (
              <label
                key={option.id}
                onClick={() => setPriceRange(option.id)}
                className={`flex items-center space-x-2.5 py-1 px-1.5 rounded-lg cursor-pointer transition-colors ${
                  priceRange === option.id 
                    ? isOutubroRosa
                      ? 'bg-pink-50 text-[#9D174D] font-bold'
                      : 'bg-[#DDF1FF] text-[#003B73] font-bold' 
                    : isOutubroRosa
                    ? 'text-[#003B73] hover:bg-pink-50/60'
                    : 'text-[#00509E] hover:bg-blue-50/60'
                }`}
              >
                <input
                  type="radio"
                  name="priceRange"
                  checked={priceRange === option.id}
                  onChange={() => setPriceRange(option.id)}
                  className={`${storeThemeTokens.isBlackFriday ? 'accent-amber-400' : isOutubroRosa ? 'accent-[#EC4899]' : 'accent-[#003B73]'} h-3.5 w-3.5`}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* 4. SEÇÃO PROMOÇÕES & OFERTAS */}
      <div className="pt-1">
        <label
          onClick={() => setOnlySale(!onlySale)}
          className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer transition-all ${
            onlySale 
              ? isOutubroRosa
                ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white border-[#EC4899] shadow-xs'
                : 'bg-[#003B73] text-white border-[#003B73] shadow-xs' 
              : isOutubroRosa
              ? 'bg-white text-[#003B73] border-pink-900/15 hover:border-[#EC4899]'
              : 'bg-white text-[#003B73] border-blue-900/15 hover:border-[#006EDB]'
          }`}
        >
          <div className="flex items-center space-x-2">
            <Percent className="h-4 w-4 text-[#FFC928]" />
            <span className="text-xs font-bold">Apenas em Promoção</span>
          </div>
          <div className={`w-4 h-4 rounded border flex items-center justify-center ${
            onlySale ? (isOutubroRosa ? 'bg-white text-[#EC4899]' : 'bg-white text-[#003B73]') : 'border-blue-900/30'
          }`}>
            {onlySale && <Check className="h-3 w-3 stroke-[3]" />}
          </div>
        </label>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {/* Botão de Retorno Superior */}
      <button 
        onClick={() => {
          if (activeSubcategory) {
            if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
            setSelectedSubcategory('TODAS');
          } else {
            setCurrentView('home');
          }
        }}
        className={`flex items-center space-x-2 text-xs font-bold transition-all group cursor-pointer ${
          isDark ? 'text-slate-400 hover:text-[#FFC928]' : 'text-[#003B73] hover:text-[#006EDB]'
        }`}
      >
        <ArrowLeft className="h-4 w-4 group-hover:-translate-x-1 transition-transform" />
        <span>{activeSubcategory ? `VOLTAR PARA ${config.title}` : 'VOLTAR PARA A PÁGINA INICIAL'}</span>
      </button>

      {/* Hero Banner da Categoria */}
      <Hero />

      {/* Carrossel de Ofertas da Categoria se houver */}
      {offersItems.length > 0 && !activeSubcategory && (
        <div id="category-offers-section" className="space-y-6">
          <div className={`flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-4 border-b ${
            isDark ? 'border-slate-800' : 'border-blue-900/15'
          }`}>
            <div className="flex items-center space-x-2.5">
              <span className="flex items-center justify-center h-8 w-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200">
                <Percent className="h-4 w-4 animate-bounce" />
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#003B73]">
                Ofertas Especiais em {config.title}
                <span className="ml-2 text-xs font-normal text-[#52708F]">
                  ({offersItems.length} {offersItems.length === 1 ? 'oferta' : 'ofertas'})
                </span>
              </h2>
            </div>

            <div className="flex items-center w-full sm:w-auto justify-end">
              <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-full border font-mono text-xs font-bold bg-rose-50 text-rose-600 border-rose-200">
                <Timer className="h-4 w-4 animate-pulse" />
                <span>Expira em:</span>
                <span className="px-1.5 py-0.5 rounded-xs bg-rose-600 text-white">
                  {formatNumber(timeLeft.horas)}
                </span>
                <span>:</span>
                <span className="px-1.5 py-0.5 rounded-xs bg-rose-600 text-white">
                  {formatNumber(timeLeft.minutos)}
                </span>
                <span>:</span>
                <span className="px-1.5 py-0.5 rounded-xs bg-rose-600 text-white">
                  {formatNumber(timeLeft.segundos)}
                </span>
              </div>
            </div>
          </div>

          <div className="relative group/carousel">
            {offersItems.length > cardsPerPage && (
              <button
                onClick={() => setActiveIndex(prev => Math.max(0, prev - 1))}
                disabled={finalActiveIndex === 0}
                className={`absolute top-1/2 -translate-y-1/2 -left-3 sm:-left-5 z-20 flex items-center justify-center h-10 w-10 rounded-full border shadow-md transition-all duration-200 cursor-pointer ${
                  finalActiveIndex === 0 
                    ? 'opacity-0 pointer-events-none' 
                    : 'border-blue-900/15 bg-white text-[#003B73] hover:bg-[#DDF1FF]'
                }`}
                title="Anterior"
              >
                <ChevronLeft className="h-5 w-5 stroke-[2.5]" />
              </button>
            )}

            <div className="relative overflow-hidden py-1 px-0.5">
              <div 
                className="flex transition-transform duration-500 ease-out gap-4"
                style={{ transform: `translateX(-${finalActiveIndex * (100 / cardsPerPage)}%)` }}
              >
                {offersItems.map((prod) => (
                  <div key={prod.id} className="w-full shrink-0" style={{ width: `calc(${100 / cardsPerPage}% - ${(16 * (cardsPerPage - 1)) / cardsPerPage}px)` }}>
                    <ProductCard
                      product={prod}
                      theme={theme}
                      isFavorite={favorites.includes(prod.id)}
                      onToggleFavorite={toggleFavorite}
                      onViewDetails={handleVerDetalhes}
                    />
                  </div>
                ))}
              </div>
            </div>

            {offersItems.length > cardsPerPage && (
              <button
                onClick={() => setActiveIndex(prev => Math.min(prev + 1, offersItems.length - cardsPerPage))}
                disabled={finalActiveIndex >= maxIndex}
                className={`absolute top-1/2 -translate-y-1/2 -right-3 sm:-right-5 z-20 flex items-center justify-center h-10 w-10 rounded-full border shadow-md transition-all duration-200 cursor-pointer ${
                  finalActiveIndex >= maxIndex 
                    ? 'opacity-0 pointer-events-none' 
                    : 'border-blue-900/15 bg-white text-[#003B73] hover:bg-[#DDF1FF]'
                }`}
                title="Próximo"
              >
                <ChevronRight className="h-5 w-5 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* SEÇÃO PRINCIPAL DE PRODUTOS COM FILTROS LATERAIS (DESKTOP E MOBILE) */}
      <div id="category-all-items-section" ref={gridSectionRef} className="space-y-6 pt-2">
        {/* Cabeçalho da Seção Padronizado (Apenas Desktop) */}
        <div className="hidden lg:flex border-b border-blue-900/10 pb-5 flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest ${
              isDark ? 'bg-blue-900/30 text-blue-200 border border-blue-800' : 'bg-[#DDF1FF] text-[#003B73] border border-[#006EDB]/20'
            }`}>
              {config.badgeText || 'VITRINE DE PRODUTOS'}
            </span>
            <h2 className={`text-2xl sm:text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-[#003B73]'}`}>
              {config.title}
            </h2>
            <p className={`text-xs sm:text-sm font-medium ${isDark ? 'text-slate-400' : 'text-[#52708F]'}`}>
              {config.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSubcategory && (
              <button
                onClick={() => {
                  setSelectedSubcategory('TODAS');
                  if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
                }}
                className={`inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full ${
                  isOutubroRosa
                    ? 'bg-pink-100 text-[#BE185D] hover:bg-pink-200 hover:text-[#9D174D] border-pink-300/40'
                    : 'bg-[#DDF1FF] text-[#006EDB] hover:bg-blue-100 hover:text-[#00509E] border-blue-900/15'
                } text-xs font-bold transition-all border cursor-pointer shadow-2xs mr-2`}
              >
                <span>Ver todas as subcategorias</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            <span className="text-xs font-extrabold px-3.5 py-1.5 rounded-full border bg-white border-blue-900/15 text-[#003B73] shadow-xs">
              {filteredItems.length} {filteredItems.length === 1 ? 'modelo encontrado' : 'modelos encontrados'}
            </span>

            {/* Seletor de Ordenação */}
            <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-blue-900/15 shadow-xs">
              <span className="text-[11px] font-bold text-[#52708F]">Ordenar:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="text-xs font-extrabold text-[#003B73] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="relevant">Mais Relevantes</option>
                <option value="price-asc">Menor Preço</option>
                <option value="price-desc">Maior Preço</option>
                <option value="launches">Lançamentos</option>
              </select>
            </div>
          </div>
        </div>

        {/* CARD DE FILTROS MOBILE (EXATAMENTE COMO NA IMAGEM DE REFERÊNCIA) */}
        <div className="lg:hidden bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-blue-100 dark:border-slate-800 shadow-md shadow-blue-900/5 mb-4 space-y-3.5">
          {/* Cabeçalho do Card: Filtrar por + Limpar filtros */}
          <div className="flex items-center justify-between pb-3 border-b border-blue-900/10 dark:border-slate-800">
            <div className="flex items-center space-x-2">
              <Filter className="w-5 h-5 text-[#006EDB]" />
              <h3 className="font-extrabold text-base text-[#003B73] dark:text-white">
                Filtrar por
              </h3>
            </div>

            <button
              type="button"
              onClick={handleClearAllFilters}
              className={`inline-flex items-center space-x-1.5 text-xs font-bold transition-colors cursor-pointer ${
                storeThemeTokens.isBlackFriday
                  ? 'text-amber-400 hover:text-amber-300'
                  : isOutubroRosa
                  ? 'text-[#EC4899] hover:text-[#BE185D]'
                  : 'text-[#006EDB] hover:text-[#00509E] dark:text-blue-400 dark:hover:text-blue-300'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>
          </div>

          {/* Grid 2x2 de Seletores (Marca, Tamanho, Categoria, Ordenar por) */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            {/* 1. Marca */}
            <div>
              <div className="flex items-center space-x-1.5 text-xs font-bold text-[#003B73] dark:text-slate-200 mb-1.5">
                <Tag className="w-3.5 h-3.5 text-[#006EDB]" />
                <span>Marca</span>
              </div>
              <div className="relative">
                <select
                  value={selectedBrands.length > 0 ? selectedBrands[0] : ''}
                  onChange={(e) => setSelectedBrands(e.target.value ? [e.target.value] : [])}
                  className="w-full appearance-none bg-[#F4F9FF] dark:bg-slate-800/80 border border-blue-900/10 dark:border-slate-700 text-[#003B73] dark:text-white text-xs font-semibold py-2.5 pl-3 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#006EDB]/20 cursor-pointer truncate"
                >
                  <option value="">Todas as marcas</option>
                  {availableBrands.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name} ({b.count})
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#003B73]/70 dark:text-slate-400 pointer-events-none stroke-[2.5]" />
              </div>
            </div>

            {/* 2. Tamanho */}
            <div>
              <div className="flex items-center space-x-1.5 text-xs font-bold text-[#003B73] dark:text-slate-200 mb-1.5">
                <Footprints className="w-3.5 h-3.5 text-[#006EDB]" />
                <span>Tamanho</span>
              </div>
              <div className="relative">
                <select
                  value={selectedSizes.length > 0 ? selectedSizes[0] : ''}
                  onChange={(e) => setSelectedSizes(e.target.value ? [e.target.value] : [])}
                  className="w-full appearance-none bg-[#F4F9FF] dark:bg-slate-800/80 border border-blue-900/10 dark:border-slate-700 text-[#003B73] dark:text-white text-xs font-semibold py-2.5 pl-3 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#006EDB]/20 cursor-pointer truncate"
                >
                  <option value="">Todos os tamanhos</option>
                  {availableSizes.map((size) => (
                    <option key={size} value={size}>
                      Tamanho {size}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#003B73]/70 dark:text-slate-400 pointer-events-none stroke-[2.5]" />
              </div>
            </div>

            {/* 3. Categoria */}
            <div>
              <div className="flex items-center space-x-1.5 text-xs font-bold text-[#003B73] dark:text-slate-200 mb-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-[#006EDB]" />
                <span>Categoria</span>
              </div>
              <div className="relative">
                <select
                  value={currentCategoryValue}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full appearance-none bg-[#F4F9FF] dark:bg-slate-800/80 border border-blue-900/10 dark:border-slate-700 text-[#003B73] dark:text-white text-xs font-semibold py-2.5 pl-3 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#006EDB]/20 cursor-pointer truncate"
                >
                  <option value="TODOS">Todas as categorias</option>
                  <option value="feminino">Feminino</option>
                  <option value="masculino">Masculino</option>
                  <option value="infantil-feminino">Infantil Feminino</option>
                  <option value="infantil-masculino">Infantil Masculino</option>
                  <option value="infantil">Infantil & Bebê</option>
                  <option value="unissex">Unissex</option>
                  <option value="calcados">Calçados</option>
                  <option value="acessorios">Bolsas & Acessórios</option>
                  <option value="cosmeticos">Cosméticos & Beleza</option>
                  <option value="perfumes">Perfumes</option>
                  <option value="confeccoes">Moda & Confecções</option>
                  <option value="novidades">Lançamentos</option>
                  <option value="ofertas">Ofertas & Saldão</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#003B73]/70 dark:text-slate-400 pointer-events-none stroke-[2.5]" />
              </div>
            </div>

            {/* 4. Ordenar por */}
            <div>
              <div className="flex items-center space-x-1.5 text-xs font-bold text-[#003B73] dark:text-slate-200 mb-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#006EDB]" />
                <span>Ordenar por</span>
              </div>
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full appearance-none bg-[#F4F9FF] dark:bg-slate-800/80 border border-blue-900/10 dark:border-slate-700 text-[#003B73] dark:text-white text-xs font-semibold py-2.5 pl-3 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#006EDB]/20 cursor-pointer truncate"
                >
                  <option value="relevant">Mais Relevantes</option>
                  <option value="price-asc">Menor Preço</option>
                  <option value="price-desc">Maior Preço</option>
                  <option value="launches">Lançamentos</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#003B73]/70 dark:text-slate-400 pointer-events-none stroke-[2.5]" />
              </div>
            </div>
          </div>

          {/* Subcategorias */}
          {availableSubcategories.length > 0 && (
            <div className="pt-3.5 mt-2 border-t border-blue-900/10 dark:border-slate-800">
              <div className="flex items-center space-x-1.5 text-xs font-bold text-[#003B73] dark:text-slate-200 mb-2.5">
                <LayoutGrid className="w-3.5 h-3.5 text-[#006EDB]" />
                <span>Subcategorias</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 min-[390px]:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubcategory('TODAS');
                    if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    !activeSubcategory || activeSubcategory === 'TODAS'
                      ? isOutubroRosa
                        ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white border-[#EC4899] shadow-xs'
                        : 'bg-[#0071E3] text-white border-[#0071E3] shadow-xs'
                      : isOutubroRosa
                      ? 'bg-white text-[#9D174D] border-pink-200 hover:border-[#EC4899] hover:bg-pink-50'
                      : 'bg-white dark:bg-slate-800 text-[#006EDB] dark:text-blue-300 border-blue-200/80 dark:border-slate-700 hover:border-[#0071E3] hover:bg-blue-50/50'
                  }`}
                >
                  Todas ({totalParentCategoryCount})
                </button>

                {availableSubcategories.map((sub) => {
                  const isActive = activeSubcategory
                    ? (activeSubcategory.toLowerCase() === sub.name.toLowerCase() || isSubcategoryMatch({ name: sub.name } as any, activeSubcategory))
                    : false;

                  return (
                    <button
                      key={sub.name}
                      type="button"
                      onClick={() => {
                        setSelectedSubcategory(sub.name);
                        if (setGlobalSubcategory) setGlobalSubcategory(sub.name);
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                        isActive
                          ? isOutubroRosa
                            ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white border-[#EC4899] shadow-xs'
                            : 'bg-[#0071E3] text-white border-[#0071E3] shadow-xs'
                          : isOutubroRosa
                          ? 'bg-white text-[#9D174D] border-pink-200 hover:border-[#EC4899] hover:bg-pink-50'
                          : 'bg-white dark:bg-slate-800 text-[#006EDB] dark:text-blue-300 border-blue-200/80 dark:border-slate-700 hover:border-[#0071E3] hover:bg-blue-50/50'
                      }`}
                    >
                      {sub.name} <span className="opacity-75 font-normal">({sub.count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* BARRA DE SELEÇÃO RÁPIDA DE SUBCATEGORIAS (APENAS DESKTOP) */}
        {availableSubcategories.length > 0 && (
          <div className="hidden lg:flex flex-wrap items-center gap-2 pt-1 pb-1">
            <span className="text-xs font-bold text-[#003B73] mr-1">Subcategorias:</span>
            <button
              onClick={() => {
                setSelectedSubcategory('TODAS');
                if (setGlobalSubcategory) setGlobalSubcategory('TODAS');
              }}
              className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer shadow-2xs border ${
                !activeSubcategory
                  ? isOutubroRosa
                    ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white border-[#EC4899]'
                    : 'bg-[#003B73] text-white border-[#003B73]'
                  : isOutubroRosa
                  ? 'bg-white text-[#9D174D] border-pink-900/15 hover:border-[#EC4899] hover:bg-pink-50'
                  : 'bg-white text-[#003B73] border-blue-900/15 hover:border-[#006EDB] hover:bg-blue-50'
              }`}
            >
              Todas ({totalParentCategoryCount})
            </button>

            {availableSubcategories.map(sub => {
              const isActive = activeSubcategory
                ? (activeSubcategory.toLowerCase() === sub.name.toLowerCase() || isSubcategoryMatch({ name: sub.name } as any, activeSubcategory))
                : false;
              return (
                <button
                  key={sub.name}
                  onClick={() => {
                    setSelectedSubcategory(sub.name);
                    if (setGlobalSubcategory) setGlobalSubcategory(sub.name);
                  }}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer shadow-2xs border ${
                    isActive
                      ? isOutubroRosa
                        ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white border-[#EC4899]'
                        : 'bg-[#003B73] text-white border-[#003B73]'
                      : isOutubroRosa
                      ? 'bg-white text-[#9D174D] border-pink-900/15 hover:border-[#EC4899] hover:bg-pink-50'
                      : 'bg-white text-[#00509E] border-blue-900/15 hover:border-[#006EDB] hover:bg-blue-50'
                  }`}
                >
                  {sub.name} <span className="opacity-75 font-normal">({sub.count})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* PÍLULAS DOS FILTROS ATIVOS PARA REMOÇÃO RÁPIDA (DESKTOP) */}
        {(hasActiveFilters || Boolean(searchQuery && searchQuery.trim())) && (
          <div className="hidden lg:flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-[#DDF1FF]/60 border border-blue-900/10">
            <span className="text-xs font-bold text-[#003B73] flex items-center space-x-1 mr-1">
              <Filter className="h-3.5 w-3.5 text-[#006EDB]" />
              <span>Filtros ativos:</span>
            </span>

            {searchQuery && searchQuery.trim() && (
              <span className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-[#006EDB] text-white border border-[#006EDB] text-xs font-bold shadow-2xs">
                <span>Busca: "{searchQuery.trim()}"</span>
                <button onClick={() => setSearchQuery?.('')} className="hover:text-amber-200 cursor-pointer ml-1" title="Limpar busca">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}

            {selectedBrands.map(b => (
              <span key={b} className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-white text-[#003B73] border border-blue-900/20 text-xs font-bold shadow-2xs">
                <span>Marca: {b}</span>
                <button onClick={() => toggleBrandFilter(b)} className="hover:text-rose-600 cursor-pointer ml-1">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}

            {selectedSizes.map(s => (
              <span key={s} className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-white text-[#003B73] border border-blue-900/20 text-xs font-bold shadow-2xs">
                <span>Tam: {s}</span>
                <button onClick={() => toggleSizeFilter(s)} className="hover:text-rose-600 cursor-pointer ml-1">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}

            {priceRange !== 'all' && (
              <span className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-white text-[#003B73] border border-blue-900/20 text-xs font-bold shadow-2xs">
                <span>Preço filtrado</span>
                <button onClick={() => setPriceRange('all')} className="hover:text-rose-600 cursor-pointer ml-1">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}

            {onlySale && (
              <span className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-white text-[#003B73] border border-blue-900/20 text-xs font-bold shadow-2xs">
                <span>Em promoção</span>
                <button onClick={() => setOnlySale(false)} className="hover:text-rose-600 cursor-pointer ml-1">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}

            <button
              onClick={clearAllFilters}
              className="text-xs font-bold text-rose-600 hover:underline cursor-pointer ml-auto"
            >
              Limpar Todos
            </button>
          </div>
        )}

        {/* TAG DE BUSCA ATIVA NO MOBILE (SE HOUVER BUSCA DIGITADA NO HEADER) */}
        {Boolean(searchQuery && searchQuery.trim()) && (
          <div className="lg:hidden flex items-center justify-between p-2.5 px-3.5 rounded-2xl bg-[#DDF1FF] dark:bg-slate-800 border border-blue-900/10 dark:border-slate-700 text-xs font-bold text-[#003B73] dark:text-white">
            <span className="flex items-center space-x-1.5">
              <Filter className="h-3.5 w-3.5 text-[#006EDB]" />
              <span>Busca ativa: "{searchQuery.trim()}"</span>
            </span>
            <button
              onClick={() => setSearchQuery?.('')}
              className="p-1 rounded-full hover:bg-white/80 text-rose-600 cursor-pointer transition-colors"
              title="Limpar busca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* GRID DE FILTROS LATERAL + GRID DE PRODUTOS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* BARRA LATERAL FIXA DE FILTROS EM DESKTOP */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-28 bg-white p-5 rounded-3xl border border-blue-900/10 shadow-md">
            <FilterSidebarContent />
          </aside>

          {/* ÁREA PRINCIPAL DOS CARDS DE PRODUTO OU SEÇÕES DE OFERTAS */}
          <main className="lg:col-span-9 space-y-6">
            {config.isDealsPage ? (
              <div className="space-y-10">
                {/* BARRA DE NAVEGAÇÃO E SELEÇÃO DE SEÇÕES DA PÁGINA DE OFERTAS */}
                <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-3xl ${
                  isOutubroRosa
                    ? 'bg-pink-50 border border-pink-900/15 shadow-sm'
                    : 'bg-[#EEF8FF] border border-blue-900/10 shadow-sm'
                }`}>
                  <div className="flex items-center space-x-2">
                    <Tag className={`h-4 w-4 ${storeThemeTokens.isBlackFriday ? 'text-amber-400' : isOutubroRosa ? 'text-[#EC4899]' : 'text-[#006EDB]'}`} />
                    <span className="text-xs font-black text-[#003B73] uppercase tracking-wider">
                      Seções em Destaque
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      onClick={() => setOffersSectionTab('all')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        offersSectionTab === 'all'
                          ? isOutubroRosa
                            ? 'bg-gradient-to-r from-[#EC4899] to-[#F472B6] text-white shadow-xs'
                            : 'bg-[#003B73] text-white shadow-xs'
                          : isOutubroRosa
                          ? 'bg-white text-[#9D174D] border border-pink-900/15 hover:bg-pink-50'
                          : 'bg-white text-[#003B73] border border-blue-900/10 hover:bg-[#DDF1FF]'
                      }`}
                    >
                      Ver Todas ({filteredItems.length})
                    </button>

                    {/* SÓ RENDERIZA O BOTÃO DO SALDÃO SE ELE ESTIVER ATIVADO */}
                    {saldaoConfig?.enabled && (
                      <button
                        onClick={() => setOffersSectionTab('saldao')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          offersSectionTab === 'saldao'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-white text-[#003B73] border border-blue-900/10 hover:bg-rose-50'
                        }`}
                      >
                        Saldão ({saldaoItems.length})
                      </button>
                    )}

                    <button
                      onClick={() => setOffersSectionTab('promotions')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        offersSectionTab === 'promotions'
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : 'bg-white text-[#003B73] border border-blue-900/10 hover:bg-amber-50'
                      }`}
                    >
                      🏷️ {activeCampaignsWithProducts.length === 1 
                        ? (activeCampaignsWithProducts[0].campaign.headerLabel || activeCampaignsWithProducts[0].campaign.title)
                        : 'Ofertas'} ({promoCampaignItems.length})
                    </button>
                  </div>
                </div>

                {/* BLOCO DO SALDÃO DE CALÇADOS DE ESTOQUE BAIXO (APENAS SE ATIVADO) */}
                {saldaoConfig?.enabled && (offersSectionTab === 'all' || offersSectionTab === 'saldao') && (
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-rose-500/10 border border-rose-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="px-2 py-0.5 text-[9px] font-black rounded bg-rose-600 text-white uppercase tracking-wider animate-pulse">
                            Estoque Baixo
                          </span>
                          <span className="text-xs font-extrabold text-rose-600">
                            {saldaoConfig?.tagLabel ? `${saldaoConfig.tagLabel} Exclusivo` : 'Saldão Exclusivo'}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-black text-[#003B73] tracking-tight flex items-center space-x-2">
                          <span>{saldaoConfig?.tagLabel ? `${saldaoConfig.tagLabel.toUpperCase()} DE CALÇADOS - ÚLTIMAS UNIDADES` : 'SALDÃO DE CALÇADOS - ÚLTIMAS UNIDADES'}</span>
                        </h3>
                        <p className="text-xs text-[#52708F]">
                          Calçados com 5 ou menos pares em estoque com descontos de liquidação por tempo limitado!
                        </p>
                      </div>

                      <span className="px-3 py-1 rounded-xl bg-white border border-rose-500/30 text-rose-600 font-extrabold text-xs shrink-0">
                        {saldaoItems.length} {saldaoItems.length === 1 ? 'modelo no saldão' : 'modelos no saldão'}
                      </span>
                    </div>

                    {saldaoItems.length === 0 ? (
                      <div className="text-center py-6 p-4 rounded-2xl border border-blue-900/10 bg-white text-xs text-[#52708F]">
                        Nenhum calçado disponível no Saldão com os filtros atuais.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                        {saldaoItems.map((prod) => (
                          <ProductCard
                            key={prod.id}
                            product={prod}
                            theme={theme}
                            isFavorite={favorites.includes(prod.id)}
                            onToggleFavorite={toggleFavorite}
                            onViewDetails={handleVerDetalhes}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* BLOCO DE CAMPANHAS PROMOCIONAIS COM NOME DA OFERTA/CAMPANHA */}
                {(offersSectionTab === 'all' || offersSectionTab === 'promotions' || !saldaoConfig?.enabled) && (
                  <div className={`space-y-8 ${saldaoConfig?.enabled ? 'pt-6 border-t border-blue-900/10' : ''}`}>
                    {activeCampaignsWithProducts.length > 0 ? (
                      activeCampaignsWithProducts.map(({ campaign, products: campProducts }) => {
                        const isPct = campaign.discountType === 'percentage';
                        const valV = campaign.discountValueVista !== undefined ? campaign.discountValueVista : campaign.discountValue;
                        const valP = campaign.discountValuePrazo !== undefined ? campaign.discountValuePrazo : campaign.discountValue;
                        const labelText = valV !== valP
                          ? (isPct ? `-${valV}% À Vista • -${valP}% A Prazo` : `-R$ ${valV.toFixed(2)} À Vista • -R$ ${valP.toFixed(2)} A Prazo`)
                          : (isPct ? `-${valV}% OFF` : `-R$ ${valV.toFixed(2)} OFF`);

                        const bannerStyle = campaign.tagColor ? {
                          background: `linear-gradient(135deg, ${campaign.tagColor}15, ${campaign.tagColorEnd || campaign.tagColor}15)`,
                          borderColor: `${campaign.tagColor}40`,
                        } : undefined;

                        const badgeStyle = campaign.tagColor ? {
                          background: `linear-gradient(135deg, ${campaign.tagColor}, ${campaign.tagColorEnd || campaign.tagColor})`,
                          color: campaign.tagTextColor || '#FFFFFF',
                        } : undefined;

                        return (
                          <div key={campaign.id} className="space-y-4">
                            <div 
                              style={bannerStyle}
                              className={`p-5 rounded-2xl ${
                                !campaign.tagColor 
                                  ? 'bg-gradient-to-r from-amber-500/10 via-amber-400/10 to-amber-500/10 border border-amber-500/30' 
                                  : 'border shadow-xs'
                              } flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center space-x-2">
                                  <span 
                                    style={badgeStyle}
                                    className={`px-2 py-0.5 text-[9px] font-black rounded ${!campaign.tagColor ? 'bg-amber-500 text-slate-950' : 'text-white'} uppercase tracking-wider animate-bounce`}
                                  >
                                    {(campaign.tagLabel || 'Oferta Especial').toUpperCase()}
                                  </span>
                                  <span className="text-xs font-extrabold text-amber-600">
                                    {labelText}
                                  </span>
                                </div>
                                <h3 className="text-lg sm:text-xl font-black text-[#003B73] tracking-tight">
                                  🏷️ {(campaign.headerLabel || campaign.title).toUpperCase()}
                                </h3>
                                <p className="text-xs text-[#52708F]">
                                  {campaign.description || 'Produtos participantes desta oferta com descontos imperdíveis por tempo limitado.'}
                                </p>
                              </div>

                              <span className="px-3 py-1 rounded-xl bg-white border border-amber-500/30 text-amber-700 font-extrabold text-xs shrink-0">
                                {campProducts.length} {campProducts.length === 1 ? 'produto na oferta' : 'produtos na oferta'}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                              {campProducts.map((prod) => (
                                <ProductCard
                                  key={prod.id}
                                  product={prod}
                                  theme={theme}
                                  isFavorite={favorites.includes(prod.id)}
                                  onToggleFavorite={toggleFavorite}
                                  onViewDetails={handleVerDetalhes}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-400/10 to-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center space-x-2">
                              <span className="px-2 py-0.5 text-[9px] font-black rounded bg-amber-500 text-slate-950 uppercase tracking-wider animate-bounce">
                                OFERTAS ESPECIAIS
                              </span>
                              <span className="text-xs font-extrabold text-amber-600">Campanhas Ativas</span>
                            </div>
                            <h3 className="text-lg sm:text-xl font-black text-[#003B73] tracking-tight">
                              🏷️ OFERTAS PROMOCIONAIS
                            </h3>
                            <p className="text-xs text-[#52708F]">
                              Produtos participando de campanhas com descontos promocionais exclusivos e vigentes.
                            </p>
                          </div>

                          <span className="px-3 py-1 rounded-xl bg-white border border-amber-500/30 text-amber-700 font-extrabold text-xs shrink-0">
                            {promoCampaignItems.length} {promoCampaignItems.length === 1 ? 'produto em oferta' : 'produtos em oferta'}
                          </span>
                        </div>

                        {promoCampaignItems.length === 0 ? (
                          <div className="text-center py-6 p-4 rounded-2xl border border-blue-900/10 bg-white text-xs text-[#52708F]">
                            Nenhuma oferta promocional disponível com os filtros atuais.
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                            {promoCampaignItems.map((prod) => (
                              <ProductCard
                                key={prod.id}
                                product={prod}
                                theme={theme}
                                isFavorite={favorites.includes(prod.id)}
                                onToggleFavorite={toggleFavorite}
                                onViewDetails={handleVerDetalhes}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-16 text-center border rounded-3xl bg-white border-blue-900/10 text-[#003B73] shadow-md space-y-4">
                <Filter className="h-10 w-10 text-[#006EDB] mx-auto opacity-50" />
                <p className="text-sm font-bold text-[#003B73]">
                  Nenhum produto encontrado com os filtros selecionados.
                </p>
                <p className="text-xs text-[#52708F] max-w-sm mx-auto">
                  Tente desmarcar algumas marcas ou tamanhos para visualizar mais modelos da coleção.
                </p>
                <button 
                  onClick={clearAllFilters}
                  className="bg-[#003B73] text-white text-xs font-extrabold px-6 py-3 uppercase tracking-wider hover:bg-[#002850] transition-all cursor-pointer rounded-full shadow-xs"
                >
                  Limpar Filtros
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {filteredItems.map((prod) => (
                  <ProductCard
                    key={prod.id}
                    product={prod}
                    theme={theme}
                    isFavorite={favorites.includes(prod.id)}
                    onToggleFavorite={toggleFavorite}
                    onViewDetails={handleVerDetalhes}
                  />
                ))}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* MODAL / DRAWER SLIDE-OVER DE FILTROS PARA MOBILE */}
      {isMobileFilterOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden lg:hidden">
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity" 
            onClick={() => setIsMobileFilterOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-xs bg-white shadow-2xl p-6 overflow-y-auto flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-blue-900/10">
                  <h2 className="text-base font-extrabold text-[#003B73]">Filtros do Catálogo</h2>
                  <button 
                    onClick={() => setIsMobileFilterOpen(false)}
                    className="p-2 rounded-full hover:bg-blue-50 text-[#003B73] cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <FilterSidebarContent />
              </div>

              <div className="pt-6 border-t border-blue-900/10">
                <button
                  onClick={() => setIsMobileFilterOpen(false)}
                  className="w-full py-3 rounded-full bg-[#003B73] text-white text-xs font-extrabold uppercase tracking-wider shadow-md hover:bg-[#002850]"
                >
                  Ver {filteredItems.length} Modelos
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
