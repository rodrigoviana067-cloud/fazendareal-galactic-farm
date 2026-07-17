// api/reward.ts
// Recebe o callback server-to-server do AdsGram (campo "Reward URL" no dashboard,
// configurado nos blocos "Reward" e "Task"). Isso é chamado pelo servidor da AdsGram,
// não pelo navegador do jogador — por isso não precisa de CORS nem de initData do Telegram.
//
// A doc pública da AdsGram confirma que essa chamada existe e não é enviada em modo debug,
// mas não documenta um esquema de assinatura. Sem isso, o segredo compartilhado abaixo é a
// defesa disponível: configure a Reward URL no dashboard como
//   https://SEU_DOMINIO/api/reward?userid=[userid]&tipo=video&secret=SEU_SEGREDO
//   https://SEU_DOMINIO/api/reward?userid=[userid]&tipo=task&secret=SEU_SEGREDO
// (uma URL por block, trocando "tipo")
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

const SEGREDO_ADSGRAM = process.env.ADSGRAM_REWARD_SECRET;

// Recompensas fixas e modestas por confirmação real — calibradas com folga dentro
// da receita medida no dashboard (~0,044 TERRA/impressão vídeo, ~0,37 TERRA/tarefa
// em receita real — aqui pagamos uma fração disso, guardando margem).
const RECOMPENSAS: Record<string, { tickets: number; terra: number }> = {
  video: { tickets: 1000, terra: 0 },
  task: { tickets: 3000, terra: 0.05 },
};

const MAX_CREDITOS_POR_DIA = 20;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const { userid, tipo, secret } = req.query;

    if (!SEGREDO_ADSGRAM) {
      console.error('❌ ADSGRAM_REWARD_SECRET não configurado nas variáveis de ambiente');
      return res.status(500).send('config error');
    }
    if (secret !== SEGREDO_ADSGRAM) {
      console.warn(`⚠️ Callback de recompensa com segredo ausente/incorreto — userid=${userid}, ip=${req.headers['x-forwarded-for']}`);
      return res.status(403).send('forbidden');
    }

    const userIdNum = parseInt(String(userid || ''), 10);
    if (!userIdNum) return res.status(400).send('userid inválido');

    const tipoStr = tipo === 'task' ? 'task' : 'video';
    const recompensa = RECOMPENSAS[tipoStr];

    const { db } = await getDatabase();
    const collection = db.collection('users');
    const user = await collection.findOne({ userId: userIdNum });

    const agora = Date.now();
    const log = user?.creditosAnuncio || { dia: agora, quantidadeHoje: 0 };
    if (agora - log.dia > 24 * 60 * 60 * 1000) {
      log.dia = agora;
      log.quantidadeHoje = 0;
    }

    if (log.quantidadeHoje >= MAX_CREDITOS_POR_DIA) {
      console.log(`ℹ️ Limite diário de créditos de anúncio atingido — userId ${userIdNum}`);
      // Responde 200 (a AdsGram não deveria re-tentar), só não credita mais nada.
      return res.status(200).send('ok');
    }

    log.quantidadeHoje += 1;

    await collection.updateOne(
      { userId: userIdNum },
      {
        $inc: { tickets: recompensa.tickets, saldo: recompensa.terra },
        $set: {
          creditosAnuncio: log,
          notificacaoAnuncio: recompensa.terra > 0
            ? `🎥 Confirmado! +${recompensa.tickets.toLocaleString()} tickets +${recompensa.terra} TERRA`
            : `🎥 Confirmado! +${recompensa.tickets.toLocaleString()} tickets`
        }
      },
      { upsert: true }
    );

    console.log(`✅ Recompensa de anúncio creditada — userId ${userIdNum}, tipo ${tipoStr}`);
    return res.status(200).send('ok');
  } catch (error: any) {
    console.error('❌ Erro no callback de recompensa:', error);
    return res.status(500).send('error');
  }
}
