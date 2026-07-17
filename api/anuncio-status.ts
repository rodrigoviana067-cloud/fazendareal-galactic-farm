// api/anuncio-status.ts
// O frontend chama isso depois de mostrar um anúncio, pra pegar créditos que o
// callback /api/reward possa ter aplicado direto no banco nesse meio tempo.
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';
import { verificarTelegramInitData } from '../utils/verifyTelegram';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Método não permitido' });

  try {
    const { initData } = req.query;

    if (!BOT_TOKEN) {
      console.error('❌ TELEGRAM_BOT_TOKEN não configurado');
      return res.status(500).json({ success: false, error: 'Configuração do servidor incompleta' });
    }
    if (!initData || typeof initData !== 'string') {
      return res.status(401).json({ success: false, error: 'Sessão do Telegram ausente' });
    }

    const verificacao = verificarTelegramInitData(initData, BOT_TOKEN);
    if (!verificacao.valido || !verificacao.userId) {
      return res.status(401).json({ success: false, error: 'Sessão inválida' });
    }

    const { db } = await getDatabase();
    const collection = db.collection('users');
    const user = await collection.findOne({ userId: verificacao.userId });

    const notificacao = user?.notificacaoAnuncio || null;
    if (notificacao) {
      // Limpa depois de entregar, pra não mostrar a mesma notificação de novo
      await collection.updateOne({ userId: verificacao.userId }, { $unset: { notificacaoAnuncio: "" } });
    }

    return res.status(200).json({
      success: true,
      tickets: user?.tickets ?? 0,
      terraToken: user?.saldo ?? 0,
      notificacao
    });
  } catch (error: any) {
    console.error('❌ Erro em anuncio-status:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
