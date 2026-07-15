import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).json({ error: 'userId obrigatório' });
  }

  try {
    const { db } = await getDatabase();
    const user = await db.collection('usuarios').findOne({ 
      userId: Number(userId) 
    });
    return res.json({ skins: user?.skins || [] });
  } catch (error) {
    console.error('Erro ao buscar skins:', error);
    return res.status(500).json({ error: 'Erro interno' });
  }
}
