import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase } from '../utils/saldoManager';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Responder preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Apenas POST permitido
  if (req.method !== 'POST') {
    return res.status(405).json({ 
      success: false, 
      error: 'Método não permitido' 
    });
  }

  try {
    const { userId, name } = req.body;

    if (!userId) {
      return res.status(400).json({ 
        success: false, 
        error: 'userId é obrigatório' 
      });
    }

    if (!name) {
      return res.status(400).json({ 
        success: false, 
        error: 'name é obrigatório' 
      });
    }

    console.log(`🔄 Atualizando nome do usuário ${userId} para: ${name}`);

    const { db } = await getDatabase();
    
    // Atualizar apenas o campo name
    const result = await db.collection('users').updateOne(
      { userId: parseInt(userId) },
      { 
        $set: { 
          name: name,
          lastUpdated: new Date() 
        } 
      },
      { upsert: true } // Cria se não existir
    );

    console.log(`✅ Nome atualizado: ${result.modifiedCount} documentos modificados`);

    return res.status(200).json({
      success: true,
      message: 'Nome atualizado com sucesso',
      data: {
        userId: parseInt(userId),
        name: name
      }
    });

  } catch (error: any) {
    console.error('❌ Erro ao atualizar nome:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro interno',
      details: error?.message || 'Erro desconhecido'
    });
  }
}
