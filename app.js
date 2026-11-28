import {
  ALPHABET,
  DEFAULT_TOPICS,
  DEFAULT_AVATAR,
  BOT_AVATAR,
  getBotWord
} from "./bot-data.js";

import {
  syncPlayerProfileToDB,
  recordMatchStats,
  fetchRankingPlayers,
  fetchPlayerById,
  subscribePublicRooms,
  createPartyRoom,
  getRoomSnapshot,
  joinPartyRoom,
  leavePartyRoom,
  subscribeToRoom,
  sendChatMessage
} from "./party.js";

import {
  startMultiplayerMatch,
  submitClassicAnswers,
  triggerClassicStop,
  castReviewVote,
  markReviewContinue,
  isWordApprovedByVotes,
  advanceClassicReview,
  passHotPotatoWord,
  handleHotPotatoTimeout,
  resetRoomToLobby
} from "./multiplayer.js";

/* ==================== ESTADO GLOBAL ==================== */
const PROFILE_STORAGE_KEY = "stop_rush_profile_v1";

function loadOrCreateProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) return parsed;
    }
  } catch (_) {}

  const created = {
    id: "ply_" + Math.random().toString(36).slice(2, 10),
    name: "Jogador" + Math.floor(100 + Math.random() * 900),
    avatarUrl: ""
  };
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(created));
  return created;
}

const state = {
  profile: loadOrCreateProfile(),
  currentScreen: "screen-menu",
  createTopics: [...DEFAULT_TOPICS],
  botTopics: [...DEFAULT_TOPICS],
  rankingFilter: "wins",
  rankingData: [],
  pendingPasswordRoom: null,
  unsubPublicRooms: null,

  // Multiplayer
  roomId: null,
  room: null,
  unsubRoom: null,
  mpTickInterval: null,
  mpLastRenderedRoundKey: null,
  mpLastStopMarker: null,
  mpSubmittedRound: null,
  mpRecordedMatchAt: null,
  mpLastChatCount: 0,

  // Bot Match
  botGame: null,
  botTimers: []
};

/* ==================== HELPERS DE UI ==================== */
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getSafeAvatar(url) {
  return url && String(url).trim() ? String(url).trim() : DEFAULT_AVATAR;
}

function formatDuration(sec) {
  if (sec == null) return "--";
  const s = Math.round(Number(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem < 10 ? "0" + rem : rem}s`;
}

function showToast(msg, isError = false) {
  const container = $("toast-container");
  const el = document.createElement("div");
  el.className = `toast${isError ? " error" : ""}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function showStopPop(labelText = "STOP ACIONADO!") {
  const overlay = $("stop-overlay");
  $("stop-overlay-text").textContent = labelText;
  overlay.classList.remove("hidden");
  setTimeout(() => {
    overlay.classList.add("hidden");
  }, 1500);
}

function showScreen(screenId, title = "STOP RUSH") {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(screenId).classList.add("active");
  state.currentScreen = screenId;

  const topBar = $("top-bar");
  if (screenId === "screen-menu") {
    topBar.classList.add("hidden");
  } else {
    topBar.classList.remove("hidden");
    $("top-bar-title").textContent = title;
  }

  const showFloatingChat =
    Boolean(state.roomId) &&
    ["screen-game-classic", "screen-review", "screen-hotpotato"].includes(screenId);
  $("btn-ingame-chat").classList.toggle("hidden", !showFloatingChat);
  if (!showFloatingChat) {
    $("ingame-chat-drawer").classList.add("hidden");
  }
}

function renderProfileHeader() {
  const avatar = getSafeAvatar(state.profile.avatarUrl);
  $("menu-avatar-img").src = avatar;
  $("top-avatar-img").src = avatar;
  $("profile-preview-img").src = avatar;

  $("menu-avatar-img").onerror = () => ($("menu-avatar-img").src = DEFAULT_AVATAR);
  $("top-avatar-img").onerror = () => ($("top-avatar-img").src = DEFAULT_AVATAR);
  $("profile-preview-img").onerror = () => ($("profile-preview-img").src = DEFAULT_AVATAR);

  $("menu-player-name").textContent = state.profile.name;
  $("top-player-name").textContent = state.profile.name;
}

function buildStatsCardsHTML(playerData) {
  const d = playerData || {};
  const cards = [
    { label: "Partidas", value: d.gamesPlayed || 0 },
    { label: "Vitorias", value: d.wins || 0 },
    { label: "Derrotas", value: d.losses || 0 },
    { label: "Mais Rapida", value: formatDuration(d.fastestGameSec) },
    { label: "Mais Lerda", value: formatDuration(d.slowestGameSec) },
    { label: "Tempo Medio", value: formatDuration(d.avgDurationSec) }
  ];
  return cards
    .map(
      (c) => `
      <div class="stat-card">
        <div class="stat-card-label">${c.label}</div>
        <div class="stat-card-value">${c.value}</div>
      </div>`
    )
    .join("");
}

async function openPlayerProfileModal(playerOrId) {
  let data = typeof playerOrId === "object" ? playerOrId : null;
  const pid = typeof playerOrId === "string" ? playerOrId : playerOrId?.id;

  if (pid && pid !== "bot") {
    try {
      const dbData = await fetchPlayerById(pid);
      if (dbData) data = dbData;
    } catch (_) {}
  }

  if (!data) return;
  const img = $("modal-prof-avatar");
  img.src = pid === "bot" ? BOT_AVATAR : getSafeAvatar(data.avatarUrl);
  img.onerror = () => (img.src = DEFAULT_AVATAR);
  $("modal-prof-name").textContent = data.name || "Jogador";
  $("modal-prof-stats").innerHTML = buildStatsCardsHTML(data);
  $("modal-player-profile").classList.remove("hidden");
}

/* ==================== PERFIL ==================== */
async function openMyProfileScreen() {
  $("input-profile-name").value = state.profile.name;
  $("input-profile-avatar").value = state.profile.avatarUrl || "";
  $("profile-preview-img").src = getSafeAvatar(state.profile.avatarUrl);
  showScreen("screen-profile", "MEU PERFIL");

  try {
    const data = await fetchPlayerById(state.profile.id);
    $("my-stats-grid").innerHTML = buildStatsCardsHTML(data);
  } catch (_) {
    $("my-stats-grid").innerHTML = buildStatsCardsHTML(null);
  }
}

$("input-profile-avatar").addEventListener("input", (e) => {
  const preview = $("profile-preview-img");
  preview.src = getSafeAvatar(e.target.value);
  preview.onerror = () => (preview.src = DEFAULT_AVATAR);
});

$("btn-save-profile").addEventListener("click", async () => {
  const name = $("input-profile-name").value.trim();
  const avatarUrl = $("input-profile-avatar").value.trim();
  if (name.length < 2) {
    showToast("Digite um nome com pelo menos 2 letras.", true);
    return;
  }

  state.profile.name = name;
  state.profile.avatarUrl = avatarUrl;
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(state.profile));
  renderProfileHeader();

  try {
    await syncPlayerProfileToDB(state.profile);
    showToast("Perfil salvo com sucesso!");
  } catch (err) {
    showToast("Perfil salvo localmente (erro ao sincronizar DB).", true);
  }
});

/* ==================== RANKING ==================== */
async function loadAndRenderRanking() {
  $("ranking-list").innerHTML = `<div class="empty-state">Carregando ranking...</div>`;
  try {
    state.rankingData = await fetchRankingPlayers();
    renderRankingList();
  } catch (err) {
    $("ranking-list").innerHTML = `<div class="empty-state">Erro ao carregar ranking. Verifique as regras do Realtime Database.</div>`;
  }
}

function renderRankingList() {
  const listEl = $("ranking-list");
  let items = [...state.rankingData];

  if (state.rankingFilter === "wins") {
    items.sort((a, b) => (b.wins || 0) - (a.wins || 0) || (a.losses || 0) - (b.losses || 0));
  } else if (state.rankingFilter === "games") {
    items.sort((a, b) => (b.gamesPlayed || 0) - (a.gamesPlayed || 0));
  } else if (state.rankingFilter === "fastest") {
    items = items.filter((p) => p.fastestGameSec != null);
    items.sort((a, b) => a.fastestGameSec - b.fastestGameSec);
  } else if (state.rankingFilter === "slowest") {
    items = items.filter((p) => p.slowestGameSec != null);
    items.sort((a, b) => b.slowestGameSec - a.slowestGameSec);
  }

  if (items.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Nenhum jogador registrado nesta categoria ainda.</div>`;
    return;
  }

  listEl.innerHTML = "";
  items.forEach((p, idx) => {
    let metricText = "";
    if (state.rankingFilter === "wins") {
      metricText = `${p.wins || 0}V / ${p.losses || 0}D`;
    } else if (state.rankingFilter === "games") {
      metricText = `${p.gamesPlayed || 0} partidas`;
    } else if (state.rankingFilter === "fastest") {
      metricText = `${formatDuration(p.fastestGameSec)} (melhor)`;
    } else if (state.rankingFilter === "slowest") {
      metricText = `${formatDuration(p.slowestGameSec)} (lerdo)`;
    }

    const row = document.createElement("div");
    row.className = "rank-row";
    row.innerHTML = `
      <div class="rank-left">
        <div class="rank-pos">${idx + 1}</div>
        <img src="${escapeHtml(getSafeAvatar(p.avatarUrl))}" class="avatar-sm" alt="" />
        <div>
          <div class="rank-name">${escapeHtml(p.name || "Jogador")}</div>
          <div class="rank-sub">${p.gamesPlayed || 0} jogos • ${p.wins || 0} vitorias</div>
        </div>
      </div>
      <div class="rank-metric">${metricText}</div>
    `;
    row.querySelector("img").onerror = (e) => (e.target.src = DEFAULT_AVATAR);
    row.addEventListener("click", () => openPlayerProfileModal(p));
    listEl.appendChild(row);
  });
}

document.querySelectorAll(".rank-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".rank-tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.rankingFilter = btn.dataset.rank;
    renderRankingList();
  });
});

$("btn-refresh-ranking").addEventListener("click", loadAndRenderRanking);

/* ==================== GERENCIADOR DE TOPICOS ==================== */
function renderTopicChips(topicsArray, containerId, countId) {
  $(countId).textContent = topicsArray.length;
  const wrap = $(containerId);
  wrap.innerHTML = "";
  topicsArray.forEach((topic, idx) => {
    const chip = document.createElement("div");
    chip.className = "topic-chip";
    chip.innerHTML = `<span>${escapeHtml(topic)}</span><button type="button" title="Remover">X</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      if (topicsArray.length <= 1) {
        showToast("Mantenha pelo menos 1 topico.", true);
        return;
      }
      topicsArray.splice(idx, 1);
      renderTopicChips(topicsArray, containerId, countId);
    });
    wrap.appendChild(chip);
  });
}

$("btn-add-create-topic").addEventListener("click", () => {
  const val = $("create-new-topic").value.trim();
  if (!val) return;
  if (state.createTopics.some((t) => t.toLowerCase() === val.toLowerCase())) {
    showToast("Esse topico ja existe.", true);
    return;
  }
  state.createTopics.push(val);
  $("create-new-topic").value = "";
  renderTopicChips(state.createTopics, "create-topics-list", "create-topics-count");
});

$("btn-reset-create-topics").addEventListener("click", () => {
  state.createTopics = [...DEFAULT_TOPICS];
  renderTopicChips(state.createTopics, "create-topics-list", "create-topics-count");
});

$("btn-add-bot-topic").addEventListener("click", () => {
  const val = $("bot-new-topic").value.trim();
  if (!val) return;
  if (state.botTopics.some((t) => t.toLowerCase() === val.toLowerCase())) {
    showToast("Esse topico ja existe.", true);
    return;
  }
  state.botTopics.push(val);
  $("bot-new-topic").value = "";
  renderTopicChips(state.botTopics, "bot-topics-list", "bot-topics-count");
});

$("btn-reset-bot-topics").addEventListener("click", () => {
  state.botTopics = [...DEFAULT_TOPICS];
  renderTopicChips(state.botTopics, "bot-topics-list", "bot-topics-count");
});

/* ==================== CRIAR SALA & SALAS PUBLICAS ==================== */
$("create-room-visibility").addEventListener("change", (e) => {
  $("create-password-wrap").classList.toggle("hidden", e.target.value !== "private");
});

$("create-room-mode").addEventListener("change", (e) => {
  const isHP = e.target.value === "hotpotato";
  $("create-max-players-wrap").classList.toggle("hidden", isHP);
  $("create-min-players-wrap").classList.toggle("hidden", isHP);
  $("create-rounds-wrap").classList.toggle("hidden", isHP);
  $("create-time-wrap").classList.toggle("hidden", isHP);
});

$("btn-submit-create-room").addEventListener("click", async () => {
  const mode = $("create-room-mode").value;
  const isPublic = $("create-room-visibility").value === "public";
  const password = $("create-room-password").value.trim();

  if (!isPublic && !password) {
    showToast("Defina uma senha para a sala privada.", true);
    return;
  }

  try {
    await syncPlayerProfileToDB(state.profile);
    const roomData = await createPartyRoom(
      {
        name: $("create-room-name").value,
        mode,
        isPublic,
        password,
        maxPlayers: $("create-max-players").value,
        minPlayers: $("create-min-players").value,
        totalRounds: $("create-rounds").value,
        roundTimeSec: $("create-round-time").value,
        allowTextChat: $("create-allow-chat").checked,
        topics: [...state.createTopics]
      },
      state.profile
    );
    enterRoomSubscription(roomData.id);
    showToast("Party criada com sucesso!");
  } catch (err) {
    showToast(err.message || "Erro ao criar sala.", true);
  }
});

function startPublicRoomsListener() {
  if (state.unsubPublicRooms) state.unsubPublicRooms();
  state.unsubPublicRooms = subscribePublicRooms((rooms) => {
    const container = $("public-rooms-list");
    if (rooms.length === 0) {
      container.innerHTML = `<div class="empty-state">Nenhuma sala publica ativa no momento. Crie uma Party!</div>`;
      return;
    }

    container.innerHTML = "";
    rooms.forEach((r) => {
      const count = r.players ? Object.keys(r.players).length : 0;
      const isFull = count >= r.maxPlayers;
      const inProgress = r.status !== "waiting";

      const card = document.createElement("div");
      card.className = "room-card";
      card.innerHTML = `
        <div>
          <div class="room-card-top">
            <div class="room-card-name">${escapeHtml(r.name)}</div>
            <span class="pill-badge ${isFull ? "full" : "yellow"}">
              ${isFull ? "LOTADO" : inProgress ? "EM JOGO" : "ABERTA"}
            </span>
          </div>
          <div class="room-card-meta">
            <span>${r.mode === "hotpotato" ? "Batata Quente 1v1" : "Stop Classico"}</span>
            <span>• ${count}/${r.maxPlayers} jogadores</span>
            <span>• ${r.totalRounds} rodadas</span>
          </div>
        </div>
        <button class="btn-yellow btn-sm btn-full" ${isFull || inProgress ? "disabled" : ""}>
          ${isFull ? "SALA LOTADA" : inProgress ? "PARTIDA EM ANDAMENTO" : "ENTRAR NA PARTY"}
        </button>
      `;

      const btn = card.querySelector("button");
      if (!isFull && !inProgress) {
        btn.addEventListener("click", () => handleJoinRoomFlow(r.id));
      }
      container.appendChild(card);
    });
  });
}

async function handleJoinRoomFlow(roomId) {
  const cleanCode = String(roomId || "").trim();
  if (!cleanCode) {
    showToast("Digite o codigo da sala.", true);
    return;
  }

  try {
    const room = await getRoomSnapshot(cleanCode);
    if (!room) {
      showToast("Sala nao encontrada.", true);
      return;
    }

    const count = room.players ? Object.keys(room.players).length : 0;
    if (!room.players?.[state.profile.id] && count >= room.maxPlayers) {
      showToast("Esta sala esta lotada!", true);
      return;
    }

    if (!room.isPublic && room.password && !room.players?.[state.profile.id]) {
      state.pendingPasswordRoom = room;
      $("modal-pass-room-name").textContent = room.name;
      $("modal-pass-input").value = "";
      $("modal-password").classList.remove("hidden");
      return;
    }

    await syncPlayerProfileToDB(state.profile);
    const joinedId = await joinPartyRoom(cleanCode, state.profile);
    enterRoomSubscription(joinedId);
  } catch (err) {
    showToast(err.message || "Nao foi possivel entrar na sala.", true);
  }
}

$("btn-join-by-code").addEventListener("click", () => {
  handleJoinRoomFlow($("input-private-code").value);
});

$("btn-confirm-room-password").addEventListener("click", async () => {
  if (!state.pendingPasswordRoom) return;
  const pass = $("modal-pass-input").value.trim();
  try {
    await syncPlayerProfileToDB(state.profile);
    const joinedId = await joinPartyRoom(state.pendingPasswordRoom.id, state.profile, pass);
    $("modal-password").classList.add("hidden");
    state.pendingPasswordRoom = null;
    enterRoomSubscription(joinedId);
  } catch (err) {
    showToast(err.message || "Senha incorreta!", true);
  }
});

/* ==================== CHAT (LOBBY + FLUTUANTE IN-GAME) ==================== */
function renderChatMessages(room, listId) {
  const box = $(listId);
  const msgs = room.chat ? Object.values(room.chat).sort((a, b) => a.timestamp - b.timestamp) : [];
  const shouldScroll = box.scrollTop + box.clientHeight >= box.scrollHeight - 40 || msgs.length !== state.mpLastChatCount;

  box.innerHTML = "";
  msgs.forEach((m) => {
    const item = document.createElement("div");
    item.className = "chat-msg";
    const bodyHtml =
      m.type === "emoji"
        ? `<img src="${escapeHtml(m.content)}" alt="emoji" class="chat-msg-emoji" />`
        : `<div class="chat-msg-text">${escapeHtml(m.content)}</div>`;
    item.innerHTML = `
      <img src="${escapeHtml(getSafeAvatar(m.senderAvatar))}" class="avatar-xs" alt="" />
      <div class="chat-msg-body">
        <div class="chat-msg-sender">${escapeHtml(m.senderName)}</div>
        ${bodyHtml}
      </div>
    `;
    item.querySelector("img.avatar-xs").onerror = (e) => (e.target.src = DEFAULT_AVATAR);
    box.appendChild(item);
  });

  if (shouldScroll) {
    box.scrollTop = box.scrollHeight;
  }
}

function updateChatPermissionsUI(room) {
  const allowed = Boolean(room.allowTextChat);

  // Lobby chat
  $("chat-mode-badge").textContent = allowed ? "TEXTO + EMOJIS" : "SO EMOJIS";
  $("chat-text-input").disabled = !allowed;
  $("btn-send-chat").disabled = !allowed;
  $("chat-disabled-notice").classList.toggle("hidden", allowed);

  // In-game chat
  $("ingame-chat-input").disabled = !allowed;
  $("btn-send-ingame-chat").disabled = !allowed;
  $("ingame-chat-disabled-notice").classList.toggle("hidden", allowed);
}

async function sendRoomChat(type, content) {
  if (!state.roomId || !state.room) return;
  try {
    await sendChatMessage(state.roomId, state.profile, {
      type,
      content,
      allowTextChat: state.room.allowTextChat
    });
  } catch (err) {
    showToast(err.message, true);
  }
}

$("btn-toggle-emoji-picker").addEventListener("click", () => {
  $("emoji-picker-popover").classList.toggle("hidden");
});

document.querySelectorAll(".emoji-choice").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("emoji-picker-popover").classList.add("hidden");
    sendRoomChat("emoji", btn.dataset.emoji);
  });
});

$("btn-send-chat").addEventListener("click", () => {
  const text = $("chat-text-input").value.trim();
  if (!text) return;
  $("chat-text-input").value = "";
  sendRoomChat("text", text);
});

$("chat-text-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("btn-send-chat").click();
});

// Chat flutuante in-game
$("btn-ingame-chat").addEventListener("click", () => {
  $("ingame-chat-drawer").classList.toggle("hidden");
});

$("btn-close-ingame-chat").addEventListener("click", () => {
  $("ingame-chat-drawer").classList.add("hidden");
});

$("btn-toggle-ingame-emoji").addEventListener("click", () => {
  $("ingame-emoji-picker").classList.toggle("hidden");
});

document.querySelectorAll(".ingame-emoji-choice").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("ingame-emoji-picker").classList.add("hidden");
    sendRoomChat("emoji", btn.dataset.emoji);
  });
});

$("btn-send-ingame-chat").addEventListener("click", () => {
  const text = $("ingame-chat-input").value.trim();
  if (!text) return;
  $("ingame-chat-input").value = "";
  sendRoomChat("text", text);
});

$("ingame-chat-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("btn-send-ingame-chat").click();
});

/* ==================== SUBSCRICAO E FLUXO MULTIPLAYER ==================== */
function enterRoomSubscription(roomId) {
  exitRoomSubscription(false);
  state.roomId = roomId;
  state.mpLastRenderedRoundKey = null;
  state.mpLastStopMarker = null;
  state.mpSubmittedRound = null;
  state.mpRecordedMatchAt = null;

  state.unsubRoom = subscribeToRoom(roomId, (room) => {
    if (!room) {
      showToast("A sala foi encerrada.", true);
      exitRoomSubscription(false);
      showScreen("screen-menu");
      return;
    }

    if (!room.players || !room.players[state.profile.id]) {
      exitRoomSubscription(false);
      showScreen("screen-menu");
      return;
    }

    state.room = room;
    syncMultiplayerUI(room);
  });

  if (state.mpTickInterval) clearInterval(state.mpTickInterval);
  state.mpTickInterval = setInterval(tickMultiplayerTimers, 200);
}

async function exitRoomSubscription(shouldLeaveDB = true) {
  if (state.unsubRoom) {
    state.unsubRoom();
    state.unsubRoom = null;
  }
  if (state.mpTickInterval) {
    clearInterval(state.mpTickInterval);
    state.mpTickInterval = null;
  }
  const prevRoomId = state.roomId;
  state.roomId = null;
  state.room = null;
  $("btn-ingame-chat").classList.add("hidden");
  $("ingame-chat-drawer").classList.add("hidden");

  if (shouldLeaveDB && prevRoomId) {
    try {
      await leavePartyRoom(prevRoomId, state.profile.id);
    } catch (_) {}
  }
}

function syncMultiplayerUI(room) {
  renderChatMessages(room, "lobby-chat-messages");
  renderChatMessages(room, "ingame-chat-messages");
  updateChatPermissionsUI(room);
  state.mpLastChatCount = room.chat ? Object.keys(room.chat).length : 0;

  if (room.status === "waiting") {
    state.mpLastRenderedRoundKey = null;
    state.mpRecordedMatchAt = null;
    renderLobbyScreen(room);
    return;
  }

  const game = room.game;
  if (!game) return;

  if (room.status === "playing") {
    if (game.mode === "hotpotato") {
      renderHotPotatoMP(room);
    } else {
      renderClassicMP(room);
    }
    return;
  }

  if (room.status === "reviewing") {
    // Submete respostas locais se ainda nao enviou nesta rodada
    if (state.mpSubmittedRound !== game.currentRound) {
      state.mpSubmittedRound = game.currentRound;
      const map = collectCurrentClassicInputs(room.topics || DEFAULT_TOPICS);
      submitClassicAnswers(room.id, state.profile.id, game.currentRound, map);
    }

    const stopMarker = `${game.currentRound}_${game.stopTriggeredAt}`;
    if (state.mpLastStopMarker !== stopMarker) {
      state.mpLastStopMarker = stopMarker;
      showStopPop(`${game.stopTriggeredBy || "ALGUEM"} DEU STOP!`);
    }

    renderReviewMP(room);
    return;
  }

  if (room.status === "finished") {
    renderPodiumMP(room);
  }
}

function renderLobbyScreen(room) {
  showScreen("screen-lobby", "LOBBY DA PARTY");
  const players = Object.values(room.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  const isHost = room.hostId === state.profile.id;

  $("lobby-badges").innerHTML = `
    <span class="pill-badge yellow">${room.mode === "hotpotato" ? "BATATA QUENTE 1v1" : "STOP CLASSICO"}</span>
    <span class="pill-badge">${room.isPublic ? "PUBLICA" : "PRIVADA"}</span>
  `;
  $("lobby-room-name").textContent = room.name;
  $("lobby-room-code").textContent = room.id;
  $("lobby-player-count").textContent = `${players.length}/${room.maxPlayers}`;
  $("lobby-min-players").textContent = room.minPlayers;
  $("lobby-rounds-info").textContent = room.totalRounds;

  const topicsWrap = $("lobby-topics-preview");
  topicsWrap.innerHTML = (room.topics || [])
    .map((t) => `<span class="topic-chip">${escapeHtml(t)}</span>`)
    .join("");

  const grid = $("lobby-players-grid");
  grid.innerHTML = "";
  players.forEach((p) => {
    const tile = document.createElement("div");
    tile.className = "lobby-player-tile";
    tile.innerHTML = `
      <img src="${escapeHtml(getSafeAvatar(p.avatarUrl))}" class="avatar-md" alt="" />
      <div class="lobby-player-name">${escapeHtml(p.name)}</div>
      ${p.id === room.hostId ? `<span class="pill-badge yellow">HOST</span>` : ""}
    `;
    tile.querySelector("img").onerror = (e) => (e.target.src = DEFAULT_AVATAR);
    tile.addEventListener("click", () => openPlayerProfileModal(p));
    grid.appendChild(tile);
  });

  $("lobby-host-controls").classList.toggle("hidden", !isHost);
  $("lobby-guest-wait").classList.toggle("hidden", isHost);

  if (isHost) {
    const canStart =
      room.mode === "hotpotato" ? players.length === 2 : players.length >= (room.minPlayers || 2);
    $("btn-host-start-game").disabled = !canStart;
    $("lobby-wait-min-msg").textContent = canStart
      ? "Tudo pronto! Clique para comecar."
      : room.mode === "hotpotato"
      ? "Batata Quente precisa de exatamente 2 jogadores."
      : `Aguardando minimo de ${room.minPlayers} jogadores...`;
  }
}

$("btn-copy-room-code").addEventListener("click", async () => {
  if (!state.roomId) return;
  try {
    await navigator.clipboard.writeText(state.roomId);
    showToast("Codigo copiado: " + state.roomId);
  } catch (_) {
    showToast("Codigo: " + state.roomId);
  }
});

$("btn-leave-room").addEventListener("click", async () => {
  await exitRoomSubscription(true);
  showScreen("screen-menu");
});

$("btn-host-start-game").addEventListener("click", async () => {
  if (!state.room) return;
  try {
    await startMultiplayerMatch(state.room);
  } catch (err) {
    showToast(err.message, true);
  }
});

/* ---- STOP CLASSICO MULTIPLAYER ---- */
function collectCurrentClassicInputs(topics) {
  const map = {};
  topics.forEach((_, idx) => {
    const inp = document.querySelector(`.classic-topic-input[data-idx="${idx}"]`);
    map[idx] = inp ? inp.value.trim() : "";
  });
  return map;
}

function updateClassicProgress(topicsCount) {
  const inputs = document.querySelectorAll(".classic-topic-input");
  let filled = 0;
  inputs.forEach((inp) => {
    if (inp.value.trim().length > 0) filled++;
  });
  $("classic-fill-count").textContent = `${filled} / ${topicsCount}`;
  $("classic-fill-bar").style.width = `${Math.round((filled / Math.max(1, topicsCount)) * 100)}%`;
}

function buildClassicInputsGrid(topics, letter) {
  const grid = $("classic-topics-inputs");
  grid.innerHTML = "";
  topics.forEach((topic, idx) => {
    const card = document.createElement("div");
    card.className = "topic-input-card";
    card.innerHTML = `
      <label>${escapeHtml(topic)}</label>
      <input type="text" class="classic-topic-input" data-idx="${idx}" placeholder="Com letra ${escapeHtml(letter)}..." autocomplete="off" />
    `;
    card.querySelector("input").addEventListener("input", () => updateClassicProgress(topics.length));
    grid.appendChild(card);
  });
  updateClassicProgress(topics.length);
}

function renderClassicMP(room) {
  showScreen("screen-game-classic", "STOP CLASSICO");
  const game = room.game;
  const topics = room.topics || DEFAULT_TOPICS;
  const roundKey = `mp_${game.matchStartedAt}_${game.currentRound}`;

  $("classic-round-label").textContent = `${game.currentRound} / ${game.totalRounds}`;
  $("classic-letter-display").textContent = game.letter;
  const me = room.players[state.profile.id];
  $("classic-my-score").textContent = `${me ? me.score || 0 : 0} PTS`;

  if (state.mpLastRenderedRoundKey !== roundKey) {
    state.mpLastRenderedRoundKey = roundKey;
    state.mpSubmittedRound = null;
    buildClassicInputsGrid(topics, game.letter);
  }
}

$("btn-trigger-stop").addEventListener("click", async () => {
  if (state.botGame && state.botGame.mode === "classic") {
    triggerBotClassicStop(state.profile.name);
    return;
  }

  if (!state.room || state.room.status !== "playing") return;
  const topics = state.room.topics || DEFAULT_TOPICS;
  const map = collectCurrentClassicInputs(topics);
  state.mpSubmittedRound = state.room.game.currentRound;
  await submitClassicAnswers(state.room.id, state.profile.id, state.room.game.currentRound, map);
  await triggerClassicStop(state.room.id, state.profile.name);
});

/* ---- REVISAO DE PALAVRAS MULTIPLAYER ---- */
function renderReviewMP(room) {
  showScreen("screen-review", "AMOSTRA DE PALAVRAS");
  const game = room.game;
  const topics = room.topics || DEFAULT_TOPICS;
  const topicIndex = Number(game.reviewTopicIndex) || 0;
  const topicName = topics[topicIndex] || "Topico";
  const roundNum = Number(game.currentRound) || 1;
  const me = room.players[state.profile.id];

  $("review-topic-title").textContent = `Topico: ${topicName}`;
  $("review-letter").textContent = game.letter;
  $("review-my-score").textContent = `${me ? me.score || 0 : 0} PTS`;
  $("review-topic-counter").textContent = `Topico ${topicIndex + 1} de ${topics.length}`;
  $("review-progress-bar").style.width = `${Math.round(((topicIndex + 1) / topics.length) * 100)}%`;

  const players = Object.values(room.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  const roundAnswers = (game.answers && game.answers[roundNum]) || {};
  const topicVotes = (game.votes && game.votes[topicIndex]) || {};

  const grid = $("review-answers-grid");
  grid.innerHTML = "";

  players.forEach((p) => {
    const word = roundAnswers[p.id] && roundAnswers[p.id][topicIndex] ? roundAnswers[p.id][topicIndex] : "";
    const hasWord = word.trim().length > 0;
    const playerVotes = topicVotes[p.id] || {};
    const myVote = playerVotes[state.profile.id];
    const approvedOverall = isWordApprovedByVotes(word, playerVotes);

    const card = document.createElement("div");
    let statusClass = "";
    let statusLabel = "Clique para aprovar";

    if (!hasWord) {
      statusClass = "disabled";
      statusLabel = "Em branco (0 PTS)";
    } else if (myVote === true || (myVote === undefined && approvedOverall)) {
      statusClass = "approved";
      statusLabel = "APROVADA (+5 PTS)";
    } else if (myVote === false) {
      statusClass = "rejected";
      statusLabel = "NAO APROVADA";
    }

    card.className = `review-card ${statusClass}`;
    card.innerHTML = `
      <div class="review-card-player">
        <img src="${escapeHtml(getSafeAvatar(p.avatarUrl))}" class="avatar-xs" alt="" />
        <span>${escapeHtml(p.name)}</span>
      </div>
      <div class="review-card-word">${hasWord ? escapeHtml(word) : "—"}</div>
      <div class="review-card-status">${statusLabel}</div>
    `;
    card.querySelector("img").onerror = (e) => (e.target.src = DEFAULT_AVATAR);

    if (hasWord) {
      card.addEventListener("click", () => {
        const nextVote = myVote !== true;
        castReviewVote(room.id, topicIndex, p.id, state.profile.id, nextVote);
      });
    }
    grid.appendChild(card);
  });

  const readyMap = game.readyContinue || {};
  const readyCount = players.filter((p) => readyMap[p.id]).length;
  const iAmReady = Boolean(readyMap[state.profile.id]);

  $("review-continue-status").textContent = `${readyCount} de ${players.length} jogadores prontos para continuar`;
  $("btn-review-continue").disabled = iAmReady;
  $("btn-review-continue").textContent = iAmReady ? "AGUARDANDO OUTROS..." : "CONTINUAR";

  const isHost = room.hostId === state.profile.id;
  $("btn-host-force-next").classList.toggle("hidden", !isHost);

  if (isHost && readyCount >= players.length && players.length > 0) {
    advanceClassicReview(room);
  }
}

$("btn-review-continue").addEventListener("click", async () => {
  if (state.botGame && state.botGame.mode === "classic") {
    advanceBotClassicReview();
    return;
  }
  if (!state.room) return;
  await markReviewContinue(state.room.id, state.profile.id);
});

$("btn-host-force-next").addEventListener("click", async () => {
  if (!state.room) return;
  await advanceClassicReview(state.room);
});

/* ---- BATATA QUENTE 1v1 MULTIPLAYER ---- */
function renderHotPotatoMP(room) {
  showScreen("screen-hotpotato", "BATATA QUENTE 1v1");
  const game = room.game;
  const p1 = room.players[game.p1Id] || { name: "P1", score: 0, avatarUrl: "" };
  const p2 = room.players[game.p2Id] || { name: "P2", score: 0, avatarUrl: "" };
  const isMyTurn = game.turnPlayerId === state.profile.id;
  const turnPlayer = room.players[game.turnPlayerId];

  $("hp-round-num").textContent = `${game.currentRound} / ${game.totalRounds}`;
  $("hp-p1-avatar").src = getSafeAvatar(p1.avatarUrl);
  $("hp-p1-name").textContent = p1.name;
  $("hp-p1-wins").textContent = p1.score || 0;
  $("hp-p2-avatar").src = getSafeAvatar(p2.avatarUrl);
  $("hp-p2-name").textContent = p2.name;
  $("hp-p2-wins").textContent = p2.score || 0;

  $("hp-letter").textContent = game.letter;
  $("hp-topic").textContent = game.topic;
  $("hp-bomb-card").classList.toggle("my-turn", isMyTurn);
  $("hp-turn-status").textContent = isMyTurn
    ? "SUA VEZ! RESPONDA RAPIDO!"
    : `VEZ DE ${turnPlayer ? turnPlayer.name.toUpperCase() : "OPONENTE"}`;
  $("hp-last-play").textContent = game.lastPlayText || "Responda e passe a batata!";

  $("hp-word-input").disabled = !isMyTurn;
  $("btn-hp-pass").disabled = !isMyTurn;

  const used = Array.isArray(game.usedWords) ? game.usedWords : [];
  $("hp-used-words").innerHTML = used
    .map((w) => `<span class="topic-chip">${escapeHtml(w)}</span>`)
    .join("");
}

$("btn-hp-pass").addEventListener("click", async () => {
  const input = $("hp-word-input");
  const word = input.value.trim();

  if (state.botGame && state.botGame.mode === "hotpotato") {
    handleBotHotPotatoPlayerPass(word);
    return;
  }

  if (!state.room) return;
  try {
    await passHotPotatoWord(state.room, state.profile.id, state.profile.name, word);
    input.value = "";
  } catch (err) {
    showToast(err.message, true);
  }
});

$("hp-word-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("btn-hp-pass").click();
});

/* ---- TIMERS MULTIPLAYER ---- */
function tickMultiplayerTimers() {
  const room = state.room;
  if (!room || !room.game || room.status !== "playing") return;
  const game = room.game;

  if (game.mode === "classic") {
    const dur = Number(game.roundDurationSec) || 60;
    const elapsed = (Date.now() - (game.roundStartedAt || Date.now())) / 1000;
    const remaining = Math.max(0, dur - elapsed);
    $("classic-timer-seconds").textContent = `${Math.ceil(remaining)}s`;
    $("classic-timer-bar").style.width = `${(remaining / dur) * 100}%`;

    if (remaining <= 0 && room.hostId === state.profile.id) {
      const topics = room.topics || DEFAULT_TOPICS;
      submitClassicAnswers(room.id, state.profile.id, game.currentRound, collectCurrentClassicInputs(topics));
      triggerClassicStop(room.id, "TEMPO ESGOTADO");
    }
  } else if (game.mode === "hotpotato") {
    const dur = Number(game.turnDurationSec) || 15;
    const elapsed = (Date.now() - (game.turnStartedAt || Date.now())) / 1000;
    const remaining = Math.max(0, dur - elapsed);
    $("hp-timer-text").textContent = `${remaining.toFixed(1)}s`;
    $("hp-timer-bar").style.width = `${(remaining / dur) * 100}%`;

    if (remaining <= 0 && room.hostId === state.profile.id) {
      handleHotPotatoTimeout(room);
    }
  }
}

/* ---- PODIO MULTIPLAYER ---- */
function renderPodiumUI(sortedPlayers, isBotMatch) {
  showScreen("screen-podium", "PODIO FINAL");

  const medals = ["1º LUGAR", "2º LUGAR", "3º LUGAR"];
  $("podium-top3").innerHTML = sortedPlayers
    .slice(0, 3)
    .map(
      (p, i) => `
      <div class="podium-card ${i === 0 ? "first" : ""}">
        <span class="pill-badge yellow">${medals[i]}</span>
        <img src="${escapeHtml(p.id === "bot" ? BOT_AVATAR : getSafeAvatar(p.avatarUrl))}" class="avatar-md" alt="" />
        <div class="lobby-player-name">${escapeHtml(p.name)}</div>
        <strong class="score-yellow">${p.score || 0} PTS</strong>
      </div>
    `
    )
    .join("");

  $("podium-full-list").innerHTML = sortedPlayers
    .map(
      (p, i) => `
      <div class="rank-row">
        <div class="rank-left">
          <div class="rank-pos">${i + 1}</div>
          <img src="${escapeHtml(p.id === "bot" ? BOT_AVATAR : getSafeAvatar(p.avatarUrl))}" class="avatar-sm" alt="" />
          <div class="rank-name">${escapeHtml(p.name)}</div>
        </div>
        <div class="rank-metric">${p.score || 0} PTS</div>
      </div>
    `
    )
    .join("");

  $("btn-podium-back-lobby").textContent = isBotMatch ? "JOGAR NOVAMENTE" : "VOLTAR AO LOBBY";
}

function renderPodiumMP(room) {
  const players = Object.values(room.players || {}).sort((a, b) => (b.score || 0) - (a.score || 0));
  renderPodiumUI(players, false);

  const finishedMarker = room.game.finishedAt || room.game.matchStartedAt;
  if (state.mpRecordedMatchAt !== finishedMarker) {
    state.mpRecordedMatchAt = finishedMarker;
    const topScore = players[0]?.score || 0;
    const me = room.players[state.profile.id];
    const won = Boolean(me && (me.score || 0) === topScore && topScore > 0);
    const durationSec = ((room.game.finishedAt || Date.now()) - (room.game.matchStartedAt || Date.now())) / 1000;
    recordMatchStats(state.profile, { won, durationSec }).catch(() => {});
  }
}

$("btn-podium-back-lobby").addEventListener("click", async () => {
  if (state.botGame) {
    clearBotTimers();
    state.botGame = null;
    showScreen("screen-bot-setup", "CONTRA BOT");
    return;
  }
  if (!state.roomId) return;
  if (state.room && state.room.hostId === state.profile.id) {
    await resetRoomToLobby(state.roomId);
  } else {
    showToast("Aguarde o host voltar a sala para o lobby.");
  }
});

$("btn-podium-exit-menu").addEventListener("click", async () => {
  clearBotTimers();
  state.botGame = null;
  await exitRoomSubscription(true);
  showScreen("screen-menu");
});

/* ==================== MODO CONTRA BOT ==================== */
function clearBotTimers() {
  state.botTimers.forEach((id) => {
    clearInterval(id);
    clearTimeout(id);
  });
  state.botTimers = [];
}

$("bot-mode-select").addEventListener("change", (e) => {
  const isHP = e.target.value === "hotpotato";
  $("bot-rounds-wrap").classList.toggle("hidden", isHP);
  $("bot-time-wrap").classList.toggle("hidden", isHP);
  $("bot-topics-manager").classList.toggle("hidden", isHP);
});

$("btn-start-bot-game").addEventListener("click", () => {
  clearBotTimers();
  const mode = $("bot-mode-select").value;
  const difficulty = $("bot-difficulty").value;

  if (mode === "hotpotato") {
    startBotHotPotato(difficulty);
  } else {
    startBotClassic({
      difficulty,
      totalRounds: Math.min(10, Math.max(1, Number($("bot-rounds").value) || 3)),
      roundDurationSec: Number($("bot-round-time").value) || 60,
      topics: [...state.botTopics]
    });
  }
});

function pickRandomLetter(used = []) {
  const avail = ALPHABET.filter((l) => !used.includes(l));
  const pool = avail.length > 0 ? avail : ALPHABET;
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ---- STOP CLASSICO CONTRA BOT ---- */
function startBotClassic({ difficulty, totalRounds, roundDurationSec, topics }) {
  state.botGame = {
    mode: "classic",
    difficulty,
    totalRounds,
    roundDurationSec,
    topics,
    currentRound: 1,
    usedLetters: [],
    playerScore: 0,
    botScore: 0,
    startedAt: Date.now(),
    botAnswers: {},
    playerAnswers: {},
    votes: {},
    reviewTopicIndex: 0
  };
  beginBotClassicRound();
}

function beginBotClassicRound() {
  clearBotTimers();
  const g = state.botGame;
  const letter = pickRandomLetter(g.usedLetters);
  g.letter = letter;
  g.usedLetters.push(letter);
  g.roundStartedAt = Date.now();
  g.botAnswers = {};
  g.playerAnswers = {};
  g.votes = {};
  g.reviewTopicIndex = 0;

  showScreen("screen-game-classic", "STOP vs BOT");
  $("classic-round-label").textContent = `${g.currentRound} / ${g.totalRounds}`;
  $("classic-letter-display").textContent = letter;
  $("classic-my-score").textContent = `${g.playerScore} PTS`;
  buildClassicInputsGrid(g.topics, letter);

  // Bot preenche suas respostas aos poucos
  const speedMap = { easy: 4500, medium: 2400, hard: 1300 };
  const perWordMs = speedMap[g.difficulty] || 2400;
  let botStep = 0;

  const botInterval = setInterval(() => {
    if (!state.botGame || state.currentScreen !== "screen-game-classic") {
      clearInterval(botInterval);
      return;
    }
    if (botStep < g.topics.length) {
      const skipChance = g.difficulty === "easy" ? 0.25 : g.difficulty === "medium" ? 0.1 : 0;
      g.botAnswers[botStep] =
        Math.random() < skipChance ? "" : getBotWord(g.topics[botStep], g.letter, Object.values(g.botAnswers));
      botStep++;
    } else {
      clearInterval(botInterval);
      triggerBotClassicStop("BOT");
    }
  }, perWordMs);

  const timerInterval = setInterval(() => {
    if (!state.botGame || state.currentScreen !== "screen-game-classic") {
      clearInterval(timerInterval);
      return;
    }
    const elapsed = (Date.now() - g.roundStartedAt) / 1000;
    const rem = Math.max(0, g.roundDurationSec - elapsed);
    $("classic-timer-seconds").textContent = `${Math.ceil(rem)}s`;
    $("classic-timer-bar").style.width = `${(rem / g.roundDurationSec) * 100}%`;
    if (rem <= 0) {
      clearInterval(timerInterval);
      triggerBotClassicStop("TEMPO ESGOTADO");
    }
  }, 150);

  state.botTimers.push(botInterval, timerInterval);
}

function triggerBotClassicStop(who) {
  clearBotTimers();
  const g = state.botGame;
  if (!g) return;
  g.playerAnswers = collectCurrentClassicInputs(g.topics);
  showStopPop(`${who} DEU STOP!`);
  renderBotReviewScreen();
}

function renderBotReviewScreen() {
  showScreen("screen-review", "REVISAO vs BOT");
  const g = state.botGame;
  const idx = g.reviewTopicIndex;
  const topicName = g.topics[idx];

  $("review-topic-title").textContent = `Topico: ${topicName}`;
  $("review-letter").textContent = g.letter;
  $("review-my-score").textContent = `${g.playerScore} PTS`;
  $("review-topic-counter").textContent = `Topico ${idx + 1} de ${g.topics.length}`;
  $("review-progress-bar").style.width = `${Math.round(((idx + 1) / g.topics.length) * 100)}%`;
  $("btn-host-force-next").classList.add("hidden");
  $("btn-review-continue").disabled = false;
  $("btn-review-continue").textContent = "CONTINUAR";

  if (!g.votes[idx]) g.votes[idx] = {};

  const participants = [
    { id: "player", name: state.profile.name, avatar: getSafeAvatar(state.profile.avatarUrl), word: g.playerAnswers[idx] || "" },
    { id: "bot", name: "StopBot", avatar: BOT_AVATAR, word: g.botAnswers[idx] || "" }
  ];

  const grid = $("review-answers-grid");
  grid.innerHTML = "";
  participants.forEach((p) => {
    const hasWord = p.word.trim().length > 0;
    const voteVal = g.votes[idx][p.id];
    const card = document.createElement("div");
    let cls = "";
    let lbl = "Clique para aprovar";
    if (!hasWord) {
      cls = "disabled";
      lbl = "Em branco (0 PTS)";
    } else if (voteVal === true) {
      cls = "approved";
      lbl = "APROVADA (+5 PTS)";
    } else if (voteVal === false) {
      cls = "rejected";
      lbl = "NAO APROVADA";
    }

    card.className = `review-card ${cls}`;
    card.innerHTML = `
      <div class="review-card-player">
        <img src="${escapeHtml(p.avatar)}" class="avatar-xs" alt="" />
        <span>${escapeHtml(p.name)}</span>
      </div>
      <div class="review-card-word">${hasWord ? escapeHtml(p.word) : "—"}</div>
      <div class="review-card-status">${lbl}</div>
    `;
    if (hasWord) {
      card.addEventListener("click", () => {
        g.votes[idx][p.id] = g.votes[idx][p.id] !== true;
        renderBotReviewScreen();
      });
    }
    grid.appendChild(card);
  });

  $("review-continue-status").textContent = "Aprove as palavras validas e clique em CONTINUAR";
}

function advanceBotClassicReview() {
  const g = state.botGame;
  const idx = g.reviewTopicIndex;
  const v = g.votes[idx] || {};
  if (v.player === true && (g.playerAnswers[idx] || "").trim()) g.playerScore += 5;
  if (v.bot === true && (g.botAnswers[idx] || "").trim()) g.botScore += 5;

  if (idx + 1 < g.topics.length) {
    g.reviewTopicIndex++;
    renderBotReviewScreen();
    return;
  }

  if (g.currentRound < g.totalRounds) {
    g.currentRound++;
    beginBotClassicRound();
    return;
  }

  const results = [
    { id: state.profile.id, name: state.profile.name, avatarUrl: state.profile.avatarUrl, score: g.playerScore },
    { id: "bot", name: "StopBot", avatarUrl: BOT_AVATAR, score: g.botScore }
  ].sort((a, b) => b.score - a.score);

  const durationSec = (Date.now() - g.startedAt) / 1000;
  recordMatchStats(state.profile, { won: g.playerScore >= g.botScore && g.playerScore > 0, durationSec }).catch(() => {});
  renderPodiumUI(results, true);
}

/* ---- BATATA QUENTE CONTRA BOT ---- */
function startBotHotPotato(difficulty) {
  state.botGame = {
    mode: "hotpotato",
    difficulty,
    currentRound: 1,
    totalRounds: 3,
    playerWins: 0,
    botWins: 0,
    turn: "player",
    turnStartedAt: Date.now(),
    turnDurationSec: 15,
    startedAt: Date.now(),
    letter: pickRandomLetter(),
    topic: DEFAULT_TOPICS[Math.floor(Math.random() * DEFAULT_TOPICS.length)],
    usedWords: [],
    lastPlayText: "A batata comecou! Responda e passe para o Bot!"
  };
  runBotHotPotatoLoop();
}

function renderBotHotPotatoUI() {
  const g = state.botGame;
  showScreen("screen-hotpotato", "BATATA QUENTE vs BOT");
  const isMyTurn = g.turn === "player";

  $("hp-round-num").textContent = `${g.currentRound} / 3`;
  $("hp-p1-avatar").src = getSafeAvatar(state.profile.avatarUrl);
  $("hp-p1-name").textContent = state.profile.name;
  $("hp-p1-wins").textContent = g.playerWins;
  $("hp-p2-avatar").src = BOT_AVATAR;
  $("hp-p2-name").textContent = "StopBot";
  $("hp-p2-wins").textContent = g.botWins;

  $("hp-letter").textContent = g.letter;
  $("hp-topic").textContent = g.topic;
  $("hp-bomb-card").classList.toggle("my-turn", isMyTurn);
  $("hp-turn-status").textContent = isMyTurn ? "SUA VEZ! PASSE A BATATA!" : "BOT PENSANDO...";
  $("hp-last-play").textContent = g.lastPlayText;

  $("hp-word-input").disabled = !isMyTurn;
  $("btn-hp-pass").disabled = !isMyTurn;
  $("hp-used-words").innerHTML = g.usedWords.map((w) => `<span class="topic-chip">${escapeHtml(w)}</span>`).join("");
}

function scheduleBotHotPotatoReply() {
  const g = state.botGame;
  const failChance = g.difficulty === "easy" ? 0.35 : g.difficulty === "medium" ? 0.18 : 0.05;
  if (Math.random() < failChance) return; // Bot deixa o tempo estourar

  const delayRange =
    g.difficulty === "easy" ? [4500, 9500] : g.difficulty === "medium" ? [2500, 5200] : [1200, 2600];
  const delay = delayRange[0] + Math.random() * (delayRange[1] - delayRange[0]);

  const t = setTimeout(() => {
    if (!state.botGame || state.botGame.mode !== "hotpotato" || state.botGame.turn !== "bot") return;
    const word = getBotWord(g.topic, g.letter, g.usedWords);
    g.usedWords.push(word);
    g.turn = "player";
    g.turnStartedAt = Date.now();
    g.lastPlayText = `StopBot mandou "${word}" e passou a batata!`;
    renderBotHotPotatoUI();
  }, delay);
  state.botTimers.push(t);
}

function handleBotHotPotatoPlayerPass(rawWord) {
  const g = state.botGame;
  if (g.turn !== "player") return;
  const word = String(rawWord || "").trim();
  if (word.length < 2) {
    showToast("Digite uma palavra valida.", true);
    return;
  }
  const firstChar = word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  if (firstChar !== g.letter) {
    showToast(`A palavra deve comecar com ${g.letter}!`, true);
    return;
  }
  if (g.usedWords.some((w) => w.toLowerCase() === word.toLowerCase())) {
    showToast("Palavra ja usada nesta rodada!", true);
    return;
  }

  $("hp-word-input").value = "";
  g.usedWords.push(word);
  g.turn = "bot";
  g.turnStartedAt = Date.now();
  g.lastPlayText = `Voce mandou "${word}" e passou a batata!`;
  renderBotHotPotatoUI();
  scheduleBotHotPotatoReply();
}

function runBotHotPotatoLoop() {
  clearBotTimers();
  renderBotHotPotatoUI();

  const timer = setInterval(() => {
    const g = state.botGame;
    if (!g || g.mode !== "hotpotato" || state.currentScreen !== "screen-hotpotato") {
      clearInterval(timer);
      return;
    }

    const elapsed = (Date.now() - g.turnStartedAt) / 1000;
    const rem = Math.max(0, g.turnDurationSec - elapsed);
    $("hp-timer-text").textContent = `${rem.toFixed(1)}s`;
    $("hp-timer-bar").style.width = `${(rem / g.turnDurationSec) * 100}%`;

    if (rem <= 0) {
      if (g.turn === "player") {
        g.botWins++;
        g.lastPlayText = "A batata explodiu com voce! Ponto do Bot!";
      } else {
        g.playerWins++;
        g.lastPlayText = "A batata explodiu com o Bot! Ponto seu!";
      }

      if (g.currentRound < 3) {
        g.currentRound++;
        g.letter = pickRandomLetter([g.letter]);
        g.topic = DEFAULT_TOPICS[Math.floor(Math.random() * DEFAULT_TOPICS.length)];
        g.usedWords = [];
        g.turn = g.currentRound % 2 === 1 ? "player" : "bot";
        g.turnStartedAt = Date.now();
        renderBotHotPotatoUI();
        if (g.turn === "bot") scheduleBotHotPotatoReply();
      } else {
        clearBotTimers();
        const results = [
          { id: state.profile.id, name: state.profile.name, avatarUrl: state.profile.avatarUrl, score: g.playerWins },
          { id: "bot", name: "StopBot", avatarUrl: BOT_AVATAR, score: g.botWins }
        ].sort((a, b) => b.score - a.score);
        const durationSec = (Date.now() - g.startedAt) / 1000;
        recordMatchStats(state.profile, { won: g.playerWins > g.botWins, durationSec }).catch(() => {});
        renderPodiumUI(results, true);
      }
    }
  }, 100);

  state.botTimers.push(timer);
}

/* ==================== NAVEGACAO E MODAIS ==================== */
$("btn-menu-edit-profile").addEventListener("click", openMyProfileScreen);
$("btn-top-profile").addEventListener("click", openMyProfileScreen);

$("btn-go-multiplayer").addEventListener("click", () => {
  showScreen("screen-multiplayer", "SALAS MULTIPLAYER");
  startPublicRoomsListener();
});

$("btn-go-create").addEventListener("click", () => {
  renderTopicChips(state.createTopics, "create-topics-list", "create-topics-count");
  showScreen("screen-create", "CRIAR PARTY");
});

$("btn-mp-to-create").addEventListener("click", () => {
  renderTopicChips(state.createTopics, "create-topics-list", "create-topics-count");
  showScreen("screen-create", "CRIAR PARTY");
});

$("btn-go-bot").addEventListener("click", () => {
  renderTopicChips(state.botTopics, "bot-topics-list", "bot-topics-count");
  showScreen("screen-bot-setup", "CONTRA BOT");
});

$("btn-go-ranking").addEventListener("click", () => {
  showScreen("screen-ranking", "RANKING GLOBAL");
  loadAndRenderRanking();
});

$("btn-back-menu").addEventListener("click", async () => {
  clearBotTimers();
  state.botGame = null;
  if (state.roomId) await exitRoomSubscription(true);
  showScreen("screen-menu");
});

$("btn-close-profile-modal").addEventListener("click", () => {
  $("modal-player-profile").classList.add("hidden");
});

$("btn-close-password-modal").addEventListener("click", () => {
  $("modal-password").classList.add("hidden");
  state.pendingPasswordRoom = null;
});

/* ==================== BOOT ==================== */
renderProfileHeader();
syncPlayerProfileToDB(state.profile).catch(() => {});
showScreen("screen-menu");