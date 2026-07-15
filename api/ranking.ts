import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Método não permitido' });
  }

  try {
    console.log("🔄 Buscando ranking...");
    
    const { db } = await getDatabase();
    
    if (!db) {
      throw new Error("Banco de dados não conectado");
    }
    
    const users = await db.collection('users')
      .find({})
      .project({ 
        _id: 0, 
        userId: 1, 
        name: 1, 
        nivel: 1, 
        tickets: 1, 
        saldo: 1 
      })
      .sort({ nivel: -1, tickets: -1 })
      .limit(50)
      .toArray();
    
    console.log(`✅ Ranking encontrado: ${users.length} usuários`);
    
    return res.status(200).json({
      success: true,
      ranking: users.map(u => ({
        name: u.name || `Jogador ${u.userId.toString().slice(-4)}`,
        nivel: u.nivel || 1,
        tickets: u.tickets || 0,
        terraToken: u.saldo || 0
      }))
    });
    
  } catch (error: any) {
    console.error('❌ Erro no ranking:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro interno',
      details: error.message
    });
  }
}
