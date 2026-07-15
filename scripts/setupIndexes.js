const { MongoClient } = require('mongodb');

async function setup() {
  const client = new MongoClient(process.env.MONGODB_URI);
  
  try {
    await client.connect();
    const db = client.db('game');

    console.log('Criando indexes...');

    await db.collection('users').createIndex({ userId: 1 }, { unique: true });
    await db.collection('users').createIndex({ withdrawLock: 1 });
    
    await db.collection('withdraws').createIndex({ userId: 1, status: 1, createdAt: -1 });
    await db.collection('withdraws').createIndex({ status: 1, createdAt: 1 });
    await db.collection('withdraws').createIndex({ txHash: 1 }, { sparse: true });

    console.log('Indexes criados!');
    
    const usersIdx = await db.collection('users').indexes();
    const withdrawsIdx = await db.collection('withdraws').indexes();
    
    console.log('Users:', usersIdx.map(i => i.name));
    console.log('Withdraws:', withdrawsIdx.map(i => i.name));

  } catch (err) {
    console.error('Erro:', err);
  } finally {
    await client.close();
  }
}

setup();
