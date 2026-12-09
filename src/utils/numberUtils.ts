/**
 * Converte valores monetários ou numéricos vindos de APIs ou entradas do usuário
 * suportando tanto formato PT-BR ("1.250,50", "129,90") quanto decimal internacional ("129.90").
 */
export const parseValor = (val: any): number => {
  if (typeof val === "number" && !isNaN(val) && val > 0) return val;
  if (typeof val === "string") {
    const trimmed = val.replace(/R\$/gi, "").replace(/\s+/g, "").trim();
    if (!trimmed) return 0;

    let normalized = trimmed;
    if (trimmed.includes(",")) {
      // Formato BR ("1.250,50" ou "129,90"): remove pontos de milhar e troca vírgula por ponto
      normalized = trimmed.replace(/\./g, "").replace(",", ".");
    } else if ((trimmed.match(/\./g) || []).length > 1) {
      // Múltiplos pontos sem vírgula ("1.250.000"): separadores de milhar
      normalized = trimmed.replace(/\./g, "");
    }
    // Se houver apenas um ponto sem vírgula ("129.90"), mantém como decimal JS

    const num = Number(normalized);
    return !isNaN(num) && num > 0 ? num : 0;
  }
  return 0;
};
