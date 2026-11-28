import { db, ref, set, get, update, remove, runTransaction } from "./firebase-config.js";
import { ALPHABET, DEFAULT_TOPICS } from "./bot-data.js";

const ROULETTE_GRACE_MS = 2800;

function pickRandomLetter(usedLetters = []) {
  const available = ALPHABET.filter((l) => !usedLetters.includes(l));
  const pool = available.length > 0 ? available : ALPHABET;
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickRandomTopic(topics = []) {
  const list = topics.length > 0 ? topics : DEFAULT_TOPICS;
  return list[Math.floor(Math.random() * list.length)];
}

export function normalizeAnswerWord(word) {
  return String(word || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function isWordApprovedByVotes(word, targetVotesMap) {
  if (!word || !String(word).trim()) return false;
  if (!targetVotesMap) return false;
  const vals = Object.values(targetVotesMap);
  if (vals.length === 0) return false;
  const yesCount = vals.filter((v) => v === true).length;
  const noCount = vals.filter((v) => v === false).length;
  return yesCount > 0 && yesCount >= noCount;
}

export function calculateTopicPointsMap(playerIds, roundAnswers, topicIndex, topicVotes) {
  const normalizedByPlayer = {};
  const counts = {};

  for (const pid of playerIds) {
    const word = roundAnswers?.[pid]?.[topicIndex] || "";
    if (isWordApprovedByVotes(word, topicVotes?.[pid])) {
      const norm = normalizeAnswerWord(word);
      normalizedByPlayer[pid] = norm;
      counts[norm] = (counts[norm] || 0) + 1;
    }
  }

  const points = {};
  for (const pid of playerIds) {
    const norm = normalizedByPlayer[pid];
    if (!norm) {
      points[pid] = 0;
    } else {
      points[pid] = counts[norm] > 1 ? 5 : 10;
    }
  }
  return points;
}

export async function startMultiplayerMatch(room) {
  const players = Object.values(room.players || {}).sort(
    (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
  );

  if (players.length < (room.minPlayers || 2)) {
    throw new Error(`Minimo de ${room.minPlayers || 2} jogadores para iniciar.`);
  }

  const resetPlayers = {};
  for (const p of players) {
    resetPlayers[p.id] = {
      ...p,
      score: 0
    };
  }

  if (room.mode === "hotpotato") {
    if (players.length !== 2) {
      throw new Error("Batata Quente precisa de exatamente 2 jogadores (1v1).");
    }
    const letter = pickRandomLetter();
    const topic = pickRandomTopic(room.topics);

    await update(ref(db, `rooms/${room.id}`), {
      status: "playing",
      players: resetPlayers,
      game: {
        mode: "hotpotato",
        matchStartedAt: Date.now(),
        currentRound: 1,
        totalRounds: 3,
        p1Id: players[0].id,
        p2Id: players[1].id,
        turnPlayerId: players[0].id,
        turnStartedAt: Date.now(),
        turnDurationSec: 15,
        letter,
        topic,
        usedWords: [],
        lastPlayText: "A batata comecou! Responda e passe!",
        roundTransitioning: false
      }
    });
    return;
  }

  const firstLetter = pickRandomLetter();
  await update(ref(db, `rooms/${room.id}`), {
    status: "playing",
    players: resetPlayers,
    game: {
      mode: "classic",
      matchStartedAt: Date.now(),
      currentRound: 1,
      totalRounds: Math.min(10, Math.max(1, Number(room.totalRounds) || 5)),
      letter: firstLetter,
      usedLetters: [firstLetter],
      roundStartedAt: Date.now() + ROULETTE_GRACE_MS,
      roundDurationSec: Number(room.roundTimeSec) || 60,
      stopTriggeredBy: null,
      stopTriggeredAt: null,
      answers: {},
      reviewTopicIndex: 0,
      votes: {},
      readyContinue: {},
      awardedTopics: {}
    }
  });
}

export async function submitClassicAnswers(roomId, playerId, roundNum, answersMap) {
  if (!roomId || !playerId) return;
  await set(ref(db, `rooms/${roomId}/game/answers/${roundNum}/${playerId}`), answersMap);
}

export async function triggerClassicStop(roomId, playerName, expectedRound = null) {
  const roomRef = ref(db, `rooms/${roomId}`);
  await get(roomRef);

  await runTransaction(roomRef, (current) => {
    if (!current) return undefined;
    if (current.status !== "playing" || !current.game) return undefined;
    if (expectedRound !== null && Number(current.game.currentRound) !== Number(expectedRound)) {
      return undefined;
    }

    current.status = "reviewing";
    current.game.stopTriggeredBy = playerName;
    current.game.stopTriggeredAt = Date.now();
    current.game.reviewTopicIndex = 0;
    current.game.votes = {};
    current.game.readyContinue = {};
    current.game.awardedTopics = {};
    return current;
  });
}

export async function castReviewVote(roomId, topicIndex, targetPlayerId, voterId, approved) {
  await set(
    ref(db, `rooms/${roomId}/game/votes/${topicIndex}/${targetPlayerId}/${voterId}`),
    Boolean(approved)
  );
}

export async function markReviewContinue(roomId, playerId) {
  await set(ref(db, `rooms/${roomId}/game/readyContinue/${playerId}`), true);
}

export async function advanceClassicReview(room, expectedTopicIndex = null) {
  if (!room || !room.id) return;
  const roomRef = ref(db, `rooms/${room.id}`);
  await get(roomRef);

  await runTransaction(roomRef, (current) => {
    if (!current || current.status !== "reviewing" || !current.game) return undefined;

    const game = current.game;
    const topicIndex = Number(game.reviewTopicIndex) || 0;
    if (expectedTopicIndex !== null && topicIndex !== Number(expectedTopicIndex)) {
      return undefined;
    }

    const awardedTopics = game.awardedTopics || {};
    if (awardedTopics[topicIndex]) return undefined;

    const roundNum = Number(game.currentRound) || 1;
    const topics = current.topics || DEFAULT_TOPICS;
    const roundAnswers = (game.answers && game.answers[roundNum]) || {};
    const topicVotes = (game.votes && game.votes[topicIndex]) || {};
    const playerIds = Object.keys(current.players || {});

    const earnedMap = calculateTopicPointsMap(playerIds, roundAnswers, topicIndex, topicVotes);
    for (const pid of playerIds) {
      if (earnedMap[pid] > 0 && current.players[pid]) {
        current.players[pid].score = (Number(current.players[pid].score) || 0) + earnedMap[pid];
      }
    }

    if (!game.awardedTopics) game.awardedTopics = {};
    game.awardedTopics[topicIndex] = true;

    if (topicIndex + 1 < topics.length) {
      game.reviewTopicIndex = topicIndex + 1;
      game.readyContinue = {};
      return current;
    }

    if (roundNum < (game.totalRounds || 5)) {
      const usedLetters = Array.isArray(game.usedLetters) ? game.usedLetters : [];
      const nextLetter = pickRandomLetter(usedLetters);

      current.status = "playing";
      game.currentRound = roundNum + 1;
      game.letter = nextLetter;
      game.usedLetters = [...usedLetters, nextLetter];
      game.roundStartedAt = Date.now() + ROULETTE_GRACE_MS;
      game.stopTriggeredBy = null;
      game.stopTriggeredAt = null;
      game.reviewTopicIndex = 0;
      game.votes = {};
      game.readyContinue = {};
      game.awardedTopics = {};
      return current;
    }

    current.status = "finished";
    game.finishedAt = Date.now();
    return current;
  });
}

export async function passHotPotatoWord(room, playerId, playerName, rawWord) {
  if (!room || !room.game || room.status !== "playing") return;
  const game = room.game;

  if (game.turnPlayerId !== playerId) {
    throw new Error("Ainda nao e a sua vez!");
  }

  const word = String(rawWord || "").trim();
  if (word.length < 2) {
    throw new Error("Digite uma palavra valida.");
  }

  const firstChar = word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .charAt(0)
    .toUpperCase();
  if (firstChar !== String(game.letter).toUpperCase()) {
    throw new Error(`A palavra precisa comecar com a letra ${game.letter}!`);
  }

  const usedWords = Array.isArray(game.usedWords) ? game.usedWords : [];
  if (usedWords.some((w) => w.toLowerCase() === word.toLowerCase())) {
    throw new Error("Essa palavra ja foi usada nesta rodada!");
  }

  const nextPlayerId = game.turnPlayerId === game.p1Id ? game.p2Id : game.p1Id;

  await update(ref(db, `rooms/${room.id}/game`), {
    turnPlayerId: nextPlayerId,
    turnStartedAt: Date.now(),
    usedWords: [...usedWords, word],
    lastPlayText: `${playerName} mandou "${word}" e passou a batata!`
  });
}

export async function handleHotPotatoTimeout(room) {
  if (!room || !room.id) return;
  const roomRef = ref(db, `rooms/${room.id}`);
  await get(roomRef);

  await runTransaction(roomRef, (current) => {
    if (!current || current.status !== "playing" || !current.game) return undefined;
    const game = current.game;
    if (game.roundTransitioning) return undefined;

    const elapsed = Date.now() - (game.turnStartedAt || 0);
    if (elapsed < (game.turnDurationSec || 15) * 1000) return undefined;

    const loserId = game.turnPlayerId;
    const winnerId = loserId === game.p1Id ? game.p2Id : game.p1Id;
    const winner = current.players && current.players[winnerId];
    if (winner) {
      winner.score = (Number(winner.score) || 0) + 1;
    }

    const currentRound = Number(game.currentRound) || 1;
    if (currentRound < 3) {
      const nextLetter = pickRandomLetter([game.letter]);
      const nextTopic = pickRandomTopic(current.topics);

      game.currentRound = currentRound + 1;
      game.letter = nextLetter;
      game.topic = nextTopic;
      game.usedWords = [];
      game.turnPlayerId = loserId;
      game.turnStartedAt = Date.now();
      game.roundTransitioning = false;
      game.lastPlayText = `${winner ? winner.name : "Oponente"} venceu a rodada ${currentRound}!`;
      return current;
    }

    current.status = "finished";
    game.finishedAt = Date.now();
    game.roundTransitioning = false;
    return current;
  });
}

export async function resetRoomToLobby(roomId) {
  const snap = await get(ref(db, `rooms/${roomId}`));
  if (!snap.exists()) return;
  const room = snap.val();

  const updates = {
    status: "waiting"
  };
  for (const pid of Object.keys(room.players || {})) {
    updates[`players/${pid}/score`] = 0;
  }

  await update(ref(db, `rooms/${roomId}`), updates);
  await remove(ref(db, `rooms/${roomId}/game`));
}