// api/sincronizar.ts - VERSÃO COM AUTENTICAÇÃO E LIMITE DE VARIAÇÃO
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';
import { verificarTelegramInitData } from '../utils/verifyTelegram';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

// Teto de quanto tickets/TERRA podem crescer por minuto de forma plausível.
// Generoso o bastante pra não travar jogo real (colheita 4x com todos os bônus
// não chega perto disso), apertado o bastante pra travar "terraToken = 999999".
const MAX_TICKETS_POR_MINUTO = 50000;
const MAX_TERRA_POR_MINUTO = 5;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  try {
    const data = req.body;
    const { initData } = data;

    if (!BOT_TOKEN) {
      console.error('❌ TELEGRAM_BOT_TOKEN não configurado nas variáveis de ambiente');
      return res.status(500).json({ success: false, error: 'Configuração do servidor incompleta' });
    }
    if (!initData) {
      return res.status(401).json({ success: false, error: 'Sessão do Telegram ausente' });
    }

    const verificacao = verificarTelegramInitData(initData, BOT_TOKEN);
    if (!verificacao.valido || !verificacao.userId) {
      console.warn('⚠️ Tentativa de sincronização com initData inválido');
      return res.status(401).json({ success: false, error: 'Sessão inválida ou expirada' });
    }

    // ANTES: numericUserId vinha direto de data.userId, sem checar quem tava mandando.
    const numericUserId = verificacao.userId;

    const { db } = await getDatabase();
    const usersCollection = db.collection('users');

    // Compara com o estado anterior antes de gravar — um salto implausível é rejeitado
    // mesmo vindo de uma sessão legítima e autenticada.
    const anterior = await usersCollection.findOne({ userId: numericUserId });
    const agora = Date.now();

    if (anterior) {
      const ultimoUpdate = anterior.lastUpdated?.getTime?.() ?? agora;
      const minutosDesdeUltimoSave = Math.max(1, (agora - ultimoUpdate) / 60000);

      const deltaTickets = (data.tickets ?? 0) - (anterior.tickets ?? 0);
      const deltaTerra = (data.terraToken ?? 0) - (anterior.saldo ?? 0);

      if (deltaTickets > MAX_TICKETS_POR_MINUTO * minutosDesdeUltimoSave) {
        console.warn(`⚠️ Salto suspeito de tickets — userId ${numericUserId}, delta ${deltaTickets}`);
        return res.status(400).json({ success: false, error: 'Sincronização rejeitada (variação implausível)' });
      }
      if (deltaTerra > MAX_TERRA_POR_MINUTO * minutosDesdeUltimoSave) {
        console.warn(`⚠️ Salto suspeito de TERRA — userId ${numericUserId}, delta ${deltaTerra}`);
        return res.status(400).json({ success: false, error: 'Sincronização rejeitada (variação implausível)' });
      }
    }

    const updateData = {
      name: data.name,
      tickets: data.tickets,
      saldo: data.terraToken,
      nivel: data.nivel,
      xp: data.xp,
      energia: data.energia,
      terraStaked: data.terraStaked,
      stakingRewards: data.stakingRewards,
      slotLevels: data.slotLevels,
      dailyRewards: data.dailyRewards,
      girosHoje: data.girosHoje,
      lastDailyClick: data.lastDailyClick,
      fazenda: data.fazenda,
      animais: data.animais,
      slots: data.slots,
      produtosAnimais: data.produtosAnimais,
      lastUpdated: new Date()
    };

    await usersCollection.updateOne(
      { userId: numericUserId },
      { $set: updateData },
      { upsert: true }
    );

    return res.status(200).json({
      success: true,
      message: "Sucesso",
      data: "Sucesso"
    });

  } catch (error: any) {
    console.error('❌ Erro na sincronização:', error);
    return res.status(500).json({
      success: false,
      message: "Erro",
      error: error.message
    });
  }
}
