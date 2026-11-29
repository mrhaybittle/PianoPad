// js/firebaseRoomClient.js
// Optional Firebase Realtime Database wiring for 2P Linked Room Codes ("pianopad_tournaments/{code}/rugby").
// Replace FIREBASE_CONFIG with your own Firebase Realtime Database project config to enable cross-device 2P linking.

const FIREBASE_CONFIG = null;
// Example:
// const FIREBASE_CONFIG = {
//   apiKey: "YOUR_API_KEY",
//   authDomain: "YOUR_PROJECT.firebaseapp.com",
//   databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
//   projectId: "YOUR_PROJECT",
//   storageBucket: "YOUR_PROJECT.appspot.com",
//   messagingSenderId: "YOUR_SENDER_ID",
//   appId: "YOUR_APP_ID"
// };

export async function initFirebaseRoomBridge() {
  if (!FIREBASE_CONFIG || !FIREBASE_CONFIG.databaseURL) return false;
  if (window.firebaseDb && window.firebaseRef && window.firebaseSet) return true;

  try {
    const [{ initializeApp }, dbMod] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js')
    ]);

    const app = initializeApp(FIREBASE_CONFIG);
    const db = dbMod.getDatabase(app);

    window.firebaseDb = db;
    window.firebaseRef = (database, path) => dbMod.ref(database, path);
    window.firebaseSet = (reference, value) => dbMod.set(reference, value);
    window.firebaseUpdate = (reference, patch) => dbMod.update(reference, patch);
    window.firebaseGet = (reference) => dbMod.get(reference);
    window.firebaseOnValue = (reference, cb, errCb) => dbMod.onValue(reference, cb, errCb);
    window.firebaseOnDisconnect = (reference) => dbMod.onDisconnect(reference);
    return true;
  } catch (err) {
    console.warn('[Scrum and Bass] Optional Firebase init skipped:', err);
    return false;
  }
}
