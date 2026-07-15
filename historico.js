const { MongoClient } = require('mongodb');

const uri = "mongodb+srv://Fazendaapi:CwyshGS7VrZ1fpxL@fazedaatualizada.5bh07bp.mongodb.net/";
const client = new MongoClient(uri);

async function run() {
  try {
    await client.connect();
    const db = client.db("game");
    const users = db.collection("users");
    
    // Buscar todos os usuários
    const todos = await users.find().toArray();
    
    console.log(`📊 Total de usuários: ${todos.length}\n`);
    
    // Cabeçalho da tabela
    console.log("ID".padEnd(15) + "SALDO".padEnd(10) + "TICKETS".padEnd(10) + "NÍVEL");
    console.log("-".repeat(45));
    
    // Listar cada usuário
    todos.forEach(u => {
      const id = String(u.userId).padEnd(15);
      const saldo = String(u.saldo).padEnd(10);
      const tickets = String(u.tickets).padEnd(10);
      const nivel = u.nivel || 1;
      
      console.log(`${id}${saldo}${tickets}${nivel}`);
    });
    
    // Resumo
    const totalSaldo = todos.reduce((sum, u) => sum + (u.saldo || 0), 0);
    const totalTickets = todos.reduce((sum, u) => sum + (u.tickets || 0), 0);
    
    console.log("\n" + "=".repeat(45));
    console.log(`💰 Total em TERRA: ${totalSaldo}`);
    console.log(`🎫 Total em Tickets: ${totalTickets}`);
    
  } catch (err) {
    console.error("❌ Erro:", err.message);
  } finally {
    await client.close();
  }
}

run();
