/* Teto de qualquer valor em dinheiro digitado (spec 043). O mesmo número do backend
   (`apps/common/domain/money.py`), que é quem decide: aqui só avisa no campo antes de enviar. */
export const MAX_AMOUNT = 1000000;

export const MAX_AMOUNT_MESSAGE = "Valor acima do limite de R$ 1.000.000,00. Confira se não sobrou um zero.";
