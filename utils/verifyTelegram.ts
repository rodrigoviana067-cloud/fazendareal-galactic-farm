// utils/verifyTelegram.ts
import crypto from 'crypto';

interface ResultadoVerificacao {
  valido: boolean;
  userId?: number;
}

/**
 * Verifica a assinatura do initData que o Telegram Mini App manda pro frontend.
 * Sem isso, qualquer requisição HTTP direta ao backend pode alegar ser qualquer userId.
 *
 * Documentação: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verificarTelegramInitData(initData: string, botToken: string): ResultadoVerificacao {
  try {
    if (!initData || !botToken) return { valido: false };

    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return { valido: false };
    params.delete('hash');

    // Data-check-string: todos os campos exceto hash, ordenados alfabeticamente
    const chaves = Array.from(params.keys()).sort();
    const dataCheckString = chaves.map(chave => `${chave}=${params.get(chave)}`).join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const hashCalculado = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (hashCalculado !== hash) return { valido: false };

    // Rejeita sessões muito antigas (replay de um initData vazado/antigo)
    const authDate = parseInt(params.get('auth_date') || '0', 10);
    const agora = Math.floor(Date.now() / 1000);
    const UMA_SEMANA = 7 * 24 * 60 * 60;
    if (!authDate || agora - authDate > UMA_SEMANA) return { valido: false };

    const userStr = params.get('user');
    if (!userStr) return { valido: false };
    const user = JSON.parse(userStr);
    if (!user?.id) return { valido: false };

    return { valido: true, userId: user.id };
  } catch (e) {
    return { valido: false };
  }
}
