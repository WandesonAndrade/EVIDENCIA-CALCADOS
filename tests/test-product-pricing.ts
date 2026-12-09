/**
 * Testes Automatizados — Precificação (ERP fornece apenas Tabela; À Vista e Cartão no E-commerce)
 */

import { parseValor } from '../src/utils/numberUtils';
import { getProductPrices, roundCents } from '../src/utils/productPricing';
import {
  extractPrecoTabelaMoblink,
  mergeErpSyncWithExistingDbProduct,
  hasProductChanged,
} from '../src/services/moblinkProductsService';
import { isSaldaoProduct, DEFAULT_SALDAO_CONFIG } from '../src/services/saldaoService';
import { PricingConfig } from '../src/types';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string) {
  if (condition) {
    console.log(`  ✅ PASSED: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAILED: ${testName}`);
    failed++;
  }
}

async function runPricingTests() {
  console.log('\n🧪 [SUITE PRICING 1] parseValor (BR + Internacional)');

  assert(parseValor(129.9) === 129.9, 'parseValor aceita número float JS');
  assert(parseValor('129.90') === 129.9, 'parseValor aceita string decimal internacional "129.90" sem multiplicar por 100');
  assert(parseValor('129,90') === 129.9, 'parseValor aceita string BR "129,90"');
  assert(parseValor('1.250,50') === 1250.5, 'parseValor aceita string BR com milhar "1.250,50"');
  assert(parseValor('R$ 249,90') === 249.9, 'parseValor remove prefixo "R$" e espaços');
  assert(parseValor('0') === 0, 'parseValor retorna 0 para zero');
  assert(parseValor(null) === 0, 'parseValor retorna 0 para null');

  console.log('\n🧪 [SUITE PRICING 2] getProductPrices (Regra Global + Centavos Exatos + Override)');

  const config: PricingConfig = {
    vistaDiscountPercent: 10,
    cartaoDiscountPercent: 5,
    maxInstallments: 8,
  };

  const p1 = getProductPrices({ price: 199.9 }, config);
  assert(p1.tabela === 199.9, 'tabela preserva 199.90');
  assert(p1.vista === roundCents(199.9 * 0.9), 'à vista aplica 10% mantendo centavos exatos (179.91)');
  assert(p1.cartao === roundCents(199.9 * 0.95), 'cartão aplica 5% mantendo centavos exatos (189.91)');
  assert(p1.origemVista === 'regra' && p1.origemCartao === 'regra', 'origem padrão é regra global');
  assert(p1.maxInstallments === 8, 'respeita maxInstallments da configuração');

  // Mesmo com precoVista legado vindo do ERP, sem priceManualOverride segue a regra global
  const pLegacy = getProductPrices({ price: 200, precoVista: 150, precoCartao: 160 }, config);
  assert(pLegacy.vista === 180, 'produto existente sem override manual obedece a regra global para À Vista');
  assert(pLegacy.cartao === 190, 'produto existente sem override manual obedece a regra global para Cartão');

  // Com override manual explícito
  const pManual = getProductPrices(
    {
      price: 200,
      precoVista: 165.5,
      precoCartao: 185.25,
      priceManualOverride: { vista: true, cartao: true },
    },
    config
  );
  assert(pManual.vista === 165.5 && pManual.origemVista === 'manual', 'override manual de À Vista prevalece');
  assert(pManual.cartao === 185.25 && pManual.origemCartao === 'manual', 'override manual de Cartão prevalece');

  // Cartão 0% = igual à tabela
  const pCardEqual = getProductPrices({ price: 149.9 }, { vistaDiscountPercent: 12, cartaoDiscountPercent: 0 });
  assert(pCardEqual.cartao === 149.9, 'cartão com 0% de desconto é igual ao preço de Tabela');
  assert(pCardEqual.vista === roundCents(149.9 * 0.88), 'à vista com 12% mantém centavos exatos');

  console.log('\n🧪 [SUITE PRICING 3] Sincronização ERP (Somente Tabela)');

  assert(
    extractPrecoTabelaMoblink({ preco_venda: '189.90', price: 150 }) === 189.9,
    'extractPrecoTabelaMoblink prioriza preco_venda do ERP sobre price antigo'
  );

  const merged = mergeErpSyncWithExistingDbProduct(
    {
      id: 'MOB-1',
      name: 'Sandália Custom',
      price: 150,
      precoVista: 120,
      precoCartao: 135,
      priceManualOverride: { vista: true, cartao: false },
    },
    {
      id: 'MOB-1',
      preco_venda: 180,
      precos: [
        { nome_tab_preco: 'A VISTA', preco: 99 },
        { nome_tab_preco: 'CARTAO', preco: 110 },
      ],
    }
  );
  assert(merged.price === 180, 'merge atualiza preço de Tabela do ERP');
  assert(merged.precoVista === 120, 'merge preserva precoVista do banco sem sobrescrever com ERP');
  assert(merged.precoCartao === 135, 'merge preserva precoCartao do banco sem sobrescrever com ERP');
  assert(merged.priceManualOverride?.vista === true, 'merge preserva flags de override manual');

  // hasProductChanged ignora variação de À Vista / Cartão vinda do ERP
  assert(
    !hasProductChanged(
      { price: 180, stock: 5, precoVista: 162, precoCartao: 180 },
      { preco_venda: 180, saldo_loja: 5, precoVista: 100, precoCartao: 110 } as any
    ),
    'hasProductChanged ignora alterações de À Vista e Cartão vindas do ERP'
  );
  assert(
    hasProductChanged(
      { price: 180, stock: 5 },
      { preco_venda: 199.9, saldo_loja: 5 } as any
    ),
    'hasProductChanged detecta alteração real no preço de Tabela do ERP'
  );

  console.log('\n🧪 [SUITE PRICING 4] Exclusão de Kits e Combos do Saldão');

  assert(
    !isSaldaoProduct(
      { id: 'KIT-1', name: 'Kit Mochila', category: 'Kits & Combos', isKit: true, visible: true, stock: 1, price: 299 } as any,
      DEFAULT_SALDAO_CONFIG
    ),
    'isSaldaoProduct exclui produto com isKit: true'
  );
  assert(
    !isSaldaoProduct(
      { id: 'MOB-999', name: 'Emilly Vick', category: 'Kits & Combos', visible: true, stock: 1, price: 299 } as any,
      DEFAULT_SALDAO_CONFIG
    ),
    'isSaldaoProduct exclui produto da categoria Kits & Combos'
  );
  assert(
    isSaldaoProduct(
      { id: 'MOB-100', name: 'Sandália Moleca', category: 'Calçados', visible: true, stock: 1, price: 119.9 } as any,
      DEFAULT_SALDAO_CONFIG
    ),
    'isSaldaoProduct mantém calçado com estoque baixo elegível ao Saldão'
  );

  console.log(`\n========================================`);
  console.log(`RESULTADO FINAL: ${passed} passaram | ${failed} falharam`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runPricingTests().catch((err) => {
  console.error('Erro nos testes de precificação:', err);
  process.exit(1);
});
