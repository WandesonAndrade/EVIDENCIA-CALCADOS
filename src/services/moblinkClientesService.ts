import { db } from "../lib/firebase";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
} from "firebase/firestore";
import { UserProfile, InstallmentDiscountConfig } from "../types";
import { cleanUndefinedProperties } from "../utils/cleanObject";
import { evidenciaAuthService } from "../lib/evidenciaAuth";
import { API_ENDPOINTS } from "./api";
import { parseValor } from "../utils/numberUtils";
import { checkInstallmentDiscountEligibility } from "./installmentDiscountService";
import { extractStreetName } from "../utils/addressUtils";

export const MOBLINK_CLIENTES_API_URL = API_ENDPOINTS.CLIENTES;

export interface MoblinkRawClient {
  id: string;
  nome: string;
  nome_fantasia?: string | null;
  apelido?: string | null;
  pessoa?: string;
  status?: string;
  ativo?: boolean;
  data_cad?: string;
  data_atu?: string | null;
  id_loja?: string;
  cpf_cnpj?: string | null;
  rg?: string | null;
  endereco?: string | null;
  numero_end?: string | null;
  complemento_end?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
  cep?: string | null;
  telefone?: string | null;
  celular?: string | null;
  email?: string | null;
  data_nasc?: string | null;
  sexo?: string | null;
  consumidor?: boolean;
  sit_cred?: string | null;
  limite_cred?: number | null;
  valor_vencido?: number | null;
  valor_vencer?: number | null;
  foto_uri?: string | null;
}

export interface MoblinkClientesPageResponse {
  total: number;
  page: number;
  perPage: number;
  lastPage: number;
  data: MoblinkRawClient[];
}

export const moblinkClientesService = {
  /**
   * Busca uma página de clientes na API oficial do MobLink ERP
   */
  async fetchClientesFromMoblinkApi(
    page: number = 1,
  ): Promise<MoblinkClientesPageResponse> {
    const response = await evidenciaAuthService.fetchWithAuth(
      `${MOBLINK_CLIENTES_API_URL}?page=${page}`,
      {
        method: "GET",
        headers: {
          accept: "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        `Falha ao consultar API de Clientes MobLink (HTTP ${response.status})`,
      );
    }

    return await response.json();
  },

  /**
   * Mapeia um cliente vindo da API oficial do MobLink ERP diretamente para o tipo UserProfile em memória
   * (SEM efetuar NENHUMA leitura ou gravação no Firebase Firestore)
   */
  mapMoblinkClientToUserProfile(client: MoblinkRawClient): UserProfile {
    const rawCpf = client.cpf_cnpj ? client.cpf_cnpj.replace(/\D/g, "") : "";
    const docId = rawCpf.length === 11 ? `erp_cpf_${rawCpf}` : `moblink_client_${client.id}`;

    const hasCreditApproved = Boolean(
      (client.sit_cred &&
        (client.sit_cred === "A" ||
          client.sit_cred === "L" ||
          client.sit_cred === "N")) ||
      (client.limite_cred && client.limite_cred > 0),
    );

    return {
      uid: docId,
      moblinkId: String(client.id),
      name: client.nome || client.nome_fantasia || client.apelido || "Cliente Evidência",
      email: (client.email || "").toLowerCase().trim(),
      cpf: rawCpf,
      rg: client.rg || "",
      telefone: client.celular || client.telefone || "",
      endereco: extractStreetName(client.endereco || ""),
      numero: client.numero_end || "",
      bairro: client.bairro || "",
      cidade: client.cidade || "Caxias",
      uf: (client.uf || "MA").toUpperCase(),
      cep: client.cep || "",
      dataNascimento: client.data_nasc || "",
      role: "customer",
      isErpCustomer: true,
      isProfileComplete: true,
      sit_cred: client.sit_cred || "N",
      limite_cred: client.limite_cred || 0,
      valor_vencido: client.valor_vencido || 0,
      valor_vencer: client.valor_vencer || 0,
      solicitarCrediario: hasCreditApproved,
      crediarioStatus: hasCreditApproved ? "Aprovado" : "NaoSolicitado",
      createdAt: client.data_cad || new Date().toISOString(),
    } as UserProfile;
  },

  /**
   * Busca cliente diretamente por CPF/CNPJ na API oficial do MobLink ERP (sem Firestore)
   */
  async fetchClienteByCpfDirectly(
    cleanCpf: string,
  ): Promise<UserProfile | null> {
    if (!cleanCpf || cleanCpf.length < 11) return null;

    try {
      const response = await evidenciaAuthService.fetchWithAuth(
        `${MOBLINK_CLIENTES_API_URL}?cpf_cnpj=${cleanCpf}`,
        {
          method: "GET",
          headers: {
            accept: "application/json",
          },
        },
      );

      if (response.ok) {
        const json: MoblinkClientesPageResponse = await response.json();
        if (json && json.data && json.data.length > 0) {
          const rawClient = json.data[0];
          return moblinkClientesService.mapMoblinkClientToUserProfile(rawClient);
        }
      }
    } catch (err) {
      console.warn("📌 Erro ao consultar cliente por CPF na API MobLink:", err);
    }

    return null;
  },

  /**
   * Busca todas as páginas de clientes da API do MobLink ERP
   */
  async fetchAllClientes(): Promise<MoblinkRawClient[]> {
    const firstPage = await moblinkClientesService.fetchClientesFromMoblinkApi(1);
    let allClients: MoblinkRawClient[] = [...(firstPage.data || [])];
    const totalPages = firstPage.lastPage || 1;

    if (totalPages > 1) {
      for (let p = 2; p <= Math.min(totalPages, 50); p++) {
        try {
          const nextPage = await moblinkClientesService.fetchClientesFromMoblinkApi(p);
          if (nextPage.data && nextPage.data.length > 0) {
            allClients = allClients.concat(nextPage.data);
          }
        } catch (err) {
          console.warn(`Erro ao buscar página ${p} de clientes MobLink:`, err);
        }
      }
    }

    return allClients;
  },

  /**
   * Consulta completa de clientes do MobLink ERP diretamente em memória
   * (0 leituras e 0 gravações no Firebase Firestore)
   */
  async fetchMoblinkClientesDirect(): Promise<UserProfile[]> {
    const rawClients = await moblinkClientesService.fetchAllClientes();
    return rawClients.map(moblinkClientesService.mapMoblinkClientToUserProfile);
  },

  /**
   * Mapeia e salva um único cliente do ERP no Firestore (mantido apenas para suporte legado)
   */
  async saveSingleClientToFirestore(
    client: MoblinkRawClient,
  ): Promise<UserProfile> {
    return moblinkClientesService.mapMoblinkClientToUserProfile(client);
  },

  /**
   * Sincroniza e retorna a lista de clientes em memória (sem gravar no Firestore)
   */
  async syncClientesToFirestore(
    onProgress?: (current: number, total: number, message: string) => void,
  ): Promise<{ imported: number; updated: number; errors: number }> {
    if (onProgress) onProgress(0, 0, "Conectando à API do MobLink ERP em tempo real...");

    const rawClients = await moblinkClientesService.fetchAllClientes();
    const total = rawClients.length;

    if (onProgress)
      onProgress(
        total,
        total,
        `Concluído! ${total} clientes carregados em tempo real da API MobLink ERP (0 gravações no Firebase).`,
      );
    return { imported: total, updated: 0, errors: 0 };
  },

  /**
   * Consulta instantânea por CPF do cliente:
   * 1. Consulta em TEMPO REAL direto da API do MobLink ERP (0 Firebase)
   * 2. Fallback para Firestore apenas se o cliente for exclusivo do e-commerce
   */
  async findClientByCpf(cpfInput: string): Promise<UserProfile | null> {
    const cleanCpf = cpfInput.replace(/\D/g, "");
    if (!cleanCpf || cleanCpf.length < 11) return null;

    try {
      // 1. Consulta DIRETO na API do MobLink ERP (0 Firestore)
      const erpClient = await moblinkClientesService.fetchClienteByCpfDirectly(cleanCpf);
      if (erpClient) {
        return erpClient;
      }

      // 2. Fallback para o Firestore (apenas para clientes cadastrados exclusivamente no site)
      const directRef = doc(db, "users", `erp_cpf_${cleanCpf}`);
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        return directSnap.data() as UserProfile;
      }

      const q1 = query(collection(db, "users"), where("cpf", "==", cleanCpf));
      const snap1 = await getDocs(q1);
      if (!snap1.empty) {
        return snap1.docs[0].data() as UserProfile;
      }
    } catch (err) {
      console.warn("📌 Erro ao buscar cliente por CPF:", err);
    }

    return null;
  },

  async getOrCreateUserFromMoblinkCpf(cpf: string): Promise<UserProfile | null> {
    return moblinkClientesService.findClientByCpf(cpf);
  },

  /**
   * Consulta faturas e contas a receber de um cliente específico no MobLink ERP
   * GET https://api.evidenciacalcados.com.br/api/v1/clientes/{id}/contas-receber?formatada=false&vencidas=false
   */
  async fetchClienteContasReceber(
    moblinkId: string,
  ): Promise<MoblinkContaReceber[]> {
    if (!moblinkId) return [];

    try {
      const url = `${MOBLINK_CLIENTES_API_URL}/${moblinkId}/contas-receber?formatada=false&vencidas=false`;
      const response = await evidenciaAuthService.fetchWithAuth(url, {
        method: "GET",
        headers: {
          accept: "application/json",
        },
      });

      if (!response.ok) {
        console.warn(
          `Aviso ao consultar contas a receber para cliente #${moblinkId}: HTTP ${response.status}`,
        );
        return [];
      }

      const resData = await response.json();
      if (Array.isArray(resData)) return resData;
      if (resData && Array.isArray(resData.data)) return resData.data;
      return [];
    } catch (err) {
      console.error(
        `Erro ao consultar contas a receber para cliente #${moblinkId}:`,
        err,
      );
      return [];
    }
  },
};

export interface MoblinkContaReceber {
  id?: string | number;
  id_conta_receber?: string | number | null;
  id_contas_receber?: string | number | null;
  id_duplicata?: string | number | null;
  id_parcela?: string | number | null;
  id_receber?: string | number | null;
  id_lancamento?: string | number | null;
  id_titulo?: string | number | null;
  codigo?: string | number | null;
  id_venda?: string | number | null;
  documento?: string | number | null;
  numero_documento?: string | number | null;
  numero_doc?: string | number | null;
  parcela?: string | number | null;
  nro_parcela?: string | number | null;
  num_parcela?: string | number | null;
  data_vencimento?: string | null;
  vencimento?: string | null;
  data_emissao?: string | null;
  emissao?: string | null;
  valor?: number | null;
  valor_parcela?: number | null;
  valor_pago?: number | null;
  saldo?: number | null;
  saldo_devedor?: number | null;
  valor_juros?: number | null;
  juros?: number | null;
  situacao?: string | null;
  status?: string | null;
  historico?: string | null;
  historico_origem?: string | null;
  loja?: string | null;
}

/**
 * Número do carnê ao qual a parcela pertence (campo `numero_doc` do MobLink ERP)
 */
export function getCarneNumber(inv: MoblinkContaReceber): string | null {
  const raw = inv.numero_doc;
  if (raw === undefined || raw === null) return null;
  const value = String(raw).trim();
  return value === "" ? null : value;
}

/**
 * Retorna o(s) número(s) de carnê únicos presentes em um grupo de parcelas para exibição
 */
export function getGroupCarneLabel(items: MoblinkContaReceber[]): string | null {
  const uniqueNumbers = new Set<string>();
  for (const item of items) {
    const num = getCarneNumber(item);
    if (num) uniqueNumbers.add(num);
  }
  if (uniqueNumbers.size === 0) return null;
  return Array.from(uniqueNumbers).join(", ");
}

/**
 * Retorna o ID único ou o identificador exato da parcela vindo da API do MobLink ERP
 */
export function getParcelId(inv: MoblinkContaReceber): string {
  if (inv.id !== undefined && inv.id !== null && String(inv.id).trim() !== "") {
    return String(inv.id).trim();
  }
  if (inv.id_conta_receber !== undefined && inv.id_conta_receber !== null) {
    return String(inv.id_conta_receber).trim();
  }
  if (inv.id_contas_receber !== undefined && inv.id_contas_receber !== null) {
    return String(inv.id_contas_receber).trim();
  }
  if (inv.id_duplicata !== undefined && inv.id_duplicata !== null) {
    return String(inv.id_duplicata).trim();
  }
  if (inv.id_parcela !== undefined && inv.id_parcela !== null) {
    return String(inv.id_parcela).trim();
  }
  if (inv.id_receber !== undefined && inv.id_receber !== null) {
    return String(inv.id_receber).trim();
  }
  if (inv.id_lancamento !== undefined && inv.id_lancamento !== null) {
    return String(inv.id_lancamento).trim();
  }
  if (inv.id_titulo !== undefined && inv.id_titulo !== null) {
    return String(inv.id_titulo).trim();
  }
  if (inv.codigo !== undefined && inv.codigo !== null) {
    return String(inv.codigo).trim();
  }
  
  // Fallback: ID da Venda + Número da Parcela
  const saleId = String(inv.id_venda ?? inv.documento ?? "0").trim();
  const parcNum = String(inv.parcela ?? inv.numero_documento ?? inv.nro_parcela ?? inv.num_parcela ?? "1").trim();
  return `${saleId}_${parcNum}`;
}

export interface InstallmentAmountResult {
  displayAmount: number;
  originalAmount: number;
  hasInterest: boolean;
  interestAmount: number;
  hasPenalty: boolean;
  penaltyAmount: number;
  penaltyPercentage: number;
  isPaid: boolean;
  isOverdue: boolean;
  daysOverdue: number;
  graceDays: number;
  isWithinGracePeriod: boolean;
  discountApplied: boolean;
  discountAmount: number;
  discountPercentage: number;
  isDueToday: boolean;
  isPastCutoffToday: boolean;
  cutoffHour: string;
}

/**
 * Calcula o valor atualizado da parcela priorizando o campo `saldo_devedor` (com juros/encargos do ERP),
 * aplicando desconto de pontualidade se elegível (até o horário limite do vencimento),
 * e somando multa por atraso apenas após o período de carência configurado (padrão 5 dias).
 */
export function getInstallmentAmount(
  inv: MoblinkContaReceber,
  discountConfig?: InstallmentDiscountConfig
): InstallmentAmountResult {
  const rawGrace =
    discountConfig?.latePenaltyGraceDays !== undefined &&
    discountConfig?.latePenaltyGraceDays !== null
      ? Number(discountConfig.latePenaltyGraceDays)
      : 5;
  const graceDays = Number.isFinite(rawGrace) ? Math.max(0, Math.floor(rawGrace)) : 5;

  const statusRaw = (inv.situacao || inv.status || "Pendente").toUpperCase();
  const isPaid =
    statusRaw.includes("PAG") ||
    statusRaw.includes("BAIX") ||
    statusRaw === "L";

  const rawDueDate = inv.data_vencimento || inv.vencimento;
  let isDatePast = false;
  let daysOverdue = 0;
  if (rawDueDate && !isPaid) {
    const cleanDate = String(rawDueDate).trim().split('T')[0].split(' ')[0];
    let dueYear = 0;
    let dueMonth = 0;
    let dueDay = 0;

    const isoMatch = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const brMatch = cleanDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (isoMatch) {
      dueYear = Number(isoMatch[1]);
      dueMonth = Number(isoMatch[2]) - 1;
      dueDay = Number(isoMatch[3]);
    } else if (brMatch) {
      dueDay = Number(brMatch[1]);
      dueMonth = Number(brMatch[2]) - 1;
      dueYear = Number(brMatch[3]);
    }

    if (dueYear && dueDay) {
      const dueObj = new Date(dueYear, dueMonth, dueDay);
      dueObj.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((today.getTime() - dueObj.getTime()) / 86_400_000);
      if (diffDays > 0) {
        isDatePast = true;
        daysOverdue = diffDays;
      }
    }
  }

  const isOverdue =
    !isPaid && (statusRaw.includes("VENC") || statusRaw.includes("ATRAS") || isDatePast);

  const originalAmount = parseValor(inv.valor_parcela ?? inv.valor ?? inv.saldo);
  const valorPago = parseValor(inv.valor_pago);

  if (isPaid) {
    return {
      displayAmount: valorPago > 0 ? valorPago : originalAmount,
      originalAmount,
      hasInterest: false,
      interestAmount: 0,
      hasPenalty: false,
      penaltyAmount: 0,
      penaltyPercentage: 0,
      isPaid,
      isOverdue: false,
      daysOverdue: 0,
      graceDays,
      isWithinGracePeriod: false,
      discountApplied: false,
      discountAmount: 0,
      discountPercentage: 0,
      isDueToday: false,
      isPastCutoffToday: false,
      cutoffHour: discountConfig?.cutoffHour || '22:00',
    };
  }

  // Prioriza o campo saldo_devedor oficial do ERP MobLink (com juros/encargos aplicados)
  const parsedSaldoDevedor = parseValor(inv.saldo_devedor);
  const parsedSaldo = parseValor(inv.saldo);
  const saldoDevedor = parsedSaldoDevedor > 0 ? parsedSaldoDevedor : (parsedSaldo > 0 ? parsedSaldo : originalAmount);

  // Cálculo de juros/encargos extras do ERP
  const explicitJuros = parseValor(inv.juros ?? inv.valor_juros);
  const computedInterest =
    saldoDevedor > originalAmount
      ? saldoDevedor - originalAmount
      : explicitJuros;
  const hasInterest = computedInterest > 0.01;

  // Análise de Desconto de Pontualidade (nunca aplicado se parcela já estiver vencida / em carência)
  const eligibility = checkInstallmentDiscountEligibility(rawDueDate, discountConfig, isPaid);

  if (!isOverdue && eligibility.isEligible && discountConfig && discountConfig.percentage > 0) {
    const pct = discountConfig.percentage;
    const baseValue = originalAmount > 0 ? originalAmount : saldoDevedor;
    const discountAmount = Math.round((baseValue * (pct / 100)) * 100) / 100;
    const finalAmount = Math.max(0.01, Math.round((baseValue - discountAmount) * 100) / 100);

    return {
      displayAmount: finalAmount,
      originalAmount: baseValue,
      hasInterest: false,
      interestAmount: 0,
      hasPenalty: false,
      penaltyAmount: 0,
      penaltyPercentage: 0,
      isPaid,
      isOverdue: false,
      daysOverdue: 0,
      graceDays,
      isWithinGracePeriod: false,
      discountApplied: true,
      discountAmount,
      discountPercentage: pct,
      isDueToday: eligibility.isDueToday,
      isPastCutoffToday: eligibility.isPastCutoffToday,
      cutoffHour: eligibility.formattedCutoffHour,
    };
  }

  // Parcela vencida: segurar apenas a multa do site durante o período de carência
  // (saldo_devedor / juros do ERP são preservados e desconto não é aplicado)
  const penaltyPct = discountConfig?.latePenaltyPercentage !== undefined
    ? Number(discountConfig.latePenaltyPercentage)
    : 3; // 3% padrão

  const isWithinGracePeriod =
    isOverdue && graceDays > 0 && daysOverdue > 0 && daysOverdue <= graceDays;

  let penaltyAmount = 0;
  let finalOverdueAmount = saldoDevedor;
  const hasPenalty = isOverdue && !isWithinGracePeriod && penaltyPct > 0;

  if (hasPenalty) {
    // Multa sobre o valor base/original da parcela
    const baseForPenalty = originalAmount > 0 ? originalAmount : saldoDevedor;
    penaltyAmount = Math.round((baseForPenalty * (penaltyPct / 100)) * 100) / 100;
    // Soma multa + saldo devedor do ERP (com juros diários do ERP)
    finalOverdueAmount = Math.round((saldoDevedor + penaltyAmount) * 100) / 100;
  }

  return {
    displayAmount: finalOverdueAmount,
    originalAmount,
    hasInterest,
    interestAmount: computedInterest,
    hasPenalty,
    penaltyAmount,
    penaltyPercentage: penaltyPct,
    isPaid,
    isOverdue,
    daysOverdue,
    graceDays,
    isWithinGracePeriod,
    discountApplied: false,
    discountAmount: 0,
    discountPercentage: 0,
    isDueToday: eligibility.isDueToday,
    isPastCutoffToday: eligibility.isPastCutoffToday,
    cutoffHour: eligibility.formattedCutoffHour,
  };
}
