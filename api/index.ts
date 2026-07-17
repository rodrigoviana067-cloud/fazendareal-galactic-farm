import { VercelRequest, VercelResponse } from '@vercel/node';

// Importa todos os handlers
import health from './health';
import ranking from './ranking';
import getSkins from './getSkins';
import reward from './reward';
import sacar from './sacar';
import sincronizar from './sincronizar';
import visitar from './visitar';
import atualizarNome from './atualizar-nome';
import desbloquearSkin from './desbloquearSkin';
import anuncioStatus from './anuncio-status';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { path } = req.query;
  const url = req.url?.split('?')[0] || '';

  // Roteamento baseado no path
  if (url === '/api/health' || url === '/health') return health(req, res);
  if (url === '/api/ranking' || url === '/ranking') return ranking(req, res);
  if (url === '/api/getSkins' || url === '/getSkins') return getSkins(req, res);
  if (url === '/api/reward' || url === '/reward') return reward(req, res);
  if (url === '/api/sacar' || url === '/sacar') return sacar(req, res);
  if (url === '/api/sincronizar' || url === '/sincronizar') return sincronizar(req, res);
  if (url === '/api/visitar' || url === '/visitar') return visitar(req, res);
  if (url === '/api/atualizar-nome' || url === '/atualizar-nome') return atualizarNome(req, res);
  if (url === '/api/desbloquearSkin' || url === '/desbloquearSkin') return desbloquearSkin(req, res);
  if (url === '/api/anuncio-status' || url === '/anuncio-status') return anuncioStatus(req, res);

  // Fallback
  return res.status(404).json({ error: 'Endpoint não encontrado' });
}
