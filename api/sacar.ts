// api/sacar.ts - VERSÃO COM AUTENTICAÇÃO
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase, SaldoManager } from '../utils/saldoManager';
import { verificarTelegramInitData } from '../utils/verifyTelegram';
import {
  Address,
  toNano,
  beginCell,
  internal,
  SendMode,
  TonClient,
  WalletContractV5R1
} from '@ton/ton';
import { mnemonicToPrivateKey } from '@ton/crypto';

const TAXA_SAQUE = 0.10;
const MIN_SAQUE = 5;
const DECIMAIS = 9;

const ADMIN_WALLET = 'UQDxQVvR1EaRooLgcSSkiyR9nr0yNkcg2JLzU1HJ5yX-oVzP';
const ADMIN_JETTON_WALLET_RAW = '0:1e68b2d87d0c49f596225407948623baaa4457c400940b1e1354aadc7fa2c651';

const TONCENTER_URL = 'https://toncenter.com/api/v2/jsonRPC';
const TONCENTER_API_KEY = process.env.TONCENTER_API_KEY;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  try {
    // ANTES: pegava userId direto do corpo da requisição, sem checar quem tava pedindo.
    const { initData, amount, destinationAddress } = req.body;

    if (!BOT_TOKEN) {
      console.error('❌ TELEGRAM_BOT_TOKEN não configurado nas variáveis de ambiente');
      return res.status(500).json({ error: 'Configuração do servidor incompleta' });
    }
    if (!initData) {
      return res.status(401).json({ error: 'Sessão do Telegram ausente' });
    }

    const verificacao = verificarTelegramInitData(initData, BOT_TOKEN);
    if (!verificacao.valido || !verificacao.userId) {
      console.warn('⚠️ Tentativa de saque com initData inválido');
      return res.status(401).json({ error: 'Sessão inválida ou expirada' });
    }

    // A partir daqui, numericUserId vem do initData VERIFICADO — nunca do corpo da requisição.
    const numericUserId = verificacao.userId;

    if (!amount || !destinationAddress) {
      return res.status(400).json({ error: 'Campos obrigatórios faltando' });
    }
    if (amount < MIN_SAQUE) {
      return res.status(400).json({ error: `Mínimo: ${MIN_SAQUE} TERRA` });
    }

    const { db } = await getDatabase();
    const manager = new SaldoManager(db);
    const user = await manager.getOrCreateUser(numericUserId);

    if (user.saldo < amount) {
      return res.status(400).json({ error: 'Saldo insuficiente', saldoAtual: user.saldo });
    }

    const valorLiquido = amount * (1 - TAXA_SAQUE);
    const valorNano = BigInt(Math.floor(valorLiquido * 10 ** DECIMAIS));

    const jettonWalletAddress = Address.parse(ADMIN_JETTON_WALLET_RAW);
    console.log("✅ Jetton Wallet:", jettonWalletAddress.toString());

    const mnemonic = process.env.TESOURARIA_SEED_PHRASE?.split(' ');
    if (!mnemonic || mnemonic.length !== 24) throw new Error('Seed phrase inválida');

    const keyPair = await mnemonicToPrivateKey(mnemonic);
    const wallet = WalletContractV5R1.create({ workChain: 0, publicKey: keyPair.publicKey });

    // Verificação de segurança
    const derivedRaw = wallet.address.toRawString();
    const adminRaw = Address.parse(ADMIN_WALLET).toRawString();
    if (derivedRaw !== adminRaw) throw new Error('Wallet derivada não corresponde ao ADMIN_WALLET');

    const client = new TonClient({ endpoint: TONCENTER_URL, apiKey: TONCENTER_API_KEY });
    const provider = client.provider(wallet.address);
    const seqno = await wallet.getSeqno(provider);
    const destino = Address.parse(destinationAddress);

    const queryId = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));

    const comentario = `Saque ${amount} TERRA`;
    const forwardPayload = beginCell()
      .storeUint(0, 32)
      .storeStringTail(comentario)
      .endCell();

    const forwardTonAmount = 150_000_000n; // 0.15 TON

    const transferBody = beginCell()
      .storeUint(0xf8a7ea5, 32)
      .storeUint(queryId, 64)
      .storeCoins(valorNano)
      .storeAddress(destino)
      .storeAddress(wallet.address)
      .storeBit(0)
      .storeCoins(forwardTonAmount)
      .storeBit(1)
      .storeRef(forwardPayload)
      .endCell();

    console.log("📤 Enviando transferência:", {
      seqno,
      userId: numericUserId,
      queryId: queryId.toString(),
      amount: valorNano.toString(),
      destination: destinationAddress,
      forwardTon: forwardTonAmount.toString()
    });

    await wallet.sendTransfer(provider, {
      seqno,
      secretKey: keyPair.secretKey,
      messages: [
        internal({
          to: jettonWalletAddress,
          value: toNano('0.35'),
          body: transferBody,
          bounce: true
        })
      ],
      sendMode: SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS
    });

    const operacao = {
      type: 'withdraw' as const,
      amount,
      description: `Saque ${amount} TERRA para ${destinationAddress.slice(0, 10)}...`
    };
    await manager.debitarTERRA(numericUserId, amount, operacao);

    return res.status(200).json({
      success: true,
      message: 'Saque enviado com sucesso',
      data: {
        amount,
        netAmount: valorLiquido,
        destination: destinationAddress,
        queryId: queryId.toString(),
        explorer: `https://tonscan.org/address/${wallet.address.toString({ bounceable: true })}`
      }
    });

  } catch (err: any) {
    console.error('❌ Erro:', err);
    return res.status(500).json({ error: 'Erro interno', details: err.message });
  }
}
