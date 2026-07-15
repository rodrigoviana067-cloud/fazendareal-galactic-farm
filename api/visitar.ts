import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const db = await getDatabase();
    const collection = db.collection('usuarios');

    // GET - Ver fazenda de outro jogador
    if (req.method === 'GET') {
      const { userId } = req.query;
      if (!userId) return res.status(400).json({ success: false, error: 'userId obrigatório' });

      const user = await collection.findOne({ userId: parseInt(userId as string) });
      if (!user) return res.json({ success: false, error: 'Jogador não encontrado' });

      return res.json({
        success: true,
        fazenda: user.fazenda || [],
        nome: user.name || 'Fazendeiro',
        slots: user.slots || [true, true, true],
        notificacao: user.notificacao || null
      });
    }

    // POST - Tentar roubar colheita
    if (req.method === 'POST') {
      const { visitorId, ownerId, slotId } = req.body;
      if (!visitorId || !ownerId || slotId === undefined) {
        return res.status(400).json({ success: false, error: 'Dados incompletos' });
      }

      const owner = await collection.findOne({ userId: parseInt(ownerId) });
      if (!owner) return res.json({ success: false, error: 'Jogador não encontrado' });

      const slot = owner.fazenda?.find((s: any) => s.id === slotId);
      if (!slot || slot.status !== 'pronto' || slot.roubado) {
        return res.json({ success: false, error: 'Nada para roubar aqui' });
      }

      // 40% de chance
      const sucesso = Math.random() < 0.4;

      if (sucesso) {
        const roubo = 5000; // Valor fixo por enquanto
        
        // Marcar como roubado
        const fazendaAtualizada = owner.fazenda.map((s: any) =>
          s.id === slotId ? { ...s, roubado: true } : s
        );

        await collection.updateOne(
          { userId: parseInt(ownerId) },
          { 
            $set: { 
              fazenda: fazendaAtualizada,
              notificacao: `🦝 Alguém roubou ${roubo} tickets da sua colheita!`
            }
          }
        );

        return res.json({ success: true, roubo, mensagem: `Você roubou ${roubo} tickets!` });
      } else {
        return res.json({ success: false, error: 'Você foi pego! O fazendeiro te viu.' });
      }
    }

    return res.status(405).json({ success: false, error: 'Método não permitido' });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
}
