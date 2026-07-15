const { MongoClient } = require('mongodb');

const uri = "mongodb+srv://Fazendaapi:CwyshGS7VrZ1fpxL@fazedaatualizada.5bh07bp.mongodb.net/";
const client = new MongoClient(uri);

async function run() {
  try {
    await client.connect();
    console.log("✅ Conectado ao MongoDB!");
    
    const db = client.db("game");
    const users = db.collection("users");
    
    // Verificar se usuário já existe
    const existe = await users.findOne({ userId: 6749254457 });
    if (existe) {
      console.log("⚠️ Usuário já existe! Atualizando saldo...");
      await users.updateOne(
        { userId: 6749254457 },
        { $set: { saldo: 1000, lastUpdated: new Date() } }
      );
    } else {
      // Criar novo usuário
      await users.insertOne({
        userId: 6749254457,
        saldo: 1000,
        tickets: 5000,
        nivel: 10,
        xp: 2500,
        energia: 100,
        lastUpdated: new Date(),
        createdAt: new Date()
      });
      console.log("✅ Usuário criado com sucesso!");
    }
    
    // Mostrar o saldo atual
    const user = await users.findOne({ userId: 6749254457 });
    console.log(`💰 Saldo atual: ${user.saldo} TERRA`);
    
  } catch (err) {
    console.error("❌ Erro:", err);
  } finally {
    await client.close();
  }
}

run();
