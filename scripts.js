    const navMenu = document.getElementById('navMenu');
    const contentArea = document.getElementById('contentArea');
    let currentTab = 'token';
    let tokenData = {
      token: null,
      userId: null,
      login: null,
      clientId: null,
      refreshToken: null,
      expiresIn: null, 
      obtainmentTimestamp: null, 
      clientSecret: null 
    };

    function getToken() {
      return tokenData.token;
    }
    function getClientId() {
      return tokenData.clientId;
    }
    function setToken(token, refreshToken = null, expiresIn = null, clientId = null, clientSecret = null) {
      tokenData.token = token;
      if (refreshToken) tokenData.refreshToken = refreshToken;
      if (expiresIn) tokenData.expiresIn = expiresIn;
      if (clientId) tokenData.clientId = clientId;
      if (clientSecret) tokenData.clientSecret = clientSecret;
      tokenData.obtainmentTimestamp = Date.now();
      localStorage.setItem('twitchTokenData', JSON.stringify(tokenData));
    }

    function removeToken() {
      tokenData = { token: null, userId: null, login: null, clientId: null, refreshToken: null, expiresIn: null, obtainmentTimestamp: null, clientSecret: null };
      localStorage.removeItem('twitchTokenData');
    }

    function getUserId() {
      return tokenData.userId;
    }

    function loadTokenFromStorage() {
      const savedData = localStorage.getItem('twitchTokenData');
      if (savedData) {
        try {
          const parsedData = JSON.parse(savedData);
          tokenData = parsedData;
          if (tokenData.token && tokenData.expiresIn && tokenData.obtainmentTimestamp) {
            const now = Date.now();
            const expired = (now - tokenData.obtainmentTimestamp) / 1000 > (tokenData.expiresIn - 60);
            if (expired) {
              return null;
            }
          }
          return tokenData.token;
        } catch (e) {
          console.error('Ошибка при загрузке данных токена:', e);
          removeToken();
          return null;
        }
      }
      const savedToken = localStorage.getItem('twitchToken'); 
      if (savedToken) {
        setToken(savedToken);
        return savedToken;
      }
      return null;
    }
    function showAlert(message, type = 'info') {
      return `<div class="alert alert-${type}" role="alert">${message}</div>`;
    }
    async function validateToken(token) {
      try {
        const resp = await fetch('https://id.twitch.tv/oauth2/validate', {
          headers: { 'Authorization': `OAuth ${token}` }
        });
        if (resp.status === 200) {
          const data = await resp.json();
          return data;
        }
        return null;
      } catch {
        return null;
      }
    }
    async function refreshAccessToken(refreshToken, clientId, clientSecret) {
      try {
        const resp = await fetch('https://id.twitch.tv/oauth2/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
            client_id: clientId,
            client_secret: clientSecret
          }).toString()
        });

        if (resp.status === 200) {
          const data = await resp.json();
          return data;
        }
        return null;
      } catch (e) {
        console.error('Ошибка при обновлении токена:', e);
        return null;
      }
    }

    function canManageChannel(scopes) {
      if (!scopes || !Array.isArray(scopes)) return false;
      return scopes.includes('channel:manage:broadcast');
    }

    async function getBroadcasterId(channelName, token, clientId) {
      const userResp = await fetch(`https://api.twitch.tv/helix/users?login=${encodeURIComponent(channelName)}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!userResp.ok) {
        throw new Error(`Не удалось получить ID канала: ${userResp.status} ${userResp.statusText}`);
      }

      const userData = await userResp.json();
      if (!userData.data || userData.data.length === 0) {
        throw new Error('Канал не найден');
      }
      return userData.data[0].id;
    }

    async function getChannelInfo(broadcasterId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/channels?broadcaster_id=${broadcasterId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        throw new Error(`Не удалось получить информацию о канале: ${resp.status} ${resp.statusText}`);
      }

      const data = await resp.json();
      return data.data && data.data.length > 0 ? data.data[0] : null;
    }

    async function getStreamInfo(broadcasterId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/streams?user_id=${broadcasterId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        throw new Error(`Не удалось получить информацию о стриме: ${resp.status} ${resp.statusText}`);
      }

      const data = await resp.json();
      return data.data && data.data.length > 0 ? data.data[0] : null;
    }
    async function getGameInfo(gameId, token, clientId) {
      if (!gameId || gameId === '0') return null;
      
      const resp = await fetch(`https://api.twitch.tv/helix/games?id=${gameId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) return null;

      const data = await resp.json();
      return data.data && data.data.length > 0 ? data.data[0] : null;
    }

    async function searchGames(query, token, clientId) {
      if (!query) return [];
      
      const resp = await fetch(`https://api.twitch.tv/helix/search/categories?query=${encodeURIComponent(query)}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) return [];

      const data = await resp.json();
      return data.data || [];
    }

    async function updateChannelInfo(broadcasterId, updateData, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/channels?broadcaster_id=${broadcasterId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateData),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при обновлении канала: ${resp.status} ${msg}`);
      }

      return resp.status === 204;
    }
    async function sendMessage(channelName, message) {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();

      if (!token || !userId || !clientId) {
        throw new Error('Отсутствуют необходимые данные для отправки сообщения');
      }

      const broadcaster_id = await getBroadcasterId(channelName, token, clientId);

      const body = {
        broadcaster_id: broadcaster_id,
        sender_id: userId,
        message: message
      };

      const sendResp = await fetch('https://api.twitch.tv/helix/chat/messages', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (sendResp.status === 200) {
        const respData = await sendResp.json();
        return respData;
      } else {
        const errData = await sendResp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : sendResp.statusText;
        throw new Error(`Ошибка при отправке сообщения: ${sendResp.status} ${msg}`);
      }
    }
    async function getModerators(broadcasterId, token, clientId) {
      let allModerators = [];
      let cursor = null;

      do {
        const url = `https://api.twitch.tv/helix/moderation/moderators?broadcaster_id=${broadcasterId}${cursor ? `&after=${cursor}` : ''}`;
        const resp = await fetch(url, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': clientId,
          }
        });

        if (!resp.ok) {
          throw new Error(`Ошибка при получении списка модераторов: ${resp.status} ${resp.statusText}`);
        }

        const data = await resp.json();
        allModerators = allModerators.concat(data.data);
        cursor = data.pagination?.cursor;
      } while (cursor);

      return allModerators;
    }

    async function getChannelRewards(broadcasterId, token, clientId) {
      const url = `https://api.twitch.tv/helix/channel_points/custom_rewards?broadcaster_id=${broadcasterId}`;
      const resp = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        throw new Error(`Ошибка при получении наград: ${resp.status} ${resp.statusText}`);
      }

      const data = await resp.json();
      reward_info = [];
      for (const reward of data.data) {
        reward_info.push({
          id: reward.id,
          title: reward.title,
          description: reward.description,
          is_enabled: reward.is_enabled,
          is_paused: reward.is_paused,
          is_in_stock: reward.is_in_stock,
          is_user_input_required: reward.is_user_input_required,
          is_max_per_stream_enabled: reward.is_max_per_stream_enabled,
          is_max_per_user_per_stream_enabled: reward.is_max_per_user_per_stream_enabled,
          cost: reward.cost,
          background_color: reward.background_color,
        });
      }
      return reward_info;
    }
    async function getChatSettings(broadcasterId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/chat/settings?broadcaster_id=${broadcasterId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        throw new Error(`Не удалось получить настройки чата: ${resp.status} ${resp.statusText}`);
      }

      const data = await resp.json();
      return data.data && data.data.length > 0 ? data.data[0] : null;
    }
    async function addModerator(broadcasterId, userId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/moderation/moderators?broadcaster_id=${broadcasterId}&user_id=${userId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при добавлении модератора: ${resp.status} ${msg}`);
      }

      return true;
    }
    async function removeModerator(broadcasterId, userId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/moderation/moderators?broadcaster_id=${broadcasterId}&user_id=${userId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при удалении модератора: ${resp.status} ${msg}`);
      }

      return true;
    }
    async function getVIPs(broadcasterId, token, clientId) {
      let allVIPs = [];
      let cursor = null;

      do {
        const url = `https://api.twitch.tv/helix/channels/vips?broadcaster_id=${broadcasterId}${cursor ? `&after=${cursor}` : ''}`;
        const resp = await fetch(url, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': clientId,
          }
        });

        if (!resp.ok) {
          throw new Error(`Не удалось получить список випов: ${resp.status} ${resp.statusText}`);
        }

        const data = await resp.json();
        allVIPs = allVIPs.concat(data.data || []);
        cursor = data.pagination?.cursor || null;
      } while (cursor);

      return allVIPs;
    }
    async function addVIP(broadcasterId, userId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/channels/vips?broadcaster_id=${broadcasterId}&user_id=${userId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при добавлении випа: ${resp.status} ${msg}`);
      }

      return true;
    }
    async function removeVIP(broadcasterId, userId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/channels/vips?broadcaster_id=${broadcasterId}&user_id=${userId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при удалении випа: ${resp.status} ${msg}`);
      }

      return true;
    }
    async function getUsersInfo(logins, token, clientId) {
      if (!logins.length) return [];
      
      const query = logins.map(login => `login=${encodeURIComponent(login)}`).join('&');
      const resp = await fetch(`https://api.twitch.tv/helix/users?${query}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) return [];

      const data = await resp.json();
      return data.data || [];
    }
    function renderNav(hasToken) {
      navMenu.innerHTML = '';

      const tokenTab = document.createElement('div');
      tokenTab.className = 'nav-link';
      tokenTab.textContent = 'Проверка токена';
      tokenTab.dataset.tab = 'token';
      navMenu.appendChild(tokenTab);

      if (hasToken) {
        const tabs = [
          { name: 'Разрешения токена', tab: 'scopes' },
          { 
            name: 'Пользователь', 
            tab: 'user',
            subTabs: [
              { name: 'Общее', tab: 'user-general' },
              { name: 'Подключиться к чату', tab: 'user-connect-chat' }
            ]
          },
          { 
            name: 'Канал', 
            tab: 'channel',
            subTabs: [
              { name: 'Общее', tab: 'channel-general' },
              { name: 'Награды', tab: 'channel-rewards' },
              { name: 'Модераторы', tab: 'channel-moderators' },
              { name: 'Випы', tab: 'channel-vips' },
              { name: 'Ставка', tab: 'channel-predictions' },
              { name: 'Опрос', tab: 'channel-polls' },
              { name: 'Рейд', tab: 'channel-raid' },
              { name: 'Настройки чата', tab: 'channel-chat-settings' }
            ]
          },
        ];

        for (const t of tabs) {
          const tabEl = document.createElement('div');
          tabEl.className = 'nav-link';
          tabEl.textContent = t.name;
          tabEl.dataset.tab = t.tab;
          navMenu.appendChild(tabEl);

          if (t.subTabs) {
            const subNav = document.createElement('div');
            subNav.className = 'sub-nav';
            for (const st of t.subTabs) {
              const subTabEl = document.createElement('div');
              subTabEl.className = 'nav-link';
              subTabEl.textContent = st.name;
              subTabEl.dataset.tab = st.tab;
              subNav.appendChild(subTabEl);
            }
            navMenu.appendChild(subNav);
          }
        }

        const logoutBtn = document.createElement('button');
        logoutBtn.className = 'logout-btn';
        logoutBtn.id = 'logoutBtn';
        logoutBtn.textContent = `Выйти (${tokenData.login})`;
        navMenu.appendChild(logoutBtn);

        logoutBtn.addEventListener('click', () => {
          removeToken();
          alert('Вы вышли. Токен удалён.');
          initialize();
        });
      }
    }
    function renderTokenForm() {
      contentArea.innerHTML = `
        <h1>Введите токены Twitch</h1>
        <form id="tokenForm" novalidate>
          <div class="mb-3">
            <label for="tokenInput" class="form-label">OAuth токен</label>
            <input type="text" class="form-control" id="tokenInput" placeholder="Введите OAuth токен" autocomplete="off" required />
          </div>
          <button type="submit" class="btn btn-primary">Проверить и сохранить Access Token</button>
          <div id="tokenAlert"></div>
        </form>

        <hr class="my-4">

        <h2>Обновить Access Token</h2>
        <form id="refreshTokenForm" novalidate>
          <div class="mb-3">
            <label for="refreshTokenInput" class="form-label">Refresh Token</label>
            <input type="text" class="form-control" id="refreshTokenInput" placeholder="Введите Refresh Token" autocomplete="off" />
          </div>
          <div class="mb-3">
            <label for="clientIdRefreshInput" class="form-label">Client ID</label>
            <input type="text" class="form-control" id="clientIdRefreshInput" placeholder="Введите Client ID" autocomplete="off" />
          </div>
          <div class="mb-3">
            <label for="clientSecretRefreshInput" class="form-label">Client Secret</label>
            <input type="password" class="form-control" id="clientSecretRefreshInput" placeholder="Введите Client Secret" autocomplete="off" />
          </div>
          <button type="submit" class="btn btn-secondary">Обновить Access Token</button>
          <div id="refreshTokenAlert" class="mt-2"></div>
        </form>
      `;

      const form = document.getElementById('tokenForm');
      const tokenInput = document.getElementById('tokenInput');
      const tokenAlert = document.getElementById('tokenAlert');

      const refreshTokenForm = document.getElementById('refreshTokenForm');
      const refreshTokenInput = document.getElementById('refreshTokenInput');
      const refreshTokenAlert = document.getElementById('refreshTokenAlert');
      const clientIdRefreshInput = document.getElementById('clientIdRefreshInput');
      const clientSecretRefreshInput = document.getElementById('clientSecretRefreshInput');
      if (tokenData.refreshToken) refreshTokenInput.value = tokenData.refreshToken;
      if (tokenData.clientId) clientIdRefreshInput.value = tokenData.clientId;
      if (tokenData.clientSecret) clientSecretRefreshInput.value = tokenData.clientSecret;
      if (tokenData.token) tokenInput.value = tokenData.token;
      function saveTokenData(token, data) {
        tokenData.token = token;
        tokenData.userId = data.user_id || '';
        tokenData.login = data.login || '';
        tokenData.clientId = data.client_id || '';
        if (data.refresh_token) {
          tokenData.refreshToken = data.refresh_token;
        }
        if (data.expires_in) {
          tokenData.expiresIn = data.expires_in;
        }
        if (data.client_secret) { 
          tokenData.clientSecret = data.client_secret;
        }
        tokenData.obtainmentTimestamp = Date.now();
        localStorage.setItem('twitchTokenData', JSON.stringify(tokenData));
      }

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        tokenAlert.innerHTML = '';
        const val = tokenInput.value.trim();
        if (!val) {
          tokenAlert.innerHTML = showAlert('Введите токен!', 'warning');
          return;
        }
        tokenAlert.innerHTML = showAlert('Проверяем токен...', 'info');

        const data = await validateToken(val);
        if (data) {
          saveTokenData(val, data);
          tokenAlert.innerHTML = showAlert('Токен валиден и сохранён!', 'success');
        
        } else {
          tokenAlert.innerHTML = showAlert('Невалидный токен.', 'danger');
        }
      });

      refreshTokenForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        refreshTokenAlert.innerHTML = '';
        const rToken = refreshTokenInput.value.trim();
        const clientId = clientIdRefreshInput.value.trim();
        const clientSecret = clientSecretRefreshInput.value.trim();

        if (!rToken) {
          refreshTokenAlert.innerHTML = showAlert('Введите Refresh Token!', 'warning');
          return;
        }
        if (!clientId) {
          refreshTokenAlert.innerHTML = showAlert('Введите Client ID!', 'warning');
          return;
        }
        if (!clientSecret) {
          refreshTokenAlert.innerHTML = showAlert('Введите Client Secret!', 'warning');
          return;
        }

        refreshTokenAlert.innerHTML = showAlert('Обновляем токен...', 'info');

        try {
          const data = await refreshAccessToken(rToken, clientId, clientSecret);
          if (data && data.access_token) {
            const validateData = await validateToken(data.access_token);
            if (validateData) {
              saveTokenData(data.access_token, validateData);
              refreshTokenAlert.innerHTML = showAlert('Access Token успешно обновлён и сохранён!', 'success');
              initialize();
            } else {
              refreshTokenAlert.innerHTML = showAlert('Токен обновлён, но не удалось его валидировать.', 'warning');
            }

          } else {
            refreshTokenAlert.innerHTML = showAlert('Не удалось обновить Access Token.', 'danger');
          }
        } catch (err) {
          refreshTokenAlert.innerHTML = showAlert('Ошибка при обновлении токена: ' + err.message, 'danger');
        }
      });
    }
    async function renderScopes() {
      const token = getToken();
      if (!token) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }
      contentArea.innerHTML = `<h1>Разрешения токена</h1><div id="scopesAlert">${showAlert('Загрузка...', 'info')}</div><ul class="scopes-list" id="scopesList"></ul>`;

      const scopesList = document.getElementById('scopesList');
      const scopesAlert = document.getElementById('scopesAlert');

      const data = await validateToken(token);
      if (!data) {
        scopesAlert.innerHTML = showAlert('Токен невалиден или истёк. Перейдите на вкладку "Проверка токена".', 'danger');
        scopesList.innerHTML = '';
        return;
      }
      scopesAlert.innerHTML = '';

      if (!data.scopes || data.scopes.length === 0) {
        scopesList.innerHTML = '<li>Скоупы отсутствуют</li>';
      } else {
        scopesList.innerHTML = '';
        if (data.scopes) {
          for (const scope of data.scopes) {
            const li = document.createElement('li');
            li.textContent = scope;
            scopesList.appendChild(li);
          }

        }
      }
    }
    async function getUserInfo(userId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/users?id=${userId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        throw new Error(`Не удалось получить информацию о пользователе: ${resp.status} ${resp.statusText}`);
      }

      const data = await resp.json();
      return data.data && data.data.length > 0 ? data.data[0] : null;
    }
    async function updateUserInfo(description, token, clientId) {
      const resp = await fetch('https://api.twitch.tv/helix/users', {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description: description
        })
      });

      if (!resp.ok) {
        throw new Error(`Не удалось обновить информацию о пользователе: ${resp.status} ${resp.statusText}`);
      }

      return true;
    }
    async function updateDisplayName(displayName, token, clientId) {
      const resp = await fetch('https://api.twitch.tv/helix/users', {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          display_name: displayName
        })
      });

      if (!resp.ok) {
        throw new Error(`Не удалось обновить отображаемое имя: ${resp.status} ${resp.statusText}`);
      }

      return true;
    }
    async function renderUserGeneral() {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();

      if (!token || !userId || !clientId) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Информация о пользователе</h1>
        <div id="userAlert">${showAlert('Загрузка информации о пользователе...', 'info')}</div>
        <div id="userContent"></div>
      `;

      const userAlert = document.getElementById('userAlert');
      const userContent = document.getElementById('userContent');

      try {
        const tokenValidation = await validateToken(token);
        if (!tokenValidation) {
          userAlert.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
          return;
        }

        const canEditUser = tokenValidation.scopes ? tokenValidation.scopes.includes('user:edit') : false;
        const userInfo = await getUserInfo(userId, token, clientId);
        
        if (!userInfo) {
          userAlert.innerHTML = showAlert('Не удалось получить информацию о пользователе.', 'danger');
          return;
        }

        userAlert.innerHTML = '';

        let html = `
          <div class="channel-info-card">
            <h3>Основная информация</h3>
            <div class="channel-info-row">
              <div class="channel-info-label">ID пользователя:</div>
              <div class="channel-info-value">${userInfo.id}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Логин:</div>
              <div class="channel-info-value">${userInfo.login}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Отображаемое имя:</div>
              <div class="channel-info-value">${userInfo.display_name}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Тип аккаунта:</div>
              <div class="channel-info-value">${userInfo.type || 'Обычный'}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Дата создания:</div>
              <div class="channel-info-value">${new Date(userInfo.created_at).toLocaleString('ru-RU')}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Аватар:</div>
              <div class="channel-info-value">
                <img src="${userInfo.profile_image_url}" alt="Аватар" style="max-width: 30px; border-radius: 50%;">
              </div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Описание:</div>
              <div class="channel-info-value">${userInfo.description || 'Отсутствует'}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Email:</div>
              <div class="channel-info-value">${userInfo.email || 'Скрыт'}</div>
            </div>
          </div>
        `;

        if (canEditUser) {
          html += `
            <div class="edit-section">
              <h3>Редактирование профиля</h3>
              <form id="userEditForm">
                <div class="mb-3">
                  <label for="editDisplayName" class="form-label">Отображаемое имя</label>
                  <input type="text" class="form-control" id="editDisplayName" value="${userInfo.display_name}" maxlength="25">
                </div>
                <div class="mb-3">
                  <label for="editDescription" class="form-label">Описание профиля</label>
                  <textarea class="form-control" id="editDescription" rows="4" maxlength="300">${userInfo.description || ''}</textarea>
                </div>
                <button type="submit" class="btn btn-success">Сохранить изменения</button>
                <div id="editResult" class="mt-3"></div>
              </form>
            </div>
          `;
        } else {
          html += `
            <div class="edit-section">
              <h3>Редактирование недоступно</h3>
              <p class="text-muted">Для редактирования профиля необходимо право <code>user:edit</code>.</p>
            </div>
          `;
        }

        userContent.innerHTML = html;

        if (canEditUser) {
          const editForm = document.getElementById('userEditForm');
          const editResult = document.getElementById('editResult');

          editForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            editResult.innerHTML = '';

            const description = document.getElementById('editDescription').value.trim();
            const displayName = document.getElementById('editDisplayName').value.trim();

            editResult.innerHTML = showAlert('Сохраняем изменения...', 'info');

            try {
              if (displayName !== userInfo.display_name) {
                await updateDisplayName(displayName, token, clientId);
              }
              if (description !== userInfo.description) {
                await updateUserInfo(description, token, clientId);
              }

              editResult.innerHTML = showAlert('Изменения успешно сохранены!', 'success');
              setTimeout(() => {
                renderUserGeneral();
              }, 2000);
            } catch (err) {
              console.error('Ошибка при сохранении:', err);
              editResult.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
            }
          });
        }

      } catch (err) {
        userAlert.innerHTML = showAlert('Ошибка при загрузке информации о пользователе: ' + err.message, 'danger');
      }
    }
    function renderUserConnectChat() {
      const token = getToken();
      if (!token) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Подключение к чату Twitch</h1>
        <form id="chatConnectForm" novalidate>
          <div class="mb-3">
            <label for="channelInput" class="form-label">Канал (имя пользователя)</label>
            <div id="channelSearchResults" class="game-search-results" style="display: none;"></div>
            <input type="text" class="form-control" id="channelInput" placeholder="Имя канала" autocomplete="off" required />
          </div>
          <button type="submit" class="btn btn-success" id="connectBtn" disabled>Подключиться к чату</button>
          <div id="connectAlert" class="mt-3"></div>
        </form>
        <div class="chat-container">
          <div id="chatMessages" class="chat-messages"></div>
          <div class="chat-input-container">
            <input type="text" id="messageInput" class="form-control" placeholder="Введите сообщение..." />
            <button id="sendMessageBtn" class="btn btn-primary">Отправить</button>
          </div>
        </div>
      `;

      const chatConnectForm = document.getElementById('chatConnectForm');
      const channelInput = document.getElementById('channelInput');
      const connectBtn = document.getElementById('connectBtn');
      const connectAlert = document.getElementById('connectAlert');
      const chatMessages = document.getElementById('chatMessages');
      const messageInput = document.getElementById('messageInput');
      const sendMessageBtn = document.getElementById('sendMessageBtn');

      channelInput.addEventListener('input', () => {
        connectBtn.disabled = channelInput.value.trim().length === 0;
      });

      let socket = null;
      let pingInterval = null;
      let searchTimeout;
      messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          const message = messageInput.value.trim();
          if (message) {
            sendMessage(channelInput.value.trim().toLowerCase(), message);
            messageInput.value = '';
          }
        }
      });

      sendMessageBtn.addEventListener('click', () => {
        const message = messageInput.value.trim();
        if (message) {
          sendMessage(channelInput.value.trim().toLowerCase(), message);
          messageInput.value = '';
        }
      });

      channelInput.addEventListener('input', async (e) => {
        connectBtn.disabled = e.target.value.trim().length === 0;

        clearTimeout(searchTimeout);
        const query = e.target.value.trim();
        if (query.length < 2) {
          document.getElementById('channelSearchResults').style.display = 'none';
          return;
        }

        searchTimeout = setTimeout(async () => {
          try {
            const users = await searchUsers(query, token, getClientId());
            const results = users.slice(0, 5).map(user => `
              <div class="user-search-item" data-login="${user.broadcaster_login}">
                <img src="${user.thumbnail_url}" alt="${user.display_name}">
                <div class="user-info">
                  <div class="user-name">${user.display_name}</div>
                  <div class="user-login">${user.broadcaster_login}</div>
                </div>
              </div>
            `).join('');
            const searchBox = document.getElementById('channelSearchResults');
            searchBox.innerHTML = results;
            searchBox.style.display = results ? 'block' : 'none';
          } catch (err) {
            console.error('Ошибка поиска:', err);
          }
        }, 300);
      });

      document.getElementById('channelSearchResults').addEventListener('click', (e) => {
        const item = e.target.closest('.user-search-item');
        if (item) {
          channelInput.value = item.dataset.login;
          connectBtn.disabled = false;
          document.getElementById('channelSearchResults').style.display = 'none';
        }
      });

      chatConnectForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const channel = channelInput.value.trim().toLowerCase();
        if (!channel) return;

        const oauthToken = getToken();
        const login = tokenData.login;

        if (!oauthToken || !login) {
          connectAlert.innerHTML = showAlert('Токен или логин пользователя не найден.', 'danger');
          return;
        }

        connectAlert.innerHTML = showAlert('Подключаемся к чату...', 'info');

        socket = new WebSocket('wss://irc-ws.chat.twitch.tv/');

        socket.onopen = () => {
            const anonNick = 'justinfan' + Math.floor(Math.random() * 80000 + 1000); 
            socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands twitch.tv/membership');
            socket.send('NICK ' + anonNick);
            socket.send('USER ' + anonNick + ' 8 * :' + anonNick);
            socket.send('JOIN #' + channel);
          connectAlert.innerHTML = showAlert('Подключено к чату канала #' + channel, 'success');
          chatMessages.innerHTML += '<div><em>Чат подключён</em></div>';

          pingInterval = setInterval(() => {
            socket.send('PING :tmi.twitch.tv');
          }, 4 * 60 * 1000);
          window.chatSocket = socket;
        };

        socket.onmessage = (event) => {
          if (event.data.startsWith('PING')) {
            socket.send('PONG :tmi.twitch.tv');
            return;
          }

          const msg = parseIRCMessage(event.data);
          if (msg && msg.command === 'PRIVMSG') {
            const displayName = msg.tags['display-name'] || msg.prefix.split('!')[0];
            const message = msg.params[1];
            const time = new Date().toLocaleTimeString();
            let badgesHtml = '';
            if (msg.tags.badges) {
              const badges = msg.tags.badges.split(',');
              badgesHtml = badges.map(badge => {
                const [type, version] = badge.split('/');
                let badgeUrl = '';
                switch(type) {
                  case 'broadcaster':
                    badgeUrl = 'https://static-cdn.jtvnw.net/badges/v1/5527c58c-fb7d-422d-b71b-f309dcb85cc1/3';
                    break;
                  case 'moderator':
                    badgeUrl = 'https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/3';
                    break;
                  case 'vip':
                    badgeUrl = 'https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/3';
                    break;
                  case 'subscriber':
                    badgeUrl = 'https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-4c04-a133-5731d2b9973c/3';
                    break;
                }
                return badgeUrl ? `<img src="${badgeUrl}" alt="${type}" class="badge" title="${type}" onerror="this.style.display='none'">` : '';
              }).join('');
            }

            chatMessages.innerHTML += `
              <div class="chat-message">
                <span class="badges">${badgesHtml}</span>
                <span class="username">${displayName}: </span>
                <span class="content">${message}</span>
                <span class="time">${time}</span>
              </div>`;
            chatMessages.scrollTop = chatMessages.scrollHeight;
          }
        };

        socket.onerror = (err) => {
          console.error('Ошибка WebSocket:', err);
          connectAlert.innerHTML = showAlert('Ошибка WebSocket подключения.', 'danger');
        };

        socket.onclose = () => {
          clearInterval(pingInterval);
          connectAlert.innerHTML = showAlert('Соединение закрыто.', 'secondary');
          chatMessages.innerHTML += '<div><em>Чат отключён</em></div>';
        };
      });
    }
    async function renderChannelGeneral() {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();

      if (!token || !userId || !clientId) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Информация о канале</h1>
        <div id="channelAlert">${showAlert('Загрузка информации о канале...', 'info')}</div>
        <div id="channelContent"></div>
      `;

      const channelAlert = document.getElementById('channelAlert');
      const channelContent = document.getElementById('channelContent');

      try {
        const tokenValidation = await validateToken(token);
        if (!tokenValidation) {
          channelAlert.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
          return;
        }

        const canManage = tokenValidation.scopes ? canManageChannel(tokenValidation.scopes) : false;
        const [channelInfo, streamInfo] = await Promise.all([
          getChannelInfo(userId, token, clientId),
          getStreamInfo(userId, token, clientId)
        ]);

        if (!channelInfo) {
          channelAlert.innerHTML = showAlert('Не удалось получить информацию о канале.', 'danger');
          return;
        }
        let gameInfo = null;
        if (channelInfo.game_id && channelInfo.game_id !== '0') {
          gameInfo = await getGameInfo(channelInfo.game_id, token, clientId);
        }
        let streamKey = null;
        if (canManage) {
          try {
            const keyResp = await fetch('https://api.twitch.tv/helix/streams/key?broadcaster_id=' + userId, {
              headers: {
                'Authorization': `Bearer ${token}`,
                'Client-Id': clientId,
              }
            });
            if (keyResp.ok) {
              const keyData = await keyResp.json();
              streamKey = keyData.data[0].stream_key;
            }
          } catch (err) {
            console.error('Ошибка при получении стрим-ключа:', err);
          }
        }

        channelAlert.innerHTML = '';
        let html = `
          <div class="channel-info-card">
            <h3>Основная информация</h3>
            <div class="channel-info-row">
              <div class="channel-info-label">Имя канала:</div>
              <div class="channel-info-value">${channelInfo.broadcaster_name}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Язык канала:</div>
              <div class="channel-info-value">${channelInfo.broadcaster_language || 'Не указан'}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Статус стрима:</div>
              <div class="channel-info-value">
                <span class="stream-status ${streamInfo ? 'live' : 'offline'}">
                  ${streamInfo ? 'В ЭФИРЕ' : 'НЕ В ЭФИРЕ'}
                </span>
              </div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Заголовок стрима:</div>
              <div class="channel-info-value">${channelInfo.title || 'Не указан'}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Игра/Категория:</div>
              <div class="channel-info-value">${gameInfo ? gameInfo.name : (channelInfo.game_name || 'Не указана')}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Задержка трансляции:</div>
              <div class="channel-info-value">${channelInfo.delay ? channelInfo.delay + ' сек' : '0 сек'}</div>
            </div>
            <div class="channel-info-row">
              <div class="channel-info-label">Брендированный контент:</div>
              <div class="channel-info-value">${channelInfo.is_branded_content ? 'Да' : 'Нет'}</div>
            </div>
            ${streamKey ? `
            <div class="channel-info-row">
              <div class="channel-info-label">Стрим-ключ:</div>
              <div class="channel-info-value">
                <div class="stream-key">
                  <span class="stream-key-text">${streamKey}</span>
                  <button class="btn btn-sm btn-secondary copy-key" data-key="${streamKey}">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-clipboard" viewBox="0 0 16 16">
                      <path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/>
                      <path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            ` : ''}
            ${channelInfo.tags && channelInfo.tags.length > 0 ? `
            <div class="channel-info-row">
              <div class="channel-info-label">Теги:</div>
              <div class="channel-info-value">
                <div class="tags-list">
                  ${channelInfo.tags.map(tag => `<span class="tag-item">${tag}</span>`).join('')}
                </div>
              </div>
            </div>
            ` : ''}
          </div>
        `;
        if (streamInfo) {
          html += `
            <div class="channel-info-card">
              <h3>Информация о текущем стриме</h3>
              <div class="channel-info-row">
                <div class="channel-info-label">Зрители:</div>
                <div class="channel-info-value">${streamInfo.viewer_count.toLocaleString()}</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Начало стрима:</div>
                <div class="channel-info-value">${new Date(streamInfo.started_at).toLocaleString('ru-RU')}</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Тип стрима:</div>
                <div class="channel-info-value">${streamInfo.type === 'live' ? 'Прямой эфир' : streamInfo.type}</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Миниатюра:</div>
                <div class="channel-info-value">
                  <img src="${streamInfo.thumbnail_url.replace('{width}', '320').replace('{height}', '180')}" 
                       alt="Миниатюра стрима" style="max-width: 320px; border-radius: 4px;">
                </div>
              </div>
            </div>
          `;
        }
        if (canManage) {
          html += `
            <div class="edit-section">
              <h3>Редактирование канала</h3>
              <p class="text-warning">У вас есть права на изменение настроек канала.</p>
              <form id="channelEditForm">
                <div class="row">
                  <div class="col-md-6 mb-3">
                    <label for="editTitle" class="form-label">Заголовок стрима</label>
                    <input type="text" class="form-control" id="editTitle" value="${channelInfo.title || ''}" maxlength="140">
                  </div>
                  <div class="col-md-6 mb-3">
                    <label for="editGameSearch" class="form-label">Поиск игры/категории</label>
                    <div class="game-search-container">
                      <input type="text" class="form-control" id="editGameSearch" placeholder="Введите название игры" autocomplete="off">
                      <div id="gameSearchResults" class="game-search-results" style="display: none;"></div>
                    </div>
                    <input type="hidden" id="editGameId" value="${channelInfo.game_id || '0'}">
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6 mb-3">
                    <label for="editLanguage" class="form-label">Язык канала</label>
                    <select class="form-control" id="editLanguage">
                      <option value="en" ${channelInfo.broadcaster_language === 'en' ? 'selected' : ''}>Английский</option>
                      <option value="ru" ${channelInfo.broadcaster_language === 'ru' ? 'selected' : ''}>Русский</option>
                      <option value="de" ${channelInfo.broadcaster_language === 'de' ? 'selected' : ''}>Немецкий</option>
                      <option value="es" ${channelInfo.broadcaster_language === 'es' ? 'selected' : ''}>Испанский</option>
                      <option value="fr" ${channelInfo.broadcaster_language === 'fr' ? 'selected' : ''}>Французский</option>
                      <option value="other" ${channelInfo.broadcaster_language === 'other' ? 'selected' : ''}>Другой</option>
                    </select>
                  </div>
                  <div class="col-md-6 mb-3">
                    <label for="editDelay" class="form-label">Задержка (секунды)</label>
                    <input type="number" class="form-control" id="editDelay" value="${channelInfo.delay || 0}" min="0" max="900">
                  </div>
                </div>
                <div class="mb-3">
                  <label for="editTags" class="form-label">Теги (через запятую, максимум 10)</label>
                  <input type="text" class="form-control" id="editTags" value="${channelInfo.tags ? channelInfo.tags.join(', ') : ''}" placeholder="gaming, fun, music">
                </div>
                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editBrandedContent" ${channelInfo.is_branded_content ? 'checked' : ''}>
                  <label class="form-check-label" for="editBrandedContent">
                    Брендированный контент
                  </label>
                </div>
                <button type="submit" class="btn btn-success">Сохранить изменения</button>
                <div id="editResult" class="mt-3"></div>
              </form>
            </div>
          `;
        } else {
          html += `
            <div class="edit-section">
              <h3>Редактирование недоступно</h3>
              <p class="text-muted2">Для редактирования канала необходимо право <code>channel:manage:broadcast</code>.</p>
            </div>
          `;
        }

        channelContent.innerHTML = html;
        if (canManage) {
          const editForm = document.getElementById('channelEditForm');
          const editResult = document.getElementById('editResult');
          const gameSearch = document.getElementById('editGameSearch');
          const gameIdInput = document.getElementById('editGameId');
          const gameSearchResults = document.getElementById('gameSearchResults');
          let searchTimeout;
          gameSearch.addEventListener('input', async (e) => {
            clearTimeout(searchTimeout);
            const query = e.target.value.trim();
            
            if (query.length < 2) {
              gameSearchResults.style.display = 'none';
              return;
            }

            searchTimeout = setTimeout(async () => {
              try {
                const games = await searchGames(query, token, clientId);
                const topResults = games.slice(0, 4);
                gameSearchResults.innerHTML = topResults.map(game => `
                  <div class="game-search-item" data-id="${game.id}">
                    ${game.name}
                  </div>
                `).join('');
                
                gameSearchResults.style.display = 'block';
              } catch (err) {
                console.error('Ошибка поиска игр:', err);
              }
            }, 300);
          });
          gameSearchResults.addEventListener('click', (e) => {
            const item = e.target.closest('.game-search-item');
            if (item) {
              const gameId = item.dataset.id;
              const gameName = item.textContent.trim();
              gameSearch.value = gameName;
              gameIdInput.value = gameId;
              gameSearchResults.style.display = 'none';
            }
          });
          document.addEventListener('click', (e) => {
            if (!gameSearch.contains(e.target) && !gameSearchResults.contains(e.target)) {
              gameSearchResults.style.display = 'none';
            }
          });
          if (channelInfo.game_id && channelInfo.game_id !== '0') {
            const gameInfo = await getGameInfo(channelInfo.game_id, token, clientId);
            if (gameInfo) {
              gameSearch.value = gameInfo.name;
              gameIdInput.value = gameInfo.id;
            }
          }

          editForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            editResult.innerHTML = '';

            const title = document.getElementById('editTitle').value.trim();
            const gameId = gameIdInput.value;
            const language = document.getElementById('editLanguage').value;
            const delay = parseInt(document.getElementById('editDelay').value) || 0;
            const tagsInput = document.getElementById('editTags').value.trim();
            const isBrandedContent = document.getElementById('editBrandedContent').checked;
            const tags = tagsInput ? tagsInput.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0) : [];

            if (tags.length > 10) {
              editResult.innerHTML = showAlert('Максимум 10 тегов разрешено.', 'warning');
              return;
            }

            const updateData = {};
            
            if (title !== channelInfo.title) updateData.title = title;
            if (gameId !== channelInfo.game_id) updateData.game_id = gameId;
            if (language !== channelInfo.broadcaster_language) updateData.broadcaster_language = language;
            if (delay !== channelInfo.delay) updateData.delay = delay;
            if (JSON.stringify(tags) !== JSON.stringify(channelInfo.tags || [])) updateData.tags = tags;
            if (isBrandedContent !== channelInfo.is_branded_content) updateData.is_branded_content = isBrandedContent;

            if (Object.keys(updateData).length === 0) {
              editResult.innerHTML = showAlert('Нет изменений для сохранения.', 'info');
              return;
            }

            editResult.innerHTML = showAlert('Сохраняем изменения...', 'info');

            try {
              await updateChannelInfo(userId, updateData, token, clientId);
              editResult.innerHTML = showAlert('Изменения успешно сохранены!', 'success');
              setTimeout(() => {
                renderChannelGeneral();
              }, 2000);
            } catch (err) {
              editResult.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
            }
          });
        }

      } catch (err) {
        channelAlert.innerHTML = showAlert('Ошибка при загрузке информации о канале: ' + err.message, 'danger');
      }
    }
    async function renderChannelMods() {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();

      if (!token || !userId || !clientId) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Управление модераторами</h1>
        <div id="modsAlert">${showAlert('Загрузка списка модераторов...', 'info')}</div>
        <div id="modsContent"></div>
      `;

      const modsAlert = document.getElementById('modsAlert');
      const modsContent = document.getElementById('modsContent');

      try {
        const tokenValidation = await validateToken(token);
        if (!tokenValidation) {
          modsAlert.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
          return;
        }

        const canManageMods = tokenValidation.scopes ? tokenValidation.scopes.includes('channel:manage:moderators') : false;
        const moderators = await getModerators(userId, token, clientId);
        const userLogins = moderators.map(mod => mod.user_login);
        const usersInfo = await getUsersInfo(userLogins, token, clientId);
        const usersMap = new Map(usersInfo.map(user => [user.login, user]));

        modsAlert.innerHTML = '';

        let html = `
          <div class="channel-info-card">
            <h3>Список модераторов</h3>
            ${canManageMods ? `
              <div class="mb-3">
                <button class="btn btn-primary" id="addModBtn">Добавить модератора</button>
              </div>
            ` : ''}
            <div class="moderators-list">
        `;

        if (moderators.length === 0) {
          html += '<p>Модераторы отсутствуют</p>';
        } else {
          for (const mod of moderators) {
            const userInfo = usersMap.get(mod.user_login);
            html += `
              <div class="moderator-item">
                <img src="${userInfo ? userInfo.profile_image_url : ''}" alt="${mod.user_name}" class="moderator-avatar">
                <div class="moderator-info">
                  <div class="moderator-name">${mod.user_name}</div>
                </div>
                ${canManageMods ? `
                  <button class="btn btn-danger btn-sm remove-mod" data-user-id="${mod.user_id}">
                    Удалить
                  </button>
                ` : ''}
              </div>
            `;
          }
        }

        html += `
            </div>
          </div>
        `;

        modsContent.innerHTML = html;

        if (canManageMods) {
          const addModBtn = document.getElementById('addModBtn');
          addModBtn.addEventListener('click', async () => {
            const username = prompt('Введите логин пользователя:');
            if (!username) return;

            try {
              const userResp = await fetch(`https://api.twitch.tv/helix/users?login=${encodeURIComponent(username)}`, {
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Client-Id': clientId,
                }
              });

              if (!userResp.ok) {
                throw new Error('Пользователь не найден');
              }

              const userData = await userResp.json();
              if (!userData.data || userData.data.length === 0) {
                throw new Error('Пользователь не найден');
              }

              const newModId = userData.data[0].id;
              await addModerator(userId, newModId, token, clientId);
              modsAlert.innerHTML = showAlert('Модератор успешно добавлен!', 'success');
              renderChannelMods();
            } catch (err) {
              modsAlert.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
            }
          });
          const removeButtons = modsContent.querySelectorAll('.remove-mod');
          removeButtons.forEach(btn => {
            btn.addEventListener('click', async () => {
              if (!confirm('Вы уверены, что хотите удалить этого модератора?')) return;

              const modId = btn.dataset.userId;
              try {
                await removeModerator(userId, modId, token, clientId);
                modsAlert.innerHTML = showAlert('Модератор успешно удален!', 'success');
                renderChannelMods();
              } catch (err) {
                modsAlert.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
              }
            });
          });
        }
      } catch (err) {
        modsAlert.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
      }
    }
    async function renderChannelVIPs() {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();

      if (!token || !userId || !clientId) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Управление випами</h1>
        <div id="vipsAlert">${showAlert('Загрузка списка випов...', 'info')}</div>
        <div id="vipsContent"></div>
      `;

      const vipsAlert = document.getElementById('vipsAlert');
      const vipsContent = document.getElementById('vipsContent');

      try {
        const tokenValidation = await validateToken(token);
        if (!tokenValidation) {
          vipsAlert.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
          return;
        }

        const canManageVIPs = tokenValidation.scopes ? tokenValidation.scopes.includes('channel:manage:vips') : false;
        const vips = await getVIPs(userId, token, clientId);
        const userLogins = vips.map(vip => vip.user_login);
        const usersInfo = await getUsersInfo(userLogins, token, clientId);
        const usersMap = new Map(usersInfo.map(user => [user.login, user]));

        vipsAlert.innerHTML = '';

        let html = `
          <div class="channel-info-card">
            <h3>Список випов</h3>
            ${canManageVIPs ? `
              <div class="mb-3">
                <button class="btn btn-primary" id="addVIPBtn">Добавить випа</button>
              </div>
            ` : ''}
            <div class="vips-list">
        `;

        if (vips.length === 0) {
          html += '<p>Випы отсутствуют</p>';
        } else {
          for (const vip of vips) {
            const userInfo = usersMap.get(vip.user_login);
            html += `
              <div class="vip-item">
                <img src="${userInfo ? userInfo.profile_image_url : ''}" alt="${vip.user_name}" class="vip-avatar">
                <div class="vip-info">
                  <div class="vip-name">${vip.user_name}</div>
                </div>
                ${canManageVIPs ? `
                  <button class="btn btn-danger btn-sm remove-vip" data-user-id="${vip.user_id}">
                    Удалить
                  </button>
                ` : ''}
              </div>
            `;
          }
        }

        html += `
            </div>
          </div>
        `;

        vipsContent.innerHTML = html;

        if (canManageVIPs) {
          const addVIPBtn = document.getElementById('addVIPBtn');
          addVIPBtn.addEventListener('click', async () => {
            const username = prompt('Введите логин пользователя:');
            if (!username) return;

            try {
              const userResp = await fetch(`https://api.twitch.tv/helix/users?login=${encodeURIComponent(username)}`, {
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Client-Id': clientId,
                }
              });

              if (!userResp.ok) {
                throw new Error('Пользователь не найден');
              }

              const userData = await userResp.json();
              if (!userData.data || userData.data.length === 0) {
                throw new Error('Пользователь не найден');
              }

              const newVIPId = userData.data[0].id;
              await addVIP(userId, newVIPId, token, clientId);
              vipsAlert.innerHTML = showAlert('Вип успешно добавлен!', 'success');
              renderChannelVIPs();
            } catch (err) {
              vipsAlert.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
            }
          });
          const removeButtons = vipsContent.querySelectorAll('.remove-vip');
          removeButtons.forEach(btn => {
            btn.addEventListener('click', async () => {
              if (!confirm('Вы уверены, что хотите удалить этого випа?')) return;

              const vipId = btn.dataset.userId;
              try {
                await removeVIP(userId, vipId, token, clientId);
                vipsAlert.innerHTML = showAlert('Вип успешно удален!', 'success');
                renderChannelVIPs();
              } catch (err) {
                vipsAlert.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
              }
            });
          });
        }
      } catch (err) {
        vipsAlert.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
      }
    }
    async function searchUsers(query, token, clientId) {
      if (!query) return [];
      
      const resp = await fetch(`https://api.twitch.tv/helix/search/channels?query=${encodeURIComponent(query)}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) return [];

      const data = await resp.json();
      if (!data.data) return [];
      return data.data.sort((a, b) => {
        const aLoginMatch = a.broadcaster_login.toLowerCase() === query.toLowerCase();
        const bLoginMatch = b.broadcaster_login.toLowerCase() === query.toLowerCase();
        if (aLoginMatch !== bLoginMatch) return bLoginMatch - aLoginMatch;
        const aStartsWith = a.broadcaster_login.toLowerCase().startsWith(query.toLowerCase());
        const bStartsWith = b.broadcaster_login.toLowerCase().startsWith(query.toLowerCase());
        if (aStartsWith !== bStartsWith) return bStartsWith - aStartsWith;
        if (a.broadcaster_login.length !== b.broadcaster_login.length) {
          return a.broadcaster_login.length - b.broadcaster_login.length;
        }
        return a.broadcaster_login.localeCompare(b.broadcaster_login);
      });
    }
    async function renderActions() {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();
      if (!token || !userId || !clientId) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Настройки чата</h1>
        <div id="chatSettingsAlert">${showAlert('Загрузка настроек чата...', 'info')}</div>
        <div id="chatSettingsContent"></div>
      `;

      const chatSettingsAlert = document.getElementById('chatSettingsAlert');
      const chatSettingsContent = document.getElementById('chatSettingsContent');

      try {
        const tokenValidation = await validateToken(token);
        if (!tokenValidation) {
          chatSettingsAlert.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
          return;
        }
        const chatSettings = await getChatSettings(userId, token, clientId);
        if (!chatSettings) {
          chatSettingsAlert.innerHTML = showAlert('Не удалось получить настройки чата.', 'danger');
          return;
        }

        chatSettingsAlert.innerHTML = '';

        const canManageChatSettings = tokenValidation.scopes ? tokenValidation.scopes.includes('moderator:manage:chat_settings') : false;

        let html = ``;

        if (canManageChatSettings) {
          html = `
            <div class="edit-section">
              <h3>Настройки чата</h3>
              <form id="chatSettingsEditForm">
                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editSlowMode" ${chatSettings.slow_mode ? 'checked' : ''}>
                  <label class="form-check-label" for="editSlowMode">Медленный режим</label>
                  <span id="slowModeStatus" class="ms-2 text-muted"></span>
                </div>
                <div class="mb-3">
                  <label for="editSlowModeWaitTime" class="form-label">Время ожидания в медленном режиме (секунды, 1-500)</label>
                  <input type="number" class="form-control" id="editSlowModeWaitTime" value="${chatSettings.slow_mode_wait_time || ''}" min="1" max="500" ${!chatSettings.slow_mode ? 'disabled' : ''}>
                  <span id="slowModeWaitTimeStatus" class="ms-2 text-muted"></span>
                </div>

                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editFollowerMode" ${chatSettings.follower_mode ? 'checked' : ''}>
                  <label class="form-check-label" for="editFollowerMode">Режим для фолловеров</label>
                  <span id="followerModeStatus" class="ms-2 text-muted"></span>
                </div>
                <div class="mb-3">
                  <label for="editFollowerModeDuration" class="form-label">Длительность режима фолловеров (минуты, 0 для любой)</label>
                  <input type="number" class="form-control" id="editFollowerModeDuration" value="${chatSettings.follower_mode_duration || '0'}" min="0" ${!chatSettings.follower_mode ? 'disabled' : ''}>
                  <span id="followerModeDurationStatus" class="ms-2 text-muted"></span>
                </div>

                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editSubscriberMode" ${chatSettings.subscriber_mode ? 'checked' : ''}>
                  <label class="form-check-label" for="editSubscriberMode">Режим только для подписчиков</label>
                  <span id="subscriberModeStatus" class="ms-2 text-muted"></span>
                </div>

                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editEmoteMode" ${chatSettings.emote_mode ? 'checked' : ''}>
                  <label class="form-check-label" for="editEmoteMode">Режим только для смайликов</label>
                  <span id="emoteModeStatus" class="ms-2 text-muted"></span>
                </div>

                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editUniqueChatMode" ${chatSettings.unique_chat_mode ? 'checked' : ''}>
                  <label class="form-check-label" for="editUniqueChatMode">Режим уникального чата</label>
                  <span id="uniqueChatModeStatus" class="ms-2 text-muted"></span>
                </div>

                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="editNonModeratorChatDelay" ${chatSettings.non_moderator_chat_delay ? 'checked' : ''}>
                  <label class="form-check-label" for="editNonModeratorChatDelay">Задержка чата для немодераторов</label>
                  <span id="nonModeratorChatDelayStatus" class="ms-2 text-muted"></span>
                </div>
                <div class="mb-3">
                  <label for="editNonModeratorChatDelayDuration" class="form-label">Длительность задержки (секунды, 1-6)</label>
                  <input type="number" class="form-control" id="editNonModeratorChatDelayDuration" value="${chatSettings.non_moderator_chat_delay_duration || ''}" min="1" max="6" ${!chatSettings.non_moderator_chat_delay ? 'disabled' : ''}>
                  <span id="nonModeratorChatDelayDurationStatus" class="ms-2 text-muted"></span>
                </div>

                <button type="submit" class="btn btn-success">Сохранить изменения</button>
                <div id="editChatSettingsResult" class="mt-3"></div>
              </form>
            </div>
          `;
        } else {
          html = `
            <div class="edit-section">
              <h3>Редактирование недоступно</h3>
              <p class="text-muted">Для редактирования настроек чата необходимо право <code>moderator:manage:chat_settings </code>.</p>
            </div>
          `;
        }

        chatSettingsContent.innerHTML = html;

        if (canManageChatSettings) {
          const chatSettingsEditForm = document.getElementById('chatSettingsEditForm');
          const editSlowMode = document.getElementById('editSlowMode');
          const editSlowModeWaitTime = document.getElementById('editSlowModeWaitTime');
          const editFollowerMode = document.getElementById('editFollowerMode');
          const editFollowerModeDuration = document.getElementById('editFollowerModeDuration');
          const editSubscriberMode = document.getElementById('editSubscriberMode');
          const editEmoteMode = document.getElementById('editEmoteMode');
          const editUniqueChatMode = document.getElementById('editUniqueChatMode');
          const editNonModeratorChatDelay = document.getElementById('editNonModeratorChatDelay');
          const editNonModeratorChatDelayDuration = document.getElementById('editNonModeratorChatDelayDuration');

          const editChatSettingsResult = document.getElementById('editChatSettingsResult');

          editSlowMode.addEventListener('change', () => {
            editSlowModeWaitTime.disabled = !editSlowMode.checked;
          });

          editFollowerMode.addEventListener('change', () => {
            editFollowerModeDuration.disabled = !editFollowerMode.checked;
          });

          editNonModeratorChatDelay.addEventListener('change', () => {
            editNonModeratorChatDelayDuration.disabled = !editNonModeratorChatDelay.checked;
          });
          setupChangeTracker('editSlowMode', chatSettings.slow_mode, 'slowModeStatus');
          setupChangeTracker('editSlowModeWaitTime', chatSettings.slow_mode_wait_time, 'slowModeWaitTimeStatus', 'number');
          setupChangeTracker('editFollowerMode', chatSettings.follower_mode, 'followerModeStatus');
          setupChangeTracker('editFollowerModeDuration', chatSettings.follower_mode_duration, 'followerModeDurationStatus', 'number');
          setupChangeTracker('editSubscriberMode', chatSettings.subscriber_mode, 'subscriberModeStatus');
          setupChangeTracker('editEmoteMode', chatSettings.emote_mode, 'emoteModeStatus');
          setupChangeTracker('editUniqueChatMode', chatSettings.unique_chat_mode, 'uniqueChatModeStatus');
          setupChangeTracker('editNonModeratorChatDelay', chatSettings.non_moderator_chat_delay, 'nonModeratorChatDelayStatus');
          setupChangeTracker('editNonModeratorChatDelayDuration', chatSettings.non_moderator_chat_delay_duration, 'nonModeratorChatDelayDurationStatus', 'number');


          chatSettingsEditForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            editChatSettingsResult.innerHTML = '';

            const slowMode = editSlowMode.checked;
            const slowModeWaitTime = slowMode ? parseInt(editSlowModeWaitTime.value) : null;
            const followerMode = editFollowerMode.checked;
            const followerModeDuration = followerMode ? parseInt(editFollowerModeDuration.value) : 0; 
            const subscriberMode = editSubscriberMode.checked;
            const emoteMode = editEmoteMode.checked;
            const uniqueChatMode = editUniqueChatMode.checked;
            const nonModeratorChatDelay = editNonModeratorChatDelay.checked;
            const nonModeratorChatDelayDuration = nonModeratorChatDelay ? parseInt(editNonModeratorChatDelayDuration.value) : null;
            if (slowMode && (isNaN(slowModeWaitTime) || slowModeWaitTime < 1 || slowModeWaitTime > 500)) {
              editChatSettingsResult.innerHTML = showAlert('Время ожидания в медленном режиме должно быть от 1 до 500 секунд.', 'warning');
              return;
            }
            if (followerMode && (isNaN(followerModeDuration) || followerModeDuration < 0)) {
              editChatSettingsResult.innerHTML = showAlert('Длительность режима фолловеров должна быть числом больше или равным 0.', 'warning');
              return;
            }
            if (nonModeratorChatDelay && (isNaN(nonModeratorChatDelayDuration) || nonModeratorChatDelayDuration < 1 || nonModeratorChatDelayDuration > 6)) {
              editChatSettingsResult.innerHTML = showAlert('Длительность задержки чата для немодераторов должна быть от 1 до 6 секунд.', 'warning');
              return;
            }


            const updateData = {};
            if (slowMode !== chatSettings.slow_mode) {
              updateData.slow_mode = slowMode;
            }
            if (slowMode && slowModeWaitTime !== chatSettings.slow_mode_wait_time) {
              updateData.slow_mode_wait_time = slowModeWaitTime;
            } else if (!slowMode && chatSettings.slow_mode_wait_time !== null) {
                updateData.slow_mode_wait_time = null; 
            }

            if (followerMode !== chatSettings.follower_mode) {
              updateData.follower_mode = followerMode;
            }
            if (followerMode && followerModeDuration !== chatSettings.follower_mode_duration) {
              updateData.follower_mode_duration = followerModeDuration;
            } else if (!followerMode && chatSettings.follower_mode_duration !== null) {
                updateData.follower_mode_duration = null;
            }

            if (subscriberMode !== chatSettings.subscriber_mode) {
              updateData.subscriber_mode = subscriberMode;
            }
            if (emoteMode !== chatSettings.emote_mode) {
              updateData.emote_mode = emoteMode;
            }
            if (uniqueChatMode !== chatSettings.unique_chat_mode) {
              updateData.unique_chat_mode = uniqueChatMode;
            }
            if (nonModeratorChatDelay !== chatSettings.non_moderator_chat_delay) {
              updateData.non_moderator_chat_delay = nonModeratorChatDelay;
            }
            if (nonModeratorChatDelay && nonModeratorChatDelayDuration !== chatSettings.non_moderator_chat_delay_duration) {
              updateData.non_moderator_chat_delay_duration = nonModeratorChatDelayDuration;
            } else if (!nonModeratorChatDelay && chatSettings.non_moderator_chat_delay_duration !== null) {
                updateData.non_moderator_chat_delay_duration = null;
            }


            if (Object.keys(updateData).length === 0) {
              editChatSettingsResult.innerHTML = showAlert('Нет изменений для сохранения.', 'info');
              return;
            }

            editChatSettingsResult.innerHTML = showAlert('Сохраняем изменения...', 'info');

            try {
              await updateChatSettings(userId, userId, token, clientId, updateData);
              editChatSettingsResult.innerHTML = showAlert('Изменения успешно сохранены!', 'success');
              setTimeout(() => {
                renderActions(); 
              }, 2000);
            } catch (err) {
              editChatSettingsResult.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
            }
          });
        }

      } catch (err) {
        chatSettingsAlert.innerHTML = showAlert('Ошибка при загрузке настроек чата: ' + err.message, 'danger');
      }
    }
    async function updateChatSettings(broadcasterId, moderatorId, token, clientId, updateData) {
      const resp = await fetch(`https://api.twitch.tv/helix/chat/settings?broadcaster_id=${broadcasterId}&moderator_id=${moderatorId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateData),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при обновлении настроек чата: ${resp.status} ${msg}`);
      }

      return resp.status === 204;
    }
    function setupChangeTracker(elementId, initialValue, statusElementId, type = 'boolean') {
      const element = document.getElementById(elementId);
      const statusElement = document.getElementById(statusElementId);

      if (element && statusElement) {
        element.addEventListener('change', () => {
          let previousValueFormatted;

          if (type === 'boolean') {
            previousValueFormatted = initialValue ? 'Включен' : 'Выключен';
          } else if (type === 'number') {
            previousValueFormatted = initialValue === null || initialValue === '' ? 'не задано' : initialValue;
          }
          statusElement.textContent = `(Было: ${previousValueFormatted})`;

          setTimeout(() => {
            statusElement.textContent = '';
          }, 3000); 
        });
      }
    }
    async function getBannedTerms(broadcasterId, moderatorId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/chat/banned_terms?broadcaster_id=${broadcasterId}&moderator_id=${moderatorId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Не удалось получить список запрещенных слов: ${resp.status} ${msg}`);
      }

      const data = await resp.json();
      return data.data || [];
    }
    async function addBannedTerm(broadcasterId, moderatorId, token, clientId, text) {
      const resp = await fetch(`https://api.twitch.tv/helix/chat/banned_terms?broadcaster_id=${broadcasterId}&moderator_id=${moderatorId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: text })
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Не удалось добавить запрещенное слово: ${resp.status} ${msg}`);
      }

      return resp.json();
    }
    async function removeBannedTerm(broadcasterId, moderatorId, token, clientId, bannedId) {
      const resp = await fetch(`https://api.twitch.tv/helix/chat/banned_terms?broadcaster_id=${broadcasterId}&moderator_id=${moderatorId}&id=${bannedId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Не удалось удалить запрещенное слово: ${resp.status} ${msg}`);
      }

      return true;
    }
    function renderFuture() {
      contentArea.innerHTML = `
        <h1>Будущее</h1>
        <p>Здесь будут новые функции.</p>
      `;
    }
    navMenu.addEventListener('click', (e) => {
      if (e.target.classList.contains('nav-link')) {
        const tab = e.target.dataset.tab;
        if (tab && tab !== currentTab) {
          currentTab = tab;
          updateActiveNav();
          renderCurrentTab();
        }
      }
    });

    function updateActiveNav() {
      const links = navMenu.querySelectorAll('.nav-link');
      links.forEach(link => {
        link.classList.toggle('active', link.dataset.tab === currentTab);
      });
    }

    function renderCurrentTab() {
      switch (currentTab) {
        case 'token': renderTokenForm(); break;
        case 'scopes': renderScopes(); break;
        case 'user': renderUserGeneral(); break;
        case 'user-general': renderUserGeneral(); break;
        case 'user-connect-chat': renderUserConnectChat(); break;
        case 'channel': renderChannelGeneral(); break;
        case 'channel-general': renderChannelGeneral(); break;
        case 'channel-moderators': renderChannelMods(); break;
        case 'channel-vips': renderChannelVIPs(); break;
        case 'channel-rewards': renderChannelRewards(); break;
        case 'channel-polls': renderPolls(); break;
        case 'channel-chat-settings': renderActions(); break;
        case 'channel-raid': renderChannelRaid(); break;
        case 'channel-predictions': renderChannelPredictions(); break;
        case 'future': renderFuture(); break;
        default: renderTokenForm();
      }
    }

    function initialize() {
      loadTokenFromStorage();

      const hasToken = !!getToken();
      renderNav(hasToken);
      currentTab = 'token';
      updateActiveNav();
      renderCurrentTab();
    }
    initialize();

    async function renderChannelRewards() {
      contentArea.innerHTML = `
        <div class="rewards-grid"></div>
        <div class="modal-overlay">
          <div class="modal-content">
            <button class="modal-close">&times;</button>
            <h3 class="modal-title"></h3>
            <div class="modal-body"></div>
          </div>
        </div>
      `;
      
      const rewardsGrid = contentArea.querySelector('.rewards-grid');
      const modalOverlay = contentArea.querySelector('.modal-overlay');
      const modalClose = contentArea.querySelector('.modal-close');
      const modalTitle = contentArea.querySelector('.modal-title');
      const modalBody = contentArea.querySelector('.modal-body');
      
      const token = getToken();
      const clientId = getClientId();
      const broadcasterId = getUserId();
      const tokenValidation = await validateToken(token);
      if (!tokenValidation) {
        rewardsGrid.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
        return;
      }
      const canManageRedemptions = tokenValidation.scopes ? tokenValidation.scopes.includes('channel:manage:redemptions') : false;
      
      try {
        const rewards = await getChannelRewards(broadcasterId, token, clientId);
        rewards.sort((a, b) => a.cost - b.cost);
        if (canManageRedemptions) {
          rewardsGrid.innerHTML += `
            <div class="reward-item create-reward-item" id="createRewardBtn">
              <h4>Создать награду</h4>
              <p>+</p>
            </div>
          `;
        }

        for (const reward of rewards) {
          rewardsGrid.innerHTML += `
            <div class="reward-item" data-reward='${JSON.stringify(reward)}'>
              <h4>${reward.title}</h4>
              <p><span>Стоимость:</span> <span>${reward.cost}</span></p>
            </div>
          `;
        }
        rewardsGrid.addEventListener('click', (e) => {
          const rewardItem = e.target.closest('.reward-item');
          if (rewardItem) {
            if (rewardItem.id === 'createRewardBtn') {
              if (canManageRedemptions) {
                showCreateRewardDialog(broadcasterId, token, clientId);
              }
              return;
            }
            const reward = JSON.parse(rewardItem.dataset.reward);
            if (canManageRedemptions) {
              showEditRewardDialog(reward, broadcasterId, token, clientId);
            } else {
              modalTitle.textContent = reward.title;
              modalBody.innerHTML = `
                <div class="modal-info"><span>Описание:</span> <span>${reward.description || 'Нет описания'}</span></div>
                <div class="modal-info"><span>Стоимость:</span> <span>${reward.cost}</span></div>
                <div class="modal-info"><span>Статус:</span> <span class="reward-status ${reward.is_enabled ? 'enabled' : 'disabled'}">${reward.is_enabled ? 'Включена' : 'Выключена'}</span></div>
                <div class="modal-info"><span>Пауза:</span> <span class="reward-status ${reward.is_paused ? 'paused' : 'enabled'}">${reward.is_paused ? 'Приостановлена' : 'Активна'}</span></div>
                <div class="modal-info"><span>Наличие:</span> <span class="reward-status ${reward.is_in_stock ? 'enabled' : 'disabled'}">${reward.is_in_stock ? 'В наличии' : 'Нет в наличии'}</span></div>
                <div class="modal-info"><span>Требуется ввод:</span> <span>${reward.is_user_input_required ? 'Да' : 'Нет'}</span></div>
                <div class="modal-info"><span>Макс. на стрим:</span> <span>${reward.is_max_per_stream_enabled ? 'Да' : 'Нет'}</span></div>
                <div class="modal-info"><span>Макс. на пользователя:</span> <span>${reward.is_max_per_user_per_stream_enabled ? 'Да' : 'Нет'}</span></div>
              `;
              modalOverlay.classList.add('active');
            }
          }
        });
        
        modalClose.addEventListener('click', () => {
          modalOverlay.classList.remove('active');
        });
        
        modalOverlay.addEventListener('click', (e) => {
          if (e.target === modalOverlay) {
            modalOverlay.classList.remove('active');
          }
        });
      } catch (err) {
        rewardsGrid.innerHTML = showAlert('Ошибка при загрузке наград: ' + err.message, 'danger');
      }
    }
    async function createCustomReward(broadcasterId, token, clientId, title, cost, isUserInputRequired, prompt, isEnabled) {
      const body = {
        title: title,
        cost: cost,
        is_user_input_required: isUserInputRequired,
        prompt: prompt,
        is_enabled: isEnabled
      };

      const resp = await fetch(`https://api.twitch.tv/helix/channel_points/custom_rewards?broadcaster_id=${broadcasterId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при создании награды: ${resp.status} ${msg}`);
      }

      return resp.json();
    }
    async function updateCustomReward(broadcasterId, rewardId, token, clientId, updateData) {
      const resp = await fetch(`https://api.twitch.tv/helix/channel_points/custom_rewards?broadcaster_id=${broadcasterId}&id=${rewardId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateData),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при обновлении награды: ${resp.status} ${msg}`);
      }

      return resp.json();
    }
    async function deleteCustomReward(broadcasterId, rewardId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/channel_points/custom_rewards?broadcaster_id=${broadcasterId}&id=${rewardId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Ошибка при удалении награды: ${resp.status} ${msg}`);
      }

      return true;
    }
    function showCreateRewardDialog(broadcasterId, token, clientId) {
      const dialog = document.createElement('div');
      dialog.className = 'modal fade';
      dialog.innerHTML = `
        <div class="modal-dialog">
          <div class="modal-content bg-dark text-light">
            <div class="modal-header">
              <h5 class="modal-title">Создать новую награду</h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="newRewardTitle" class="form-label">Название награды</label>
                <input type="text" class="form-control" id="newRewardTitle" placeholder="Введите название" required>
              </div>
              <div class="mb-3">
                <label for="newRewardCost" class="form-label">Стоимость (баллы)</label>
                <input type="number" class="form-control" id="newRewardCost" value="100" min="1" required>
              </div>
              <div class="mb-3">
                <label for="newRewardDescription" class="form-label">Описание</label>
                <textarea class="form-control" id="newRewardDescription" rows="3" placeholder="Необязательное описание"></textarea>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="newRewardUserInputRequired">
                <label class="form-check-label" for="newRewardUserInputRequired">Требуется ввод пользователя</label>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="newRewardIsEnabled" checked>
                <label class="form-check-label" for="newRewardIsEnabled">Включена</label>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="button" class="btn btn-primary" id="confirmCreateRewardBtn">Создать</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(dialog);
      const modal = new bootstrap.Modal(dialog);
      modal.show();

      dialog.querySelector('#confirmCreateRewardBtn').addEventListener('click', async () => {
        const title = dialog.querySelector('#newRewardTitle').value.trim();
        const cost = parseInt(dialog.querySelector('#newRewardCost').value);
        const description = dialog.querySelector('#newRewardDescription').value.trim();
        const isUserInputRequired = dialog.querySelector('#newRewardUserInputRequired').checked;
        const isEnabled = dialog.querySelector('#newRewardIsEnabled').checked;

        if (!title || isNaN(cost) || cost < 1) {
          alert('Введите название и корректную стоимость.');
          return;
        }

        try {
          await createCustomReward(broadcasterId, token, clientId, title, cost, isUserInputRequired, description, isEnabled);
          modal.hide();
          dialog.remove();
          alert('Награда успешно создана!');
          renderChannelRewards();
        } catch (err) {
          alert('Ошибка при создании награды: ' + err.message);
        }
      });

      dialog.addEventListener('hidden.bs.modal', () => {
        dialog.remove();
      });
    }
    function showEditRewardDialog(reward, broadcasterId, token, clientId) {
      const dialog = document.createElement('div');
      dialog.className = 'modal fade';
      dialog.innerHTML = `
        <div class="modal-dialog">
          <div class="modal-content bg-dark text-light">
            <div class="modal-header">
              <h5 class="modal-title">Редактировать награду: ${reward.title}</h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="editRewardTitle" class="form-label">Название награды</label>
                <input type="text" class="form-control" id="editRewardTitle" value="${reward.title}" placeholder="Введите название" required>
              </div>
              <div class="mb-3">
                <label for="editRewardCost" class="form-label">Стоимость (баллы)</label>
                <input type="number" class="form-control" id="editRewardCost" value="${reward.cost}" min="1" required>
              </div>
              <div class="mb-3">
                <label for="editRewardDescription" class="form-label">Описание</label>
                <textarea class="form-control" id="editRewardDescription" rows="3" placeholder="Необязательное описание">${reward.description || ''}</textarea>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="editRewardUserInputRequired" ${reward.is_user_input_required ? 'checked' : ''}>
                <label class="form-check-label" for="editRewardUserInputRequired">Требуется ввод пользователя</label>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="editRewardIsEnabled" ${reward.is_enabled ? 'checked' : ''}>
                <label class="form-check-label" for="editRewardIsEnabled">Включена</label>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="editRewardIsPaused" ${reward.is_paused ? 'checked' : ''}>
                <label class="form-check-label" for="editRewardIsPaused">Приостановлена</label>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="editRewardIsInStock" ${reward.is_in_stock ? 'checked' : ''}>
                <label class="form-check-label" for="editRewardIsInStock">В наличии</label>
              </div>
              <div class="mb-3">
                <label for="editRewardMaxPerStream" class="form-label">Макс. использований на стрим (0 для безлимита)</label>
                <input type="number" class="form-control" id="editRewardMaxPerStream" value="${reward.max_per_stream_enabled ? reward.max_per_stream : '0'}" min="0">
              </div>
              <div class="mb-3">
                <label for="editRewardMaxPerUserPerStream" class="form-label">Макс. использований на пользователя за стрим (0 для безлимита)</label>
                <input type="number" class="form-control" id="editRewardMaxPerUserPerStream" value="${reward.max_per_user_per_stream_enabled ? reward.max_per_user_per_stream : '0'}" min="0">
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-danger me-auto" id="deleteRewardBtn">Удалить</button>
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="button" class="btn btn-primary" id="confirmEditRewardBtn">Сохранить</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(dialog);
      const modal = new bootstrap.Modal(dialog);
      modal.show();

      dialog.querySelector('#confirmEditRewardBtn').addEventListener('click', async () => {
        const title = dialog.querySelector('#editRewardTitle').value.trim();
        const cost = parseInt(dialog.querySelector('#editRewardCost').value);
        const description = dialog.querySelector('#editRewardDescription').value.trim();
        const isUserInputRequired = dialog.querySelector('#editRewardUserInputRequired').checked;
        const isEnabled = dialog.querySelector('#editRewardIsEnabled').checked;
        const isPaused = dialog.querySelector('#editRewardIsPaused').checked;
        const isInStock = dialog.querySelector('#editRewardIsInStock').checked;
        const maxPerStream = parseInt(dialog.querySelector('#editRewardMaxPerStream').value);
        const maxPerUserPerStream = parseInt(dialog.querySelector('#editRewardMaxPerUserPerStream').value);

        if (!title || isNaN(cost) || cost < 1) {
          alert('Введите название и корректную стоимость.');
          return;
        }

        const updateData = {};
        
        if (title !== reward.title) updateData.title = title;
        if (cost !== reward.cost) updateData.cost = cost;
        if (description !== (reward.description || '')) updateData.prompt = description; 

        if (isUserInputRequired !== reward.is_user_input_required) updateData.is_user_input_required = isUserInputRequired;
        if (isEnabled !== reward.is_enabled) updateData.is_enabled = isEnabled;
        if (isPaused !== reward.is_paused) updateData.is_paused = isPaused;
        if (isInStock !== reward.is_in_stock) updateData.is_in_stock = isInStock;
        try {
          await updateCustomReward(broadcasterId, reward.id, token, clientId, updateData);
          modal.hide();
          dialog.remove();
          alert('Награда успешно обновлена!');
          renderChannelRewards(); 
        } catch (err) {
          alert('Ошибка при обновлении награды: ' + err.message);
        }
      });

      dialog.querySelector('#deleteRewardBtn').addEventListener('click', async () => {
        if (!confirm('Вы уверены, что хотите удалить эту награду?')) {
          return;
        }
        try {
          await deleteCustomReward(broadcasterId, reward.id, token, clientId);
          modal.hide();
          dialog.remove();
          alert('Награда успешно удалена!');
          renderChannelRewards();
        } catch (err) {
          alert('Ошибка при удалении награды: ' + err.message);
        }
      });

      dialog.addEventListener('hidden.bs.modal', () => {
        dialog.remove();
      });
    }
    async function renderChannelPredictions() {
    const token = getToken();
    const userId = getUserId();
    const clientId = getClientId();

    if (!token || !userId || !clientId) {
      contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
      return;
    }

    contentArea.innerHTML = `
      <h1>Ставки</h1>
      <div id="predictionsAlert">${showAlert('Загрузка прогноза...', 'info')}</div>
      <div id="predictionsContent"></div>
    `;

    const alertEl = document.getElementById('predictionsAlert');
    const contentEl = document.getElementById('predictionsContent');

    try {
      const validation = await validateToken(token);
      const scopes = validation?.scopes || [];

      const resp = await fetch(`https://api.twitch.tv/helix/predictions?broadcaster_id=${userId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId
        }
      });

      const data = await resp.json();
      const prediction = data.data?.find(p => p.status === 'ACTIVE' || p.status === 'LOCKED');

      alertEl.innerHTML = '';

      if (!prediction) {
        contentEl.innerHTML = showAlert('Нет активных ставок.', 'info');
        if (scopes.includes('channel:manage:predictions')) {
          contentEl.innerHTML += `<button class="btn btn-primary mt-2" id="createPredictionBtn">Создать прогноз</button>`;
          document.getElementById('createPredictionBtn').addEventListener('click', () => {
            renderCreatePredictionForm();
          });
        }
        return;
      }
      contentEl.innerHTML = `
        <div class="card p-3 mb-3">
          <h5>${prediction.title}</h5>
          <ul>
            ${prediction.outcomes.map(out => `<li>${out.title} — ${out.channel_points} баллов</li>`).join('')}
          </ul>
          <p>Статус: ${prediction.status}</p>
        </div>
      `;

      if (scopes.includes('channel:manage:predictions')) {
        if (prediction.status === 'ACTIVE') {
          contentEl.innerHTML += `<button class="btn btn-warning me-2" id="lockPredictionBtn">Закрыть прогноз</button>`;
          document.getElementById('lockPredictionBtn').addEventListener('click', async () => {
            await fetch(`https://api.twitch.tv/helix/predictions`, {
              method: 'PATCH',
              headers: {
                'Authorization': `Bearer ${token}`,
                'Client-Id': clientId,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                broadcaster_id: userId,
                id: prediction.id,
                status: 'LOCKED'
              })
            });
            renderChannelPredictions();
          });
        } else if (prediction.status === 'LOCKED') {
          contentEl.innerHTML += `
            <h5>Выбрать исход:</h5>
            ${prediction.outcomes.map(out => `
              <button class="btn btn-success m-1" data-outcome="${out.id}">${out.title}</button>
            `).join('')}
          `;
          contentEl.querySelectorAll('button[data-outcome]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
              const outcomeId = e.target.dataset.outcome;
              await fetch(`https://api.twitch.tv/helix/predictions`, {
                method: 'PATCH',
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Client-Id': clientId,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  broadcaster_id: userId,
                  id: prediction.id,
                  status: 'RESOLVED',
                  winning_outcome_id: outcomeId
                })
              });
              renderChannelPredictions();
            });
          });
        }
      }

    } catch (err) {
      alertEl.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
    }
  }
  function renderCreatePredictionForm() {
    contentArea.innerHTML = `
      <h2>Создать прогноз</h2>
      <form id="createPredictionForm">
        <div class="mb-3">
          <label class="form-label">Название прогноза</label>
          <input type="text" class="form-control" id="predictionTitle" required maxlength="45">
        </div>
        <div class="mb-3">
          <label class="form-label">Время на ставки (в секундах)</label>
          <input type="number" class="form-control" id="predictionTime" value="60" min="10" max="1800" required>
        </div>
        <div class="mb-3">
          <label class="form-label">Исходы</label>
          <div id="outcomesContainer"></div>
          <button type="button" class="btn btn-secondary mt-2" id="addOutcomeBtn">Добавить исход</button>
        </div>
        <button class="btn btn-success mt-3" type="submit">Создать прогноз</button>
        <div id="createPredictionResult" class="mt-3"></div>
      </form>
    `;

    const outcomesContainer = document.getElementById('outcomesContainer');
    const addOutcomeBtn = document.getElementById('addOutcomeBtn');
    function addOutcomeField(value = '') {
      const count = outcomesContainer.querySelectorAll('.outcome-input').length;
      if (count >= 10) return;

      const div = document.createElement('div');
      div.className = 'input-group mb-2 outcome-input';
      div.innerHTML = `
        <input type="text" class="form-control outcome-title" placeholder="Исход ${count + 1}" value="${value}" required maxlength="25">
        <button class="btn btn-outline-danger removeOutcomeBtn" type="button">Удалить</button>
      `;
      outcomesContainer.appendChild(div);

      div.querySelector('.removeOutcomeBtn').addEventListener('click', () => {
        div.remove();
      });
    }
    addOutcomeField('Да');
    addOutcomeField('Нет');

    addOutcomeBtn.addEventListener('click', () => {
      addOutcomeField('');
    });

    document.getElementById('createPredictionForm').addEventListener('submit', async (e) => {
      e.preventDefault();

      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();
      const title = document.getElementById('predictionTitle').value.trim();
      const time = parseInt(document.getElementById('predictionTime').value);
      const result = document.getElementById('createPredictionResult');

      const outcomeInputs = outcomesContainer.querySelectorAll('.outcome-title');
      const outcomes = Array.from(outcomeInputs)
        .map(input => input.value.trim())
        .filter(title => title.length > 0)
        .slice(0, 10)
        .map(title => ({ title }));

      if (outcomes.length < 2) {
        result.innerHTML = showAlert('Нужно минимум 2 исхода.', 'warning');
        return;
      }

      result.innerHTML = showAlert('Создаём прогноз...', 'info');

      try {
        const resp = await fetch('https://api.twitch.tv/helix/predictions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': clientId,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            broadcaster_id: userId,
            title,
            prediction_window: time,
            outcomes
          })
        });

        if (resp.ok) {
          result.innerHTML = showAlert('Прогноз создан!', 'success');
          renderChannelPredictions();
        } else {
          const err = await resp.json();
          result.innerHTML = showAlert('Ошибка: ' + (err.message || resp.statusText), 'danger');
        }
      } catch (err) {
        result.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
      }
    });
  }
  async function renderChannelRaid() {
    const token = getToken();
    const userId = getUserId();
    const clientId = getClientId();

    if (!token || !userId || !clientId) {
      contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
      return;
    }

    contentArea.innerHTML = `
      <h1>Рейд</h1>
      <div id="raidAlert">${showAlert('Проверка статуса рейда...', 'info')}</div>
      <div class="mb-3">
        <label for="raidTargetInput" class="form-label">Целевой канал для рейда</label>
        <div class="game-search-container">
          <input type="text" class="form-control" id="raidTargetInput" placeholder="Имя канала" autocomplete="off" />
          <div id="channelSearchResults" class="game-search-results" style="display: none;"></div>
        </div>
      </div>
      <button class="btn btn-primary mb-2" id="startRaidBtn">Запустить рейд</button>
      <button class="btn btn-danger mb-2" id="cancelRaidBtn" style="display:none;">Отменить рейд</button>
      <div id="raidResult" class="mt-2"></div>
    `;

    const raidAlert = document.getElementById('raidAlert');
    const raidResult = document.getElementById('raidResult');
    const startBtn = document.getElementById('startRaidBtn');
    const cancelBtn = document.getElementById('cancelRaidBtn');
    const raidTargetInput = document.getElementById('raidTargetInput');
    const channelSearchResults = document.getElementById('channelSearchResults');
    const tokenValidation = await validateToken(token);
    const scopes = tokenValidation?.scopes || [];
    const canRaid = scopes.includes('channel:manage:raids');

    if (!canRaid) {
      raidAlert.innerHTML = showAlert('У токена нет прав на рейды (нужен scope: channel:manage:raids).', 'danger');
      startBtn.disabled = true;
      return;
    }

    raidAlert.innerHTML = '';
    let searchTimeout;
    raidTargetInput.addEventListener('input', async (e) => {
      clearTimeout(searchTimeout);
      const query = e.target.value.trim();
      if (query.length < 2) {
        channelSearchResults.style.display = 'none';
        return;
      }

      searchTimeout = setTimeout(async () => {
        const users = await searchUsers(query, token, clientId);
        const top = users.slice(0, 5);
        channelSearchResults.innerHTML = top.map(user => `
          <div class="user-search-item" data-login="${user.broadcaster_login}">
            <img src="${user.thumbnail_url}" alt="${user.display_name}">
            <div class="user-info">
              <div class="user-name">${user.display_name}</div>
              <div class="user-login">${user.broadcaster_login}</div>
            </div>
          </div>
        `).join('');
        channelSearchResults.style.display = 'block';
      }, 300);
    });

    channelSearchResults.addEventListener('click', async (e) => {
      const item = e.target.closest('.user-search-item');
      if (item) {
        const login = item.dataset.login;
        raidTargetInput.value = login;
        channelSearchResults.style.display = 'none';
      }
    });

    document.addEventListener('click', (e) => {
      if (!raidTargetInput.contains(e.target) && !channelSearchResults.contains(e.target)) {
        channelSearchResults.style.display = 'none';
      }
    });
    startBtn.addEventListener('click', async () => {
      const targetLogin = raidTargetInput.value.trim().toLowerCase();
      if (!targetLogin) {
        raidResult.innerHTML = showAlert('Введите логин канала.', 'warning');
        return;
      }

      try {
        const userResp = await fetch(`https://api.twitch.tv/helix/users?login=${targetLogin}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': clientId
          }
        });
        const userData = await userResp.json();
        if (!userData.data?.[0]) {
          raidResult.innerHTML = showAlert('Целевой канал не найден.', 'danger');
          return;
        }

        const toBroadcasterId = userData.data[0].id;

        const raidResp = await fetch('https://api.twitch.tv/helix/raids', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': clientId,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from_broadcaster_id: userId,
            to_broadcaster_id: toBroadcasterId
          })
        });

        if (raidResp.ok) {
          raidResult.innerHTML = showAlert('Рейд запущен!', 'success');
          cancelBtn.style.display = 'inline-block';
        } else {
          const err = await raidResp.json();
          raidResult.innerHTML = showAlert('Ошибка запуска рейда: ' + (err.message || raidResp.statusText), 'danger');
        }
      } catch (err) {
        raidResult.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
      }
    });
    cancelBtn.addEventListener('click', async () => {
      try {
        const cancelResp = await fetch(`https://api.twitch.tv/helix/raids?broadcaster_id=${userId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Client-Id': clientId
          }
        });

        if (cancelResp.ok) {
          raidResult.innerHTML = showAlert('Рейд отменён.', 'success');
          cancelBtn.style.display = 'none';
        } else {
          const err = await cancelResp.json();
          raidResult.innerHTML = showAlert('Ошибка отмены рейда: ' + (err.message || cancelResp.statusText), 'danger');
        }
      } catch (err) {
        raidResult.innerHTML = showAlert('Ошибка: ' + err.message, 'danger');
      }
    });
  }
    async function getPolls(broadcasterId, token, clientId) {
      const resp = await fetch(`https://api.twitch.tv/helix/polls?broadcaster_id=${broadcasterId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
        }
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Не удалось получить опросы: ${resp.status} ${msg}`);
      }

      const data = await resp.json();
      return data.data || [];
    }
    async function renderPolls() {
      const token = getToken();
      const userId = getUserId();
      const clientId = getClientId();

      if (!token || !userId || !clientId) {
        contentArea.innerHTML = showAlert('Токен не найден. Перейдите на вкладку "Проверка токена".', 'warning');
        return;
      }

      contentArea.innerHTML = `
        <h1>Активные опросы</h1>
        <div id="pollsAlert">${showAlert('Загрузка опросов...', 'info')}</div>
        <div id="pollsContent"></div>
      `;

      const pollsAlert = document.getElementById('pollsAlert');
      const pollsContent = document.getElementById('pollsContent');

      try {
        const tokenValidation = await validateToken(token);
        if (!tokenValidation) {
          pollsAlert.innerHTML = showAlert('Токен невалиден. Перейдите на вкладку "Проверка токена".', 'danger');
          return;
        }
        const polls = await getPolls(userId, token, clientId);

        const activePolls = polls.filter(poll => poll.status === 'ACTIVE');

        pollsAlert.innerHTML = '';

        const canManagePolls = tokenValidation.scopes ? tokenValidation.scopes.includes('channel:manage:polls') : false;

        if (activePolls.length === 0) {
          let html = showAlert('Активных опросов нет.', 'info');
          if (canManagePolls) {
            html += `
              <div class="mt-3">
                <button class="btn btn-primary" id="createPollBtn">Создать опрос</button>
              </div>
            `;
          } else {
            html += `<p class="text-muted mt-3">Для создания опросов необходимо право <code>channel:manage:polls</code>.</p>`;
          }
          pollsContent.innerHTML = html;

          if (canManagePolls) {
            document.getElementById('createPollBtn').addEventListener('click', () => {
              showCreatePollDialog(userId, token, clientId);
            });
          }

        } else {
          const poll = activePolls[0]; 

          const startedAt = new Date(poll.started_at).toLocaleString('ru-RU');
          const durationMinutes = poll.duration / 60;
          const remainingSeconds = Math.max(0, (new Date(poll.started_at).getTime() / 1000 + poll.duration) - (Date.now() / 1000));
          const remainingTime = new Date(remainingSeconds * 1000).toISOString().substr(11, 8);

          let html = `
            <div class="channel-info-card mb-3">
              <h3>${poll.title}</h3>
              <div class="channel-info-row">
                <div class="channel-info-label">Статус:</div>
                <div class="channel-info-value">${poll.status}</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Начало:</div>
                <div class="channel-info-value">${startedAt}</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Длительность:</div>
                <div class="channel-info-value">${durationMinutes} мин</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Осталось:</div>
                <div class="channel-info-value">${remainingSeconds > 0 ? remainingTime : 'Завершён'}</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Голосование баллами:</div>
                <div class="channel-info-value">${poll.channel_points_voting_enabled ? 'Включено' : 'Выключено'} (${poll.channel_points_per_vote || 0} за голос)</div>
              </div>
              <div class="channel-info-row">
                <div class="channel-info-label">Голосование битами:</div>
                <div class="channel-info-value">${poll.bits_voting_enabled ? 'Включено' : 'Выключено'} (${poll.bits_per_vote || 0} за голос)</div>
              </div>
              <h4>Варианты:</h4>
              <ul class="list-group mb-3">
          `;

          for (const choice of poll.choices) {
            html += `
              <li class="list-group-item d-flex justify-content-between align-items-center bg-dark text-light">
                ${choice.title}
                <span class="badge bg-primary rounded-pill">Голоса: ${choice.votes}</span>
              </li>
            `;
          }
          html += `
              </ul>
            </div>
          `;
          pollsContent.innerHTML = html;

          if (canManagePolls) {
            const pollActionsHtml = `
              <div class="mt-3">
                <button class="btn btn-warning me-2" id="terminatePollBtn">Завершить Опрос</button>
                <button class="btn btn-danger" id="archivePollBtn">Удалить Опрос</button>
              </div>
            `;
            pollsContent.innerHTML += pollActionsHtml;

            document.getElementById('terminatePollBtn').addEventListener('click', async () => {
              if (confirm('Вы уверены, что хотите завершить этот опрос?')) {
                try {
                  await updatePollStatus(userId, poll.id, token, clientId, 'TERMINATED');
                  alert('Опрос успешно завершен!');
                  renderPolls(); 
                } catch (err) {
                  alert('Ошибка при завершении опроса: ' + err.message);
                }
              }
            });

            document.getElementById('archivePollBtn').addEventListener('click', async () => {
              if (confirm('Вы уверены, что хотите удалить этот опрос? (он будет заархивирован)')) {
                try {
                  await updatePollStatus(userId, poll.id, token, clientId, 'ARCHIVED');
                  alert('Опрос успешно удален!');
                  renderPolls();
                } catch (err) {
                  alert('Ошибка при удалении опроса: ' + err.message);
                }
              }
            });
          }
        }

      } catch (err) {
        pollsAlert.innerHTML = showAlert('Ошибка при загрузке опросов: ' + err.message, 'danger');
      }
    }
    async function createPoll(broadcasterId, token, clientId, pollData) {
      const resp = await fetch(`https://api.twitch.tv/helix/polls`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(pollData),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Не удалось создать опрос: ${resp.status} ${msg}`);
      }

      return resp.json();
    }
    async function updatePollStatus(broadcasterId, pollId, token, clientId, status) {
      const resp = await fetch(`https://api.twitch.tv/helix/polls?broadcaster_id=${broadcasterId}&id=${pollId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Client-Id': clientId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: status }),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => null);
        const msg = errData && errData.message ? errData.message : resp.statusText;
        throw new Error(`Не удалось обновить статус опроса: ${resp.status} ${msg}`);
      }

      return resp.status === 200;
    }
    function showCreatePollDialog(broadcasterId, token, clientId) {
      const dialog = document.createElement('div');
      dialog.className = 'modal fade';
      dialog.innerHTML = `
        <div class="modal-dialog modal-lg">
          <div class="modal-content bg-dark text-light">
            <div class="modal-header">
              <h5 class="modal-title">Создать новый опрос</h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="pollTitle" class="form-label">Заголовок опроса</label>
                <input type="text" class="form-control" id="pollTitle" placeholder="Введите заголовок" required>
              </div>
              <div class="mb-3">
                <label for="pollDuration" class="form-label">Длительность (секунды, 15-1800)</label>
                <input type="number" class="form-control" id="pollDuration" value="300" min="15" max="1800" required>
              </div>
              <div class="mb-3">
                <label class="form-label">Варианты ответов (минимум 2, максимум 5)</label>
                <div id="choicesContainer">
                  <div class="input-group mb-2">
                    <input type="text" class="form-control poll-choice-input" placeholder="Вариант 1" required>
                  </div>
                  <div class="input-group mb-2">
                    <input type="text" class="form-control poll-choice-input" placeholder="Вариант 2" required>
                  </div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm mt-2" id="addChoiceBtn">Добавить вариант</button>
              </div>
              <div class="mb-3 form-check">
                <input type="checkbox" class="form-check-input" id="pollChannelPointsVotingEnabled">
                <label class="form-check-label" for="pollChannelPointsVotingEnabled">Голосование баллами канала</label>
              </div>
              <div class="mb-3" id="channelPointsPerVoteContainer" style="display:none;">
                <label for="pollChannelPointsPerVote" class="form-label">Баллы за голос</label>
                <input type="number" class="form-control" id="pollChannelPointsPerVote" value="0" min="0">
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="button" class="btn btn-primary" id="confirmCreatePollBtn">Создать</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(dialog);
      const modal = new bootstrap.Modal(dialog);
      modal.show();

      const pollChannelPointsVotingEnabled = dialog.querySelector('#pollChannelPointsVotingEnabled');
      const channelPointsPerVoteContainer = dialog.querySelector('#channelPointsPerVoteContainer');
      const pollChannelPointsPerVote = dialog.querySelector('#pollChannelPointsPerVote');
      const choicesContainer = dialog.querySelector('#choicesContainer');
      const addChoiceBtn = dialog.querySelector('#addChoiceBtn');

      pollChannelPointsVotingEnabled.addEventListener('change', () => {
        channelPointsPerVoteContainer.style.display = pollChannelPointsVotingEnabled.checked ? 'block' : 'none';
      });

      addChoiceBtn.addEventListener('click', () => {
        const currentChoices = choicesContainer.querySelectorAll('.poll-choice-input').length;
        if (currentChoices < 5) {
          const inputGroup = document.createElement('div');
          inputGroup.className = 'input-group mb-2';
          inputGroup.innerHTML = `
            <input type="text" class="form-control poll-choice-input" placeholder="Вариант ${currentChoices + 1}" required>
            <button class="btn btn-outline-danger remove-choice-btn" type="button">-</button>
          `;
          choicesContainer.appendChild(inputGroup);
          inputGroup.querySelector('.remove-choice-btn').addEventListener('click', (e) => {
            e.target.closest('.input-group').remove();
          });
        } else {
          alert('Максимум 5 вариантов ответа.');
        }
      });

      dialog.querySelector('#confirmCreatePollBtn').addEventListener('click', async () => {
        const title = dialog.querySelector('#pollTitle').value.trim();
        const duration = parseInt(dialog.querySelector('#pollDuration').value);
        const channelPointsVotingEnabled = pollChannelPointsVotingEnabled.checked;
        const channelPointsPerVote = channelPointsVotingEnabled ? parseInt(pollChannelPointsPerVote.value) : 0;

        const choices = Array.from(choicesContainer.querySelectorAll('.poll-choice-input')).map(input => ({ title: input.value.trim() })).filter(choice => choice.title !== '');

        if (!title) {
          alert('Введите заголовок опроса.');
          return;
        }
        if (isNaN(duration) || duration < 15 || duration > 1800) {
          alert('Длительность опроса должна быть от 15 до 1800 секунд.');
          return;
        }
        if (choices.length < 2 || choices.length > 5) {
          alert('Опрос должен содержать от 2 до 5 вариантов ответа.');
          return;
        }
        if (channelPointsVotingEnabled && (isNaN(channelPointsPerVote) || channelPointsPerVote < 0)) {
          alert('Баллы за голос должны быть числом больше или равным 0.');
          return;
        }

        const pollData = {
          broadcaster_id: broadcasterId,
          title: title,
          choices: choices,
          duration: duration,
          channel_points_voting_enabled: channelPointsVotingEnabled,
          channel_points_per_vote: channelPointsPerVote,
        }; 

        try {
          await createPoll(broadcasterId, token, clientId, pollData);
          modal.hide();
          dialog.remove();
          alert('Опрос успешно создан!');
          renderPolls();
        } catch (err) {
          alert('Ошибка при создании опроса: ' + err.message);
        }
      });

      dialog.addEventListener('hidden.bs.modal', () => {
        dialog.remove();
      });
    }

    function parseIRCMessage(message) {
      const parsed = {
        tags: {},
        prefix: null,
        command: null,
        params: []
      };

      let idx = 0;
      let rawTags = null;

      if (message[idx] === '@') {
        const endIdx = message.indexOf(' ');
        rawTags = message.slice(1, endIdx);
        idx = endIdx + 1;
      }

      if (message[idx] === ':') {
        const endIdx = message.indexOf(' ', idx);
        parsed.prefix = message.slice(idx + 1, endIdx);
        idx = endIdx + 1;
      }

      const nextSpace = message.indexOf(' ', idx);
      parsed.command = message.slice(idx, nextSpace);
      idx = nextSpace + 1;

      const trailingIdx = message.indexOf(' :', idx);
      if (trailingIdx !== -1) {
        const paramsPart = message.slice(idx, trailingIdx).split(' ');
        parsed.params = [...paramsPart, message.slice(trailingIdx + 2)];
      } else {
        parsed.params = message.slice(idx).split(' ');
      }

      if (rawTags) {
        const tagPairs = rawTags.split(';');
        for (const pair of tagPairs) {
          const [key, val] = pair.split('=');
          parsed.tags[key] = val || '';
        }
      }

      return parsed;
    }

