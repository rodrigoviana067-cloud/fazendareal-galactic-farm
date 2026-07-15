// api/sacar.ts - VERSÃO CORRIGIDA
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDatabase, SaldoManager } from '../utils/saldoManager';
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  try {
    const { userId, amount, destinationAddress } = req.body;
    if (!userId || !amount || !destinationAddress) {
      return res.status(400).json({ error: 'Campos obrigatórios faltando' });
    }
    if (amount < MIN_SAQUE) {
      return res.status(400).json({ error: `Mínimo: ${MIN_SAQUE} TERRA` });
    }

    const { db } = await getDatabase();
    const manager = new SaldoManager(db);
    const numericUserId = parseInt(userId);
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

    // ✅ CORREÇÃO 1: Query ID único e válido
    const queryId = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
    
    // ✅ CORREÇÃO 2: Forward payload correto (comentário opcional)
    const comentario = `Saque ${amount} TERRA`;
    const forwardPayload = beginCell()
      .storeUint(0, 32)  // OpCode 0 = TextComment
      .storeStringTail(comentario)
      .endCell();

    // ✅ CORREÇÃO 3: Aumentar forward TON amount
    const forwardTonAmount = 150_000_000n; // 0.15 TON

    // ✅ CORREÇÃO 4: Corpo da transferência Jetton
    const transferBody = beginCell()
      .storeUint(0xf8a7ea5, 32)        // op::transfer
      .storeUint(queryId, 64)          // query_id único
      .storeCoins(valorNano)           // amount
      .storeAddress(destino)           // destination
      .storeAddress(wallet.address)    // response_destination
      .storeBit(0)                     // custom_payload: null
      .storeCoins(forwardTonAmount)    // forward_ton_amount
      .storeBit(1)                     // forward_payload in ref
      .storeRef(forwardPayload)        // forward_payload
      .endCell();

    console.log("📤 Enviando transferência:", {
      seqno,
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
          value: toNano('0.35'),  // ✅ AUMENTADO: 0.35 TON para garantir gas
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
