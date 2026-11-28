import { db, ref, set, get, update, remove } from "./firebase-config.js";
import { ALPHABET, DEFAULT_TOPICS } from "./bot-data.js";

function pickRandomLetter(usedLetters = []) {
  const available = ALPHABET.filter((l) => !usedLetters.includes(l));
  const pool = available.length > 0 ? available : ALPHABET;
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickRandomTopic(topics = []) {
  const list = topics.length > 0 ? topics : DEFAULT_TOPICS;
  return list[Math.floor(Math.random() * list.length)];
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
      roundStartedAt: Date.now(),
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

export async function triggerClassicStop(roomId, playerName) {
  const snap = await get(ref(db, `rooms/${roomId}`));
  if (!snap.exists()) return;
  const room = snap.val();
  if (room.status !== "playing") return;

  await update(ref(db, `rooms/${roomId}`), {
    status: "reviewing",
    "game/stopTriggeredBy": playerName,
    "game/stopTriggeredAt": Date.now(),
    "game/reviewTopicIndex": 0,
    "game/votes": {},
    "game/readyContinue": {},
    "game/awardedTopics": {}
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

export function isWordApprovedByVotes(word, targetVotesMap) {
  if (!word || !String(word).trim()) return false;
  if (!targetVotesMap) return false;
  const vals = Object.values(targetVotesMap);
  if (vals.length === 0) return false;
  const yesCount = vals.filter((v) => v === true).length;
  const noCount = vals.filter((v) => v === false).length;
  return yesCount > 0 && yesCount >= noCount;
}

export async function advanceClassicReview(room) {
  if (!room || !room.game || room.status !== "reviewing") return;

  const game = room.game;
  const topicIndex = Number(game.reviewTopicIndex) || 0;
  const roundNum = Number(game.currentRound) || 1;
  const topics = room.topics || DEFAULT_TOPICS;
  const awardedTopics = game.awardedTopics || {};

  if (awardedTopics[topicIndex]) return;

  const updates = {};
  updates[`game/awardedTopics/${topicIndex}`] = true;

  const roundAnswers = (game.answers && game.answers[roundNum]) || {};
  const topicVotes = (game.votes && game.votes[topicIndex]) || {};

  for (const pid of Object.keys(room.players || {})) {
    const word = roundAnswers[pid] && roundAnswers[pid][topicIndex] ? roundAnswers[pid][topicIndex] : "";
    if (isWordApprovedByVotes(word, topicVotes[pid])) {
      const currentScore = Number(room.players[pid].score) || 0;
      updates[`players/${pid}/score`] = currentScore + 5;
    }
  }

  if (topicIndex + 1 < topics.length) {
    updates["game/reviewTopicIndex"] = topicIndex + 1;
    updates["game/readyContinue"] = {};
    await update(ref(db, `rooms/${room.id}`), updates);
    return;
  }

  if (roundNum < (game.totalRounds || 5)) {
    const usedLetters = Array.isArray(game.usedLetters) ? game.usedLetters : [];
    const nextLetter = pickRandomLetter(usedLetters);

    updates["status"] = "playing";
    updates["game/currentRound"] = roundNum + 1;
    updates["game/letter"] = nextLetter;
    updates["game/usedLetters"] = [...usedLetters, nextLetter];
    updates["game/roundStartedAt"] = Date.now();
    updates["game/stopTriggeredBy"] = null;
    updates["game/stopTriggeredAt"] = null;
    updates["game/reviewTopicIndex"] = 0;
    updates["game/votes"] = {};
    updates["game/readyContinue"] = {};
    updates["game/awardedTopics"] = {};

    await update(ref(db, `rooms/${room.id}`), updates);
    return;
  }

  updates["status"] = "finished";
  updates["game/finishedAt"] = Date.now();
  await update(ref(db, `rooms/${room.id}`), updates);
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
  if (!room || !room.game || room.status !== "playing") return;
  const game = room.game;
  if (game.roundTransitioning) return;

  const elapsed = Date.now() - (game.turnStartedAt || 0);
  if (elapsed < (game.turnDurationSec || 15) * 1000) return;

  const loserId = game.turnPlayerId;
  const winnerId = loserId === game.p1Id ? game.p2Id : game.p1Id;
  const winner = room.players && room.players[winnerId];
  const currentScore = winner ? Number(winner.score) || 0 : 0;

  const updates = {};
  updates["game/roundTransitioning"] = true;
  if (winner) {
    updates[`players/${winnerId}/score`] = currentScore + 1;
  }

  const currentRound = Number(game.currentRound) || 1;
  if (currentRound < 3) {
    const nextLetter = pickRandomLetter([game.letter]);
    const nextTopic = pickRandomTopic(room.topics);

    updates["game/currentRound"] = currentRound + 1;
    updates["game/letter"] = nextLetter;
    updates["game/topic"] = nextTopic;
    updates["game/usedWords"] = [];
    updates["game/turnPlayerId"] = loserId;
    updates["game/turnStartedAt"] = Date.now();
    updates["game/roundTransitioning"] = false;
    updates["game/lastPlayText"] = `${winner ? winner.name : "Oponente"} venceu a rodada ${currentRound}!`;

    await update(ref(db, `rooms/${room.id}`), updates);
    return;
  }

  updates["status"] = "finished";
  updates["game/finishedAt"] = Date.now();
  updates["game/roundTransitioning"] = false;
  await update(ref(db, `rooms/${room.id}`), updates);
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