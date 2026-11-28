import {
  db,
  ref,
  set,
  get,
  update,
  remove,
  push,
  onValue,
  onDisconnect
} from "./firebase-config.js";

function sanitizeId(str) {
  return String(str || "").replace(/[.#$\[\]\/]/g, "_");
}

export async function syncPlayerProfileToDB(profile) {
  const playerRef = ref(db, `players/${sanitizeId(profile.id)}`);
  const snap = await get(playerRef);
  const existing = snap.exists() ? snap.val() : {};

  const payload = {
    id: profile.id,
    name: profile.name,
    avatarUrl: profile.avatarUrl || "",
    gamesPlayed: existing.gamesPlayed || 0,
    wins: existing.wins || 0,
    losses: existing.losses || 0,
    totalDurationSec: existing.totalDurationSec || 0,
    fastestGameSec: existing.fastestGameSec ?? null,
    slowestGameSec: existing.slowestGameSec ?? null,
    avgDurationSec: existing.avgDurationSec || 0,
    updatedAt: Date.now()
  };

  await set(playerRef, payload);
  return payload;
}

export async function recordMatchStats(profile, { won, durationSec }) {
  const cleanDur = Math.max(5, Math.round(durationSec || 30));
  const playerRef = ref(db, `players/${sanitizeId(profile.id)}`);
  const snap = await get(playerRef);
  const cur = snap.exists() ? snap.val() : {};

  const gamesPlayed = (cur.gamesPlayed || 0) + 1;
  const wins = (cur.wins || 0) + (won ? 1 : 0);
  const losses = (cur.losses || 0) + (won ? 0 : 1);
  const totalDurationSec = (cur.totalDurationSec || 0) + cleanDur;
  const fastestGameSec =
    cur.fastestGameSec == null ? cleanDur : Math.min(cur.fastestGameSec, cleanDur);
  const slowestGameSec =
    cur.slowestGameSec == null ? cleanDur : Math.max(cur.slowestGameSec, cleanDur);
  const avgDurationSec = Math.round(totalDurationSec / gamesPlayed);

  const updated = {
    id: profile.id,
    name: profile.name,
    avatarUrl: profile.avatarUrl || "",
    gamesPlayed,
    wins,
    losses,
    totalDurationSec,
    fastestGameSec,
    slowestGameSec,
    avgDurationSec,
    updatedAt: Date.now()
  };

  await set(playerRef, updated);
  return updated;
}

export async function fetchRankingPlayers() {
  const snap = await get(ref(db, "players"));
  if (!snap.exists()) return [];
  return Object.values(snap.val());
}

export async function fetchPlayerById(playerId) {
  const snap = await get(ref(db, `players/${sanitizeId(playerId)}`));
  return snap.exists() ? snap.val() : null;
}

export function subscribePublicRooms(callback) {
  const roomsRef = ref(db, "rooms");
  return onValue(roomsRef, (snap) => {
    if (!snap.exists()) {
      callback([]);
      return;
    }
    const all = Object.values(snap.val());
    const now = Date.now();
    const publicRooms = all.filter((r) => {
      const playerCount = r.players ? Object.keys(r.players).length : 0;
      return r.isPublic && playerCount > 0 && now - (r.createdAt || 0) < 1000 * 60 * 60 * 8;
    });
    publicRooms.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(publicRooms);
  });
}

export async function createPartyRoom(config, profile) {
  const roomId = "sala_" + Math.random().toString(36).slice(2, 7);
  const isHotPotato = config.mode === "hotpotato";

  const maxPlayers = isHotPotato ? 2 : Math.min(30, Math.max(2, Number(config.maxPlayers) || 10));
  const minPlayers = isHotPotato
    ? 2
    : Math.min(maxPlayers, Math.max(2, Number(config.minPlayers) || 2));
  const totalRounds = isHotPotato ? 3 : Math.min(10, Math.max(1, Number(config.totalRounds) || 5));

  const roomData = {
    id: roomId,
    name: (config.name || "Party Stop Rush").trim(),
    mode: isHotPotato ? "hotpotato" : "classic",
    hostId: profile.id,
    isPublic: Boolean(config.isPublic),
    password: config.isPublic ? "" : String(config.password || ""),
    maxPlayers,
    minPlayers,
    totalRounds,
    roundTimeSec: Number(config.roundTimeSec) || 60,
    allowTextChat: Boolean(config.allowTextChat),
    topics: config.topics && config.topics.length ? config.topics : ["Nome", "Animal", "CEP"],
    status: "waiting",
    createdAt: Date.now(),
    players: {
      [profile.id]: {
        id: profile.id,
        name: profile.name,
        avatarUrl: profile.avatarUrl || "",
        score: 0,
        joinedAt: Date.now()
      }
    }
  };

  await set(ref(db, `rooms/${roomId}`), roomData);

  const myPlayerRef = ref(db, `rooms/${roomId}/players/${profile.id}`);
  onDisconnect(myPlayerRef).remove();

  return roomData;
}

export async function getRoomSnapshot(roomId) {
  const snap = await get(ref(db, `rooms/${sanitizeId(roomId)}`));
  return snap.exists() ? snap.val() : null;
}

export async function joinPartyRoom(roomId, profile, passwordAttempt = "") {
  const cleanRoomId = sanitizeId(roomId).trim();
  const roomSnap = await get(ref(db, `rooms/${cleanRoomId}`));
  if (!roomSnap.exists()) {
    throw new Error("Sala nao encontrada ou encerrada.");
  }

  const room = roomSnap.val();
  const playersMap = room.players || {};
  const currentCount = Object.keys(playersMap).length;
  const alreadyIn = Boolean(playersMap[profile.id]);

  if (!alreadyIn && currentCount >= room.maxPlayers) {
    throw new Error("Sala lotada! Nao e possivel entrar.");
  }

  if (!alreadyIn && !room.isPublic && room.password && room.password !== passwordAttempt) {
    throw new Error("Senha incorreta!");
  }

  if (!alreadyIn && room.status !== "waiting") {
    throw new Error("A partida nesta sala ja comecou.");
  }

  const myPlayerRef = ref(db, `rooms/${cleanRoomId}/players/${profile.id}`);
  await set(myPlayerRef, {
    id: profile.id,
    name: profile.name,
    avatarUrl: profile.avatarUrl || "",
    score: alreadyIn ? playersMap[profile.id].score || 0 : 0,
    joinedAt: Date.now()
  });

  onDisconnect(myPlayerRef).remove();
  return cleanRoomId;
}

export async function leavePartyRoom(roomId, profileId) {
  if (!roomId || !profileId) return;
  const roomRef = ref(db, `rooms/${roomId}`);
  const snap = await get(roomRef);
  if (!snap.exists()) return;

  const room = snap.val();
  const myRef = ref(db, `rooms/${roomId}/players/${profileId}`);
  await remove(myRef);

  const remaining = Object.values(room.players || {}).filter((p) => p.id !== profileId);
  if (remaining.length === 0) {
    await remove(roomRef);
  } else if (room.hostId === profileId) {
    remaining.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    await update(roomRef, { hostId: remaining[0].id });
  }
}

export function subscribeToRoom(roomId, callback) {
  const roomRef = ref(db, `rooms/${roomId}`);
  return onValue(roomRef, (snap) => {
    callback(snap.exists() ? snap.val() : null);
  });
}

export async function sendChatMessage(roomId, profile, { type, content, allowTextChat }) {
  if (type === "text" && !allowTextChat) {
    throw new Error("Chat de texto desativado pelo host.");
  }
  const chatRef = ref(db, `rooms/${roomId}/chat`);
  const newMsgRef = push(chatRef);
  await set(newMsgRef, {
    id: newMsgRef.key,
    senderId: profile.id,
    senderName: profile.name,
    senderAvatar: profile.avatarUrl || "",
    type, // "text" | "emoji"
    content,
    timestamp: Date.now()
  });
}