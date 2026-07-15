import React, { useEffect, useState } from 'react';
import WebApp from '@twa-dev/sdk'; // Para pegar o userId do Telegram

interface Skin {
  id: string;
  name: string;
  imageUrl: string;
  // Outras propriedades da skin
}

function UserSkinsDisplay() {
  const [userSkins, setUserSkins] = useState<string[]>([]); // Apenas IDs das skins
  const [allSkins, setAllSkins] = useState<Skin[]>([]); // Todas as skins disponíveis
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchSkins = async () => {
      if (!WebApp.initDataUnsafe.user?.id) {
        setError('ID do usuário Telegram não encontrado.');
        setLoading(false);
        return;
      }

      const telegramUserId = WebApp.initDataUnsafe.user.id;

      try {
        // 1. Buscar todas as skins disponíveis para exibir na loja
        const allSkinsRes = await fetch('/api/skins'); // <-- Seu endpoint de listagem de skins
        const allSkinsData = await allSkinsRes.json();
        if (allSkinsData.success) {
          setAllSkins(allSkinsData.skins);
        } else {
          throw new Error(allSkinsData.message || 'Falha ao carregar skins.');
        }

        // 2. Buscar as skins que o usuário já possui
        const userSkinsRes = await fetch(`/api/userSkins?userId=${telegramUserId}`); // <-- SEU NOVO ENDPOINT
        const userSkinsData = await userSkinsRes.json();
        setUserSkins(userSkinsData.skins);

      } catch (err: any) {
        console.error('Erro ao buscar skins:', err);
        setError(`Não foi possível carregar as skins: ${err.message}`);
      } finally {
        setLoading(false);
      }
    };

    fetchSkins();
  }, []);

  if (loading) return <div>Carregando skins...</div>;
  if (error) return <div>Erro: {error}</div>;

  return (
    <div>
      <h2>Minhas Skins</h2>
      {userSkins.length === 0 ? (
        <p>Você ainda não possui nenhuma skin. Visite a loja!</p>
      ) : (
        <ul>
          {allSkins.map(skin => {
            const isUnlocked = userSkins.includes(skin.id);
            return (
              <li key={skin.id} style={{ opacity: isUnlocked ? 1 : 0.5 }}>
                <img src={skin.imageUrl} alt={skin.name} style={{ width: 50, height: 50 }} />
                {skin.name} {isUnlocked ? '(Desbloqueada)' : '(Bloqueada)'}
                {/* Aqui você pode adicionar lógica para ativar/desativar skins */}
              </li>
            );
          })}
        </ul>
      )}
      {/* Botão para ir para a loja, se houver skins bloqueadas */}
      {allSkins.some(s => !userSkins.includes(s.id)) && (
        <button onClick={() => {/* Navegar para a seção de loja no Mini App */}}>
          Explorar Loja de Skins
        </button>
      )}
    </div>
  );
}

export default UserSkinsDisplay;
