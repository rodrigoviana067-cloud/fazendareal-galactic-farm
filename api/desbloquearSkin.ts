import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const { userId, skinId } = req.body; // <--- Alterado de 'skin' para 'skinId'
  if (!userId || !skinId) { // <--- Alterado de 'skin' para 'skinId'
    return res.status(400).json({ error: 'Dados incompletos' });
  }

  try {
    const { db } = await getDatabase();
    const collection = db.collection('usuarios');

    await collection.updateOne(
      { userId: Number(userId) },
      { $addToSet: { skins: skinId } }, // <--- Alterado de 'skin' para 'skinId'
      { upsert: true }
    );

    // Importante: O bot espera o "skinName" de volta.
    // Você precisará buscar o nome da skin para retornar aqui.
    // Exemplo:
    const skinData = await db.collection('skins').findOne({ id: skinId }); // Supondo uma coleção 'skins'
    const skinName = skinData ? skinData.name : skinId; // Usa o nome real ou o ID como fallback

    return res.status(200).json({ success: true, skinName: skinName }); // <--- Adicionado skinName
  } catch (error) {
    console.error('Erro ao desbloquear skin:', error);
    return res.status(500).json({ error: 'Erro interno', message: 'Falha ao desbloquear skin.' });
  }
}
