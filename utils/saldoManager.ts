import { MongoClient, Db, Collection } from "mongodb";

const MONGODB_URI = process.env.MONGODB_URI!;
const DB_NAME = "game";

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;

export interface User {
  userId: number;
  name?: string;
  saldo: number;
  tickets: number;
  nivel: number;
  xp: number;
  energia: number;
  lastUpdated: Date;
  createdAt: Date;
}

export interface SaldoOperation {
  type: 'credit' | 'debit' | 'withdraw' | 'convert_tickets';
  amount: number;
  description: string;
}

export async function getDatabase(): Promise<{ client: MongoClient; db: Db }> {
  if (cachedClient && cachedDb) {
    return { client: cachedClient, db: cachedDb };
  }

  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db(DB_NAME);

  cachedClient = client;
  cachedDb = db;

  return { client, db };
}

export class SaldoManager {
  private users: Collection<User>;

  constructor(db: Db) {
    this.users = db.collection<User>("users");
  }

  async getUser(userId: number): Promise<User | null> {
    return this.users.findOne({ userId: Number(userId) });
  }

  async getOrCreateUser(
    userId: number,
    defaults: Partial<User> = {}
  ): Promise<User> {

    const existing = await this.getUser(userId);
    if (existing) return existing;

    const now = new Date();

    const newUser: User = {
      userId,
      name: `Jogador ${userId.toString().slice(-4)}`,
      saldo: 0,
      tickets: 5000,
      nivel: 1,
      xp: 0,
      energia: 100,
      lastUpdated: now,
      createdAt: now,
      ...defaults
    };

    await this.users.insertOne(newUser);
    return newUser;
  }

  // ==============================
  // 💰 CREDITAR TERRA
  // ==============================
  async creditarTERRA(
    userId: number,
    amount: number,
    operation: SaldoOperation
  ): Promise<{ success: boolean; newBalance: number }> {

    const result = await this.users.findOneAndUpdate(
      { userId: Number(userId) },
      {
        $inc: { saldo: amount },
        $set: { lastUpdated: new Date() }
      },
      {
        returnDocument: "after",
        upsert: true
      }
    );

    if (!result.value) {
      throw new Error("Erro ao creditar saldo");
    }

    return {
      success: true,
      newBalance: result.value.saldo
    };
  }

  // ==============================
  // 💸 DEBITAR TERRA
  // ==============================
  async debitarTERRA(
    userId: number,
    amount: number,
    operation: SaldoOperation
  ): Promise<{ success: boolean; newBalance: number }> {

    const result = await this.users.findOneAndUpdate(
      {
        userId: Number(userId),
        saldo: { $gte: amount }
      },
      {
        $inc: { saldo: -amount },
        $set: { lastUpdated: new Date() }
      },
      {
        returnDocument: "after"
      }
    );

    if (!result.value) {
      throw new Error("Saldo insuficiente no jogo");
    }

    return {
      success: true,
      newBalance: result.value.saldo
    };
  }
}
