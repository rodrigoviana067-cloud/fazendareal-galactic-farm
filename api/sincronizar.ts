// api/sincronizar.ts - VERSÃO PARA CORRIGIR O 'UNDEFINED'
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  try {
    const data = req.body;
    const { userId } = data;

    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId é obrigatório' });
    }

    const { db } = await getDatabase();
    const usersCollection = db.collection('users');
    const numericUserId = typeof userId === 'string' ? parseInt(userId) : userId;
    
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
      lastUpdated: new Date()
    };

    await usersCollection.updateOne(
      { userId: numericUserId },
      { $set: updateData },
      { upsert: true }
    );

    // ✅ CORREÇÃO: Retornando o campo 'message' e também 'data' para garantir que o front leia
    // Se o seu front usa console.log("...:", res.message) ou res.data, agora ambos existem.
    const responseMessage = "Sucesso"; 
    
    return res.status(200).json({ 
      success: true, 
      message: responseMessage,
      data: responseMessage // Enviando em dois campos para garantir compatibilidade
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
