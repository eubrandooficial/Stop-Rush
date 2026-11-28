import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  remove,
  push,
  onValue,
  onDisconnect,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAbTo23_Lz26IlA74jMfCQF6ofivnmh180",
  authDomain: "stop-rush-gg.firebaseapp.com",
  databaseURL: "https://stop-rush-gg-default-rtdb.firebaseio.com",
  projectId: "stop-rush-gg",
  storageBucket: "stop-rush-gg.firebasestorage.app",
  messagingSenderId: "687769400864",
  appId: "1:687769400864:web:c3faeb0db64716c137ee45"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

export {
  app,
  db,
  ref,
  set,
  get,
  update,
  remove,
  push,
  onValue,
  onDisconnect,
  runTransaction
};