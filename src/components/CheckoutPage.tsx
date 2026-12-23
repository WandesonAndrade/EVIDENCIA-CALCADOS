import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { resolveEffectiveProductPrices, resolveLiveProduct, resolvePriceForPaymentMethod } from '../utils/productPricing';
import { UserProfile, SavedAddress, PaymentStatus } from '../types';
import { firebaseAuthService } from '../services/firebaseAuthService';
import { CompleteProfileModal } from './CompleteProfileModal';
import { PaymentForm } from './PaymentForm';
import { 
  CheckCircle2, Truck, ShoppingBag, CreditCard, 
  ShieldCheck, MapPin, MessageSquare, User, Edit3, Plus, Loader2, ArrowLeft, Lock, Package, Store, Trash2, AlertCircle
} from 'lucide-react';
import { motion } from 'motion/react';
import { cepService } from '../services/cepService';
import { ShippingCalculator } from './common/ShippingCalculator';
import { IShippingOption } from '../services/shipping/shippingProvider.interface';
import { boxService, IShippingBox, INITIAL_SHIPPING_BOXES } from '../services/boxService';
import { shippingConfigService, ShippingSettings, DEFAULT_SHIPPING_SETTINGS } from '../services/shipping/shippingConfigService';
import { isProfileIncomplete } from '../App';
import { getUfFromCep } from '../utils/orderUtils';
import { isUrbanCaxias } from '../utils/localDelivery';
import { extractStreetName } from '../utils/addressUtils';

export const CheckoutPage: React.FC = () => {
  const { 
    currentUser, 
    updateUserProfile, 
    theme, 
    sellers = [], 
    cart,
    products = [],
    removeFromCart,
    clearCart,
    setCurrentView,
    createOrder,
    addToast,
    pricingConfig,
    saldaoConfig,
    promotions = []
  } = useApp();
  
  const isDark = theme === 'dark';

  const [isProcessing, setIsProcessing] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<any | null>(null);
  const [deliveryType, setDeliveryType] = useState<'Entrega no Endereço' | 'Retirada na Loja'>('Entrega no Endereço');

  // Se não houver carrinho, redireciona para a home
  useEffect(() => {
    if (cart.length === 0 && !createdOrder) {
      setCurrentView('home');
    }
  }, [cart.length, createdOrder, setCurrentView]);

  // Estado para edição de dados do perfil e gestão de múltiplos endereços
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('default');
  const [selectedShippingOption, setSelectedShippingOption] = useState<IShippingOption | null>(null);
  const [shippingBoxes, setShippingBoxes] = useState<IShippingBox[]>(INITIAL_SHIPPING_BOXES);
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings>(DEFAULT_SHIPPING_SETTINGS);

  useEffect(() => {
    shippingConfigService.getSettings().then(setShippingSettings);
    const unsubscribe = shippingConfigService.subscribeSettings(setShippingSettings);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    boxService.getShippingBoxes().then((boxes) => {
      if (boxes && boxes.length > 0) setShippingBoxes(boxes);
    }).catch(() => {});
  }, []);

  const defaultCheckoutBox = React.useMemo(() => {
    return shippingBoxes.find((b) => b.isDefault) || shippingBoxes[0] || INITIAL_SHIPPING_BOXES[0];
  }, [shippingBoxes]);

  const suggestedCartBox = React.useMemo(() => {
    return boxService.suggestBoxForOrderItems(cart || [], shippingBoxes, products).box;
  }, [cart, shippingBoxes, products]);
  const [isAddingNewAddress, setIsAddingNewAddress] = useState<boolean>(false);
  const [newAddrForm, setNewAddrForm] = useState({
    label: '',
    rua: '',
    numero: '',
    bairro: '',
    cidade: 'Caxias',
    uf: 'MA',
    complemento: ''
  });

  const [checkoutCep, setCheckoutCep] = useState<string>('');
  const [isLoadingCheckoutCep, setIsLoadingCheckoutCep] = useState<boolean>(false);

  const handleCheckoutCepChange = async (val: string) => {
    const raw = val.replace(/\D/g, '');
    let formatted = raw;
    if (raw.length > 5) {
      formatted = `${raw.slice(0, 5)}-${raw.slice(5, 8)}`;
    }
    setCheckoutCep(formatted);

    if (raw.length === 8) {
      setIsLoadingCheckoutCep(true);
      const res = await cepService.fetchAddressByCep(raw);
      setIsLoadingCheckoutCep(false);
      const autoUf = getUfFromCep(raw);
      if (res) {
        if (res.suggestedCep && res.suggestedCep.replace(/\D/g, '') !== raw) {
          const cleanSug = res.suggestedCep.replace(/\D/g, '');
          const formattedSuggested = cleanSug.length === 8
            ? `${cleanSug.slice(0, 5)}-${cleanSug.slice(5, 8)}`
            : res.suggestedCep;
          setCheckoutCep(formattedSuggested);
        }
        setNewAddrForm(prev => ({
          ...prev,
          rua: extractStreetName(res.logradouro) || prev.rua,
          bairro: res.bairro || prev.bairro,
          cidade: res.localidade || prev.cidade,
          uf: res.uf || autoUf || prev.uf
        }));
        if (res.localidade && res.localidade !== 'Caxias') {
          setOtherCityName(res.localidade);
        }
      } else {
        setNewAddrForm(prev => ({
          ...prev,
          uf: autoUf || prev.uf
        }));
      }
    }
  };

  const [otherCityName, setOtherCityName] = useState<string>(
    (currentUser?.cidade && currentUser.cidade !== 'Caxias') ? currentUser.cidade : ''
  );

  // Lista normalizada de todos os endereços salvos
  const defaultAddress: SavedAddress = {
    id: 'default',
    label: 'Endereço Cadastrado',
    rua: extractStreetName(currentUser?.endereco || ''),
    numero: currentUser?.numero || 'S/N',
    bairro: currentUser?.bairro || 'Centro',
    cidade: currentUser?.cidade || 'Caxias',
    uf: currentUser?.uf || 'MA',
    cep: currentUser?.cep || '',
  };

  const userSavedList: SavedAddress[] = currentUser?.savedAddresses || [];
  const allAddresses: SavedAddress[] = defaultAddress.rua 
    ? [defaultAddress, ...userSavedList]
    : userSavedList;

  // CEP ativo derivado do endereço selecionado — usado como key e initialPostalCode do ShippingCalculator
  const shippingAddr = allAddresses.find(a => a.id === selectedAddressId) || allAddresses[0];
  const activeCep = (shippingAddr?.cep || checkoutCep || currentUser?.cep || '65606-020').replace(/\D/g, '');

  // Sincroniza cidade e verifica se o cliente possui endereço salvo ao abrir
  useEffect(() => {
    if (currentUser?.cidade && currentUser.cidade !== 'Caxias') {
      setOtherCityName(currentUser.cidade);
    }
    if (allAddresses.length === 0) {
      setIsAddingNewAddress(true);
    }
  }, [currentUser, allAddresses.length]);

  const handleSaveNewAddress = async () => {
    if (!newAddrForm.rua.trim() || !newAddrForm.bairro.trim()) {
      alert('Por favor, informe a Rua e o Bairro do novo endereço.');
      return;
    }

    const cleanCep = checkoutCep.replace(/\D/g, '');
    const autoUf = getUfFromCep(cleanCep);
    const targetUf = (newAddrForm.uf.trim() || autoUf || 'MA').toUpperCase();
    const targetCity = newAddrForm.cidade.trim() || otherCityName.trim() || (targetUf === 'PI' ? 'Teresina' : 'Caxias');

    const newAddrObj: SavedAddress = {
      id: 'addr_' + Date.now(),
      label: newAddrForm.label.trim() || (allAddresses.length === 0 ? 'Endereço Principal' : `Endereço ${allAddresses.length + 1}`),
      rua: newAddrForm.rua.trim(),
      numero: newAddrForm.numero.trim() || 'S/N',
      bairro: newAddrForm.bairro.trim(),
      cidade: targetCity,
      uf: targetUf,
      cep: cleanCep || undefined,
      complemento: newAddrForm.complemento.trim(),
    };

    const updatedAddresses = [...(currentUser?.savedAddresses || []), newAddrObj];
    const isFirstAddress = !currentUser?.endereco;

    const profileDataToSave: Partial<UserProfile> = {
      savedAddresses: updatedAddresses
    };

    if (isFirstAddress) {
      profileDataToSave.endereco = newAddrObj.rua;
      profileDataToSave.numero = newAddrObj.numero;
      profileDataToSave.bairro = newAddrObj.bairro;
      profileDataToSave.cidade = newAddrObj.cidade;
      profileDataToSave.uf = newAddrObj.uf;
    }

    try {
      await updateUserProfile(profileDataToSave);
      setSelectedAddressId(newAddrObj.id);
      setIsAddingNewAddress(false);
      setNewAddrForm({
        label: '',
        rua: '',
        numero: '',
        bairro: '',
        cidade: 'Caxias',
        uf: 'MA',
        complemento: ''
      });
    } catch (error) {
      console.error("Erro ao salvar endereço:", error);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!confirm('Deseja realmente remover este endereço da sua lista?')) return;

    const currentSaved = currentUser?.savedAddresses || [];
    const updated = currentSaved.filter(a => a.id !== addressId);

    try {
      await updateUserProfile({ savedAddresses: updated });
      if (selectedAddressId === addressId) {
        setSelectedAddressId('default');
        setSelectedShippingOption(null);
      }
    } catch (err) {
      console.error('Erro ao excluir endereço:', err);
    }
  };

  const [onlineTab, setOnlineTab] = useState<'pix' | 'credit'>('pix');
  const [currentPixPaymentId, setCurrentPixPaymentId] = useState<string | number | undefined>(undefined);
  const [installments, setInstallments] = useState<number>(1);
  const [selectedSellerName, setSelectedSellerName] = useState<string>('Atendimento Direto da Loja');
  const [teamSellers, setTeamSellers] = useState<UserProfile[]>([]);
  
  const paymentMethod = onlineTab === 'pix' ? 'Pix' : 'Cartão de Crédito';

  useEffect(() => {
    let isMounted = true;
    firebaseAuthService.getActiveSellers().then((members) => {
      if (isMounted && members && members.length > 0) {
        setTeamSellers(members);
      }
    });
    return () => { isMounted = false; };
  }, []);

  if (!currentUser) {
    // Evitar render no curto espaço de redirecionamento do useEffect
    return null;
  }

  const priceCtx = { pricingConfig, saldaoConfig, promotions };

  const getCalculatedPrice = (item: any, pMethod: string) => {
    const liveProd = resolveLiveProduct(item.product, products);
    return resolvePriceForPaymentMethod(liveProd, pMethod, priceCtx);
  };

  // Preço Base
  const subtotal = cart.reduce((sum, item) => sum + getCalculatedPrice(item, paymentMethod) * item.quantity, 0);
  const originalSubtotal = cart.reduce((sum, item) => {
    const liveProd = resolveLiveProduct(item.product, products);
    const calcPrice = resolvePriceForPaymentMethod(liveProd, paymentMethod, priceCtx);
    const eff = resolveEffectiveProductPrices(liveProd, priceCtx);
    const refOriginal = eff.originalPrice ?? eff.tabela;
    const origPrice = refOriginal && refOriginal > calcPrice
      ? refOriginal
      : calcPrice;
    return sum + origPrice * item.quantity;
  }, 0);
  const totalDiscount = originalSubtotal - subtotal;
  
  const activeSubtotal = subtotal;

  const activeAddressObj = allAddresses.find(a => a.id === selectedAddressId) || allAddresses[0] || defaultAddress;

  const isCaxiasCity = isUrbanCaxias({
    cep: activeCep,
    city: activeAddressObj?.cidade || otherCityName || currentUser?.cidade,
    uf: activeAddressObj?.uf || currentUser?.uf,
  });

  const isExternalDeliveryBlocked =
    deliveryType === 'Entrega no Endereço' &&
    !shippingSettings.allowExternalShipping &&
    !isCaxiasCity;

  const freightCost = (deliveryType === 'Retirada na Loja' || isExternalDeliveryBlocked)
    ? 0
    : selectedShippingOption
    ? selectedShippingOption.price
    : (isCaxiasCity ? (activeSubtotal > 100 ? 0 : 10.00) : 0);
  
  const todayStr = new Date().toISOString().split('T')[0];
  const isCashbackValid = Boolean(
    currentUser?.cashbackBalance && 
    currentUser.cashbackBalance > 0 && 
    (!currentUser.cashbackValidUntil || currentUser.cashbackValidUntil >= todayStr)
  );
  const cashbackDiscount = isCashbackValid ? Math.min(currentUser.cashbackBalance || 0, activeSubtotal + freightCost) : 0;
  const grandTotal = Math.max(0, activeSubtotal + freightCost - cashbackDiscount);

  const pixSubtotal = cart.reduce((sum, item) => sum + getCalculatedPrice(item, 'Pix') * item.quantity, 0);
  const creditSubtotal = cart.reduce((sum, item) => sum + getCalculatedPrice(item, 'Cartão de Crédito') * item.quantity, 0);
  const pixCashback = isCashbackValid ? Math.min(currentUser.cashbackBalance || 0, pixSubtotal + freightCost) : 0;
  const creditCashback = isCashbackValid ? Math.min(currentUser.cashbackBalance || 0, creditSubtotal + freightCost) : 0;
  const pixGrandTotal = Math.max(0, pixSubtotal + freightCost - pixCashback);
  const creditGrandTotal = Math.max(0, creditSubtotal + freightCost - creditCashback);

  const handleConfirmOrder = async (
    pixPaymentId?: number | string,
    customPaymentStatus?: PaymentStatus,
    approvedInstallments?: number
  ) => {
    // 0. Bloqueio de entregas para fora de Caxias quando desativadas
    if (isExternalDeliveryBlocked) {
      addToast(
        'Entrega Indisponível',
        'No momento, entregas para fora de Caxias - MA estão temporariamente suspensas. Escolha a opção "Retirada na Loja" para concluir sua compra.',
        'warning'
      );
      return;
    }

    // 1. Bloqueio de Frete Estimado (conforme diretriz: estimativa sem chegar a compra)
    if (deliveryType !== 'Retirada na Loja' && selectedShippingOption?.estimated) {
      addToast(
        'Frete Estimado Indisponível',
        'A cotação oficial da transportadora está temporariamente em contingência. Não é permitido concluir compras com frete estimado. Recalcule o frete ou selecione Retirada na Loja.',
        'error'
      );
      return;
    }

    // 2. Validação obrigatória de dados completos do cliente para entregas
    if (deliveryType !== 'Retirada na Loja') {
      const cleanCpf = (currentUser.cpf || '').replace(/\D/g, '');
      const cleanPhone = (currentUser.telefone || '').replace(/\D/g, '');
      const street = extractStreetName(activeAddressObj?.rua || currentUser.endereco || '').trim();
      const num = (activeAddressObj?.numero || currentUser.numero || '').trim();
      const district = (activeAddressObj?.bairro || currentUser.bairro || '').trim();

      const missing: string[] = [];
      if (!cleanCpf || cleanCpf.length !== 11) missing.push('CPF válido');
      if (!cleanPhone || cleanPhone.length < 10) missing.push('Telefone com DDD');
      if (!street) missing.push('Rua/Endereço');
      if (!num || num.toUpperCase() === 'S/N') missing.push('Número do endereço');
      if (!district) missing.push('Bairro');

      if (missing.length > 0) {
        addToast(
          'Complete seu Cadastro',
          `Para entrega, precisamos que complete: ${missing.join(', ')}.`,
          'warning'
        );
        setIsProfileModalOpen(true);
        return;
      }
    }

    const selectedInstallments = paymentMethod === 'Cartão de Crédito' ? (approvedInstallments || installments) : 1;

    const effectiveCep = (activeAddressObj?.cep || checkoutCep || currentUser?.cep || '65600060').replace(/\D/g, '');
    const autoUf = getUfFromCep(effectiveCep);
    const activeUf = (activeAddressObj?.uf && activeAddressObj.uf.length === 2 && activeAddressObj.uf.toUpperCase() === autoUf)
      ? activeAddressObj.uf.toUpperCase()
      : (autoUf || currentUser?.uf || 'MA');

    const activeCity = activeAddressObj?.cidade || otherCityName || (activeUf === 'PI' ? 'Teresina' : (currentUser?.cidade || 'Caxias'));

    const formattedAddress = deliveryType === 'Retirada na Loja'
      ? 'Retirada na Loja: Rua Afonso Pena, 295 - Centro, Caxias - MA'
      : `${activeAddressObj?.rua || ''}, Nº ${activeAddressObj?.numero || 'S/N'} - ${activeAddressObj?.bairro || ''}, ${activeCity}/${activeUf}${effectiveCep ? ` (CEP: ${effectiveCep})` : ''}`;

    try {
      setIsProcessing(true);
      const determinedPaymentStatus: PaymentStatus = customPaymentStatus || (
        paymentMethod === 'Pix' ? 'Pendente' : 'Confirmado'
      );
      const determinedStatus = determinedPaymentStatus === 'Confirmado' ? 'Confirmado' : 'Pendente';

      const order = await createOrder(currentUser.name, currentUser.email, {
        paymentMethod,
        deliveryType,
        deliveryMode: deliveryType === 'Retirada na Loja'
          ? 'PICKUP'
          : (selectedShippingOption?.id === 'entrega-propria-caxias' || isUrbanCaxias({ cep: effectiveCep, city: activeCity, uf: activeUf }))
            ? 'LOCAL'
            : 'MELHOR_ENVIO',
        installments: selectedInstallments,
        sellerName: selectedSellerName !== 'Atendimento Direto da Loja' ? selectedSellerName : undefined,
        customerPhone: currentUser.telefone || '',
        customerCpf: currentUser.cpf || '',
        customerCep: effectiveCep,
        customerNumero: activeAddressObj?.numero || currentUser.numero || 'S/N',
        customerBairro: activeAddressObj?.bairro || currentUser.bairro || 'Centro',
        city: activeCity,
        uf: activeUf,
        customerUf: activeUf,
        deliveryAddress: formattedAddress,
        freightCost: freightCost,
        shippingBoxId: suggestedCartBox.id,
        shippingBoxName: suggestedCartBox.name,
        shippingBoxDimensions: {
          height: suggestedCartBox.height,
          width: suggestedCartBox.width,
          length: suggestedCartBox.length,
          weight: suggestedCartBox.weight,
        },
        shippingServiceId: selectedShippingOption?.id,
        shippingServiceName: selectedShippingOption?.name,
        paymentStatus: determinedPaymentStatus,
        status: determinedStatus,
        paymentId: pixPaymentId,
      });

      clearCart();
      setCreatedOrder(order);
      window.open(order.whatsappUrl, '_blank');
    } catch (error) {
      console.error("Failed to finalize order:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  // TELA DE SUCESSO
  if (createdOrder) {
    return (
      <div className={`min-h-screen pt-20 px-4 ${isDark ? 'bg-[#050b18]' : 'bg-slate-50'}`}>
        <div className="max-w-xl mx-auto py-10">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`p-8 sm:p-10 rounded-3xl border backdrop-blur-xl text-center space-y-6 shadow-2xl ${
              isDark ? 'bg-slate-900/90 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-xl'
            }`}
          >
            <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="h-8 w-8" />
            </div>
  
            <div className="space-y-2">
              <h2 className={`text-2xl font-black ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                Pedido Confirmado!
              </h2>
              <p className="text-sm font-mono text-emerald-500 font-extrabold">
                Pedido #{createdOrder.orderNumber || createdOrder.id}
              </p>
              <p className={`text-sm font-medium max-w-sm mx-auto ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Seu pedido foi registrado. Nós abrimos o WhatsApp para você concluir o atendimento.
              </p>
            </div>
  
            <div className={`p-4 rounded-2xl border max-w-sm mx-auto text-left space-y-2 text-xs font-medium ${
              isDark ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}>
              <p>Entrega: <strong className="font-bold text-sky-400">{createdOrder.deliveryType}</strong></p>
              <p>Pagamento: <strong className="font-bold">{createdOrder.paymentMethod}</strong></p>
              <p className="pt-2 border-t text-sm font-black flex justify-between">
                <span>Total Pago:</span>
                <span className="text-emerald-500">R$ {createdOrder.total.toFixed(2).replace('.', ',')}</span>
              </p>
            </div>
  
            <div className="pt-4">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setCreatedOrder(null);
                  setCurrentView('orders');
                }}
                className={`px-8 py-4 font-bold text-sm rounded-xl shadow-md cursor-pointer ${
                  isDark ? 'bg-amber-400 text-slate-950 hover:bg-amber-300' : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                Acompanhar Meus Pedidos
              </motion.button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // TELA DE CHECKOUT NORMAL
  return (
    <div className={`min-h-screen pb-20 ${isDark ? 'bg-[#000000]' : 'bg-[#f5f5f7]'}`}>
      {/* Header simplificado e focado na compra */}
      <header className={`sticky top-0 z-40 backdrop-blur-xl transition-colors ${isDark ? 'bg-black/80 border-b border-white/10' : 'bg-[#f5f5f7]/80 border-b border-slate-200/50'}`}>
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <button 
            onClick={() => setCurrentView('cart')}
            className={`flex items-center space-x-2 text-sm font-bold cursor-pointer transition-colors ${isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar ao Carrinho</span>
          </button>
          
          <div className="flex items-center space-x-2">
            <Lock className="h-4 w-4 text-emerald-500" />
            <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Checkout Seguro</span>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 pt-10 pb-20">
        <div className="mb-10 text-center lg:text-left">
          <h1 className={`text-3xl sm:text-4xl font-semibold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Finalizar Compra
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LADO ESQUERDO: ETAPAS DE CHECKOUT */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* ETAPA 1: DADOS PESSOAIS */}
            <div className={`p-6 sm:p-8 rounded-[24px] shadow-[0_2px_40px_rgba(0,0,0,0.02)] transition-all ${isDark ? 'bg-[#1c1c1e]' : 'bg-white'}`}>
              <div className="flex items-center justify-between border-b pb-4 mb-5 border-slate-100 dark:border-white/5">
                <h2 className={`text-lg font-semibold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  1. Dados Pessoais
                </h2>
                <button 
                  onClick={() => setIsProfileModalOpen(true)}
                  className="text-[#0071e3] hover:underline font-bold text-xs cursor-pointer flex items-center gap-1"
                >
                  <Edit3 className="h-3 w-3" /> Alterar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-medium block text-xs">Nome</span>
                  <span className="font-bold text-slate-900 dark:text-white">{currentUser.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-medium block text-xs">CPF</span>
                  <span className="font-bold text-slate-900 dark:text-white">{currentUser.cpf || 'Pendente'}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-medium block text-xs">E-mail</span>
                  <span className="font-bold text-slate-900 dark:text-white">{currentUser.email}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-medium block text-xs">Telefone</span>
                  <span className="font-bold text-slate-900 dark:text-white">{currentUser.telefone || 'Pendente'}</span>
                </div>
              </div>
              {isProfileIncomplete(currentUser) && (
                <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl text-amber-800 dark:text-amber-400 text-xs font-bold flex items-center justify-between">
                  <span>Faltam dados para aprovação rápida de crédito.</span>
                  <button onClick={() => setIsProfileModalOpen(true)} className="underline cursor-pointer">Completar Agora</button>
                </div>
              )}
            </div>

            {/* ETAPA 2: ENTREGA */}
            <div className={`p-6 sm:p-8 rounded-[24px] shadow-[0_2px_40px_rgba(0,0,0,0.02)] transition-all ${isDark ? 'bg-[#1c1c1e]' : 'bg-white'}`}>
              <div className="flex items-center justify-between border-b pb-4 mb-5 border-slate-100 dark:border-white/5">
                <h2 className={`text-lg font-semibold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  2. Entrega
                </h2>
                <span className="text-xs font-medium text-slate-400">
                  {deliveryType === 'Retirada na Loja' ? '🏬 Retirada Balcão (Frete Grátis)' : '🚚 Entrega no Endereço'}
                </span>
              </div>

              {/* SELETOR DE MODO: ENTREGA NO ENDEREÇO VS RETIRADA NA LOJA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                <button
                  type="button"
                  onClick={() => setDeliveryType('Entrega no Endereço')}
                  className={`p-4 rounded-2xl text-left flex items-center justify-between transition-all cursor-pointer border ${
                    deliveryType !== 'Retirada na Loja'
                      ? 'border-[#0071E3] bg-[#0071E3]/10 dark:bg-[#0071E3]/20 ring-2 ring-[#0071E3]/20'
                      : isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center font-bold">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white block">
                        Entregar no meu Endereço
                      </span>
                      <span className="text-xs text-slate-500 font-medium block">
                        Calculado automaticamente pelo CEP
                      </span>
                    </div>
                  </div>
                  {deliveryType !== 'Retirada na Loja' && <CheckCircle2 className="h-5 w-5 text-[#0071E3] shrink-0" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeliveryType('Retirada na Loja');
                    setSelectedShippingOption(null);
                  }}
                  className={`p-4 rounded-2xl text-left flex items-center justify-between transition-all cursor-pointer border ${
                    deliveryType === 'Retirada na Loja'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 ring-2 ring-emerald-500/20'
                      : isDark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
                      <Store className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        Retirar na Loja
                        <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-black uppercase">Grátis</span>
                      </span>
                      <span className="text-xs text-slate-500 font-medium block">
                        Centro de Caxias - MA
                      </span>
                    </div>
                  </div>
                  {deliveryType === 'Retirada na Loja' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />}
                </button>
              </div>

              {/* SELEÇÃO DE ENDEREÇO E OPÇÕES DE FRETE AUTOMÁTICAS */}
              {deliveryType !== 'Retirada na Loja' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#0071E3]" />
                      <span>Endereço de Entrega</span>
                    </h3>
                    <button 
                      onClick={() => setIsAddingNewAddress(!isAddingNewAddress)}
                      className="text-xs font-semibold text-[#0071E3] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> {isAddingNewAddress ? 'Usar Cadastrado' : 'Novo Endereço'}
                    </button>
                  </div>

                  {isAddingNewAddress ? (
                    <div className="space-y-4 p-5 rounded-[20px] bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">CEP</label>
                        <input
                          type="text"
                          value={checkoutCep}
                          onChange={(e) => handleCheckoutCepChange(e.target.value)}
                          onBlur={() => handleCheckoutCepChange(checkoutCep)}
                          className="w-full md:w-1/2 px-4 py-3 rounded-xl border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] text-sm focus:ring-2 focus:ring-[#0071E3]/20 focus:border-[#0071E3] transition-all outline-none font-mono"
                          placeholder="00000-000"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">Rua</label>
                          <input type="text" value={newAddrForm.rua} onChange={e => setNewAddrForm({...newAddrForm, rua: e.target.value})} className="w-full px-4 py-3 rounded-xl border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] text-sm focus:ring-2 focus:ring-[#0071E3]/20 focus:border-[#0071E3] transition-all outline-none" />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">Número</label>
                          <input type="text" value={newAddrForm.numero} onChange={e => setNewAddrForm({...newAddrForm, numero: e.target.value})} className="w-full px-4 py-3 rounded-xl border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] text-sm focus:ring-2 focus:ring-[#0071E3]/20 focus:border-[#0071E3] transition-all outline-none" />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                        <div className="sm:col-span-2">
                          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">Bairro</label>
                          <input type="text" value={newAddrForm.bairro} onChange={e => setNewAddrForm({...newAddrForm, bairro: e.target.value})} className="w-full px-4 py-3 rounded-xl border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] text-sm focus:ring-2 focus:ring-[#0071E3]/20 focus:border-[#0071E3] transition-all outline-none" />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">Cidade</label>
                          <input type="text" placeholder="Ex: Teresina" value={newAddrForm.cidade} onChange={e => {
                            setNewAddrForm({...newAddrForm, cidade: e.target.value});
                            setOtherCityName(e.target.value);
                          }} className="w-full px-4 py-3 rounded-xl border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] text-sm focus:ring-2 focus:ring-[#0071E3]/20 focus:border-[#0071E3] transition-all outline-none" />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 block">Estado (UF)</label>
                          <input type="text" placeholder="PI" maxLength={2} value={newAddrForm.uf} onChange={e => setNewAddrForm({...newAddrForm, uf: e.target.value.toUpperCase()})} className="w-full px-4 py-3 rounded-xl border-slate-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] text-sm font-bold uppercase focus:ring-2 focus:ring-[#0071E3]/20 focus:border-[#0071E3] transition-all outline-none text-center" />
                        </div>
                      </div>
                      <div className="pt-2">
                        <button onClick={handleSaveNewAddress} className="w-full sm:w-auto px-6 py-3 bg-[#0071E3] hover:bg-[#005bb5] text-white rounded-xl font-semibold text-sm cursor-pointer transition-colors shadow-sm">
                          Salvar e Usar Endereço
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {allAddresses.map(addr => {
                        const isSelected = selectedAddressId === addr.id;
                        const hasNumberInRua = addr.rua.toLowerCase().includes('nº') || addr.rua.toLowerCase().includes('nº');
                        const displayAddress = hasNumberInRua ? addr.rua : `${addr.rua}, Nº ${addr.numero}`;

                        return (
                          <div 
                            key={addr.id}
                            onClick={() => {
                              setSelectedAddressId(addr.id);
                              setSelectedShippingOption(null);
                              if (addr.cep) setCheckoutCep(addr.cep);
                            }}
                            className={`p-4 rounded-[18px] cursor-pointer flex items-center justify-between transition-all border ${
                              isSelected 
                              ? 'border-[#0071E3] bg-[#0071E3]/10 dark:bg-[#0071E3]/20 shadow-sm ring-2 ring-[#0071E3]/20' 
                              : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-slate-900 dark:text-white">{displayAddress}</span>
                                {addr.id === 'default' && (
                                  <span className="text-[10px] bg-slate-200 dark:bg-white/10 px-2 py-0.5 rounded font-bold text-slate-600 dark:text-slate-300">
                                    Principal
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-slate-500 mt-1 block font-medium">
                                {addr.bairro} - {addr.cidade}/{addr.uf} {addr.cep ? `• CEP: ${addr.cep}` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {isSelected && <CheckCircle2 className="h-5 w-5 text-[#0071E3] shrink-0" />}
                              {addr.id !== 'default' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteAddress(addr.id);
                                  }}
                                  title="Excluir este endereço"
                                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* COTAÇÃO AUTOMÁTICA DE FRETE BASEADA NO ENDEREÇO SELECIONADO (SEM REPETIÇÕES) */}
                  <div className="pt-3">
                    <ShippingCalculator
                      key={`shipping-${selectedAddressId}-${activeCep}-${suggestedCartBox.id}`}
                      initialPostalCode={activeCep}
                      cartTotal={activeSubtotal}
                      boxDimensions={{
                        height: suggestedCartBox.height,
                        width: suggestedCartBox.width,
                        length: suggestedCartBox.length,
                        weight: suggestedCartBox.weight,
                      }}
                      hideInput={true}
                      hideHeader={false}
                      selectedOptionId={selectedShippingOption?.id}
                      onSelectOption={(opt) => {
                        setSelectedShippingOption(opt);
                      }}
                    />
                  </div>
                </div>
              )}

              {/* CARD DE RETIRADA NA LOJA */}
              {deliveryType === 'Retirada na Loja' && (
                <div className="p-5 rounded-[20px] bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-200 space-y-2">
                  <div className="flex items-center justify-between font-bold text-sm">
                    <span className="flex items-center gap-2">
                      <Store className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>Retirada na Loja Física (Evidência Calçados)</span>
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-200 dark:bg-emerald-900 px-2.5 py-0.5 rounded-full text-emerald-900 dark:text-emerald-100">
                      Frete GRÁTIS
                    </span>
                  </div>
                  <p className="text-xs opacity-90 leading-relaxed font-normal">
                    Endereço: <strong>Rua Afonso Pena, 295 - Centro, Caxias - MA</strong>.<br />
                    Você poderá retirar o seu pedido em nossa loja assim que receber a confirmação de pagamento.
                  </p>
                </div>
              )}
            </div>

            {/* ETAPA 3: PAGAMENTO */}
            <div className={`p-6 sm:p-8 rounded-[24px] shadow-[0_2px_40px_rgba(0,0,0,0.02)] transition-all ${isDark ? 'bg-[#1c1c1e]' : 'bg-white'}`}>
              <h2 className={`text-lg font-semibold tracking-tight border-b pb-4 mb-6 border-slate-100 dark:border-white/5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                3. Pagamento
              </h2>

              {/* Opções de Pagamento Online: Cartão de Crédito ou PIX */}
              <div className="p-1">
                {isExternalDeliveryBlocked ? (
                  <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 space-y-4">
                    <div className="flex items-start gap-3">
                      <MapPin className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h4 className="font-bold text-sm uppercase tracking-wider text-amber-900 dark:text-amber-100 flex items-center gap-2">
                          <span>⚠️</span> Entrega Indisponível para o Endereço
                        </h4>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setDeliveryType('Retirada na Loja');
                          setSelectedShippingOption(null);
                        }}
                        className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                      >
                        <span>🏬 Mudar para Retirada na Loja (Grátis)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddingNewAddress(true)}
                        className="px-4 py-3 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 hover:bg-amber-100/40 text-amber-900 dark:text-amber-200 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <span>📍 Cadastrar Endereço em Caxias - MA</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <PaymentForm
                      grandTotal={grandTotal}
                      emailCliente={currentUser.email || ''}
                      nomeCliente={currentUser.name}
                      cpfCliente={currentUser.cpf}
                      externalReference={`ped_${Date.now()}`}
                      isDark={isDark}
                      onActiveTabChange={(tab) => setOnlineTab(tab)}
                      onPixGenerated={(id) => setCurrentPixPaymentId(id || undefined)}
                      onPaymentApproved={(details) => handleConfirmOrder(details.paymentId, details.status, details.installments)}
                      onPaymentFailed={(err) => console.error("Payment failed", err)}
                    />
                    
                    {onlineTab === 'credit' && (
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 p-4 border border-slate-200 dark:border-slate-700 rounded-xl mt-4 bg-slate-50 dark:bg-slate-800">
                        ℹ️ O pagamento via Cartão de Crédito é processado diretamente pelo painel acima. Preencha e clique no botão de pagamento para finalizar.
                      </p>
                    )}
                  </>
                )}

                {/* Banner informativo de Crediário Próprio */}
                <div className="mt-6 p-4 rounded-2xl border border-dashed border-amber-500/30 bg-amber-500/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
                      Possui carnês do Crediário Próprio?
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Consulte faturas em aberto e efetue o pagamento das suas parcelas via Pix.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentView('meu-crediario')}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 transition-all cursor-pointer shadow-sm"
                  >
                    Consultar Carnês
                  </button>
                </div>
              </div>
            </div>

          </div>

          {/* LADO DIREITO: RESUMO DO PEDIDO E BOTÃO FLUTUANTE */}
          <div className="lg:col-span-5 relative">
            <div className={`sticky top-24 p-6 sm:p-8 rounded-[24px] shadow-[0_2px_40px_rgba(0,0,0,0.02)] transition-all ${isDark ? 'bg-[#1c1c1e]' : 'bg-white'}`}>
              <h3 className={`text-lg font-semibold tracking-tight mb-6 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Resumo do Pedido
              </h3>

              <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 mb-6">
                {cart.map((item) => {
                  const liveProd = resolveLiveProduct(item.product, products);
                  const eff = resolveEffectiveProductPrices(liveProd, priceCtx);
                  const itemUnitPrice = resolvePriceForPaymentMethod(liveProd, paymentMethod, priceCtx);
                  const refOriginal = eff.originalPrice ?? eff.tabela;
                  const showOriginal = Boolean(refOriginal && refOriginal > itemUnitPrice);

                  return (
                    <div key={`${item.product.id}-${item.selectedSize}`} className="flex items-center gap-4 group">
                      <img src={item.product.images?.[0] || item.product.foto_uri} alt="" className="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold line-clamp-2">{item.product.name}</p>
                        <p className="text-[10px] text-slate-500 mt-1">Tam: {item.selectedSize !== 0 ? item.selectedSize : 'Único'} | Qtd: {item.quantity}</p>
                      </div>
                      <div className="flex flex-col items-end shrink-0">
                        {showOriginal && (
                          <p className="text-[10px] line-through text-slate-400">
                            R$ {(refOriginal * item.quantity).toFixed(2).replace('.', ',')}
                          </p>
                        )}
                        <p className="text-sm font-black whitespace-nowrap">
                          R$ {(itemUnitPrice * item.quantity).toFixed(2).replace('.', ',')}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id, item.selectedSize)}
                          title="Remover item da compra"
                          className="mt-1 text-slate-400 hover:text-rose-500 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer flex items-center gap-1 text-[10px] font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Remover</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3 pt-6 border-t border-slate-100 dark:border-white/5 text-sm">
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Subtotal dos Produtos</span>
                  <span className="text-slate-900 dark:text-white">R$ {originalSubtotal.toFixed(2).replace('.', ',')}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex justify-between font-medium text-emerald-500">
                    <span>Descontos Aplicados ({onlineTab === 'pix' ? 'Pix' : 'Cartão'})</span>
                    <span>- R$ {totalDiscount.toFixed(2).replace('.', ',')}</span>
                  </div>
                )}
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Frete</span>
                  {freightCost === 0 ? (
                    <span className="text-emerald-500 font-semibold">Grátis</span>
                  ) : (
                    <span className="text-slate-900 dark:text-white">R$ {freightCost.toFixed(2).replace('.', ',')}</span>
                  )}
                </div>
                {cashbackDiscount > 0 && (
                  <div className="flex justify-between font-medium text-emerald-500">
                    <span>Cashback Aplicado</span>
                    <span>- R$ {cashbackDiscount.toFixed(2).replace('.', ',')}</span>
                  </div>
                )}
                
                <div className="pt-4 border-t border-slate-100 dark:border-white/5 space-y-1">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold text-slate-900 dark:text-white">Total</span>
                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          onlineTab === 'pix'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {onlineTab === 'pix' ? 'No Pix' : 'No Cartão'}
                      </span>
                    </div>
                    <span className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                      R$ {grandTotal.toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                  {Math.abs(creditGrandTotal - pixGrandTotal) > 0.01 && (
                    <p className="text-[11px] text-right text-slate-500 dark:text-slate-400 font-medium">
                      {onlineTab === 'pix'
                        ? `Ou no Cartão: R$ ${creditGrandTotal.toFixed(2).replace('.', ',')} em até ${pricingConfig?.maxInstallments ?? 10}x s/ juros`
                        : `No Pix à vista: R$ ${pixGrandTotal.toFixed(2).replace('.', ',')}`}
                    </p>
                  )}
                </div>
              </div>

              {/* Alerta de Frete Estimado Bloqueando Compra */}
              {deliveryType !== 'Retirada na Loja' && selectedShippingOption?.estimated && (
                <div className="mt-4 p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>A modalidade de frete selecionada possui valor estimado de contingência. Não é permitido concluir a compra com frete estimado. Por favor, tente recalcular ou escolha a modalidade <strong>Retirada na Loja (Grátis)</strong>.</span>
                </div>
              )}

              {/* Alerta de Dados Faltantes no Cadastro */}
              {deliveryType !== 'Retirada na Loja' && (!currentUser.cpf || !currentUser.telefone) && (
                <div className="mt-4 p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-700 dark:text-rose-400 text-xs font-semibold flex items-center justify-between gap-2">
                  <span>Faltam CPF ou Telefone para envio.</span>
                  <button onClick={() => setIsProfileModalOpen(true)} className="underline cursor-pointer font-bold shrink-0">Completar Cadastro</button>
                </div>
              )}

              {/* Botão Oficial de Concluir para Pix */}
              <button
                onClick={() => handleConfirmOrder(currentPixPaymentId, 'Pendente')}
                disabled={isProcessing || onlineTab === 'credit' || isExternalDeliveryBlocked || (deliveryType !== 'Retirada na Loja' && Boolean(selectedShippingOption?.estimated))}
                className={`w-full mt-6 py-4 rounded-2xl font-semibold text-base transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  isProcessing || onlineTab === 'credit' || isExternalDeliveryBlocked || (deliveryType !== 'Retirada na Loja' && Boolean(selectedShippingOption?.estimated))
                    ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-white/5 text-slate-400' 
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                }`}
              >
                {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-5 w-5" />}
                {isProcessing ? 'Processando...' : 'Finalizar Compra'}
              </button>

              <div className="mt-6 flex flex-col items-center gap-2 text-[10px] text-slate-400 font-medium text-center">
                <span className="flex items-center gap-1"><ShieldCheck className="h-3 w-3"/> Ambiente 100% Seguro</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <CompleteProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
    </div>
  );
};
