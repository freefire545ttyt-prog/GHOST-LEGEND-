const { db } = require("./firebase");
const { ref, get } = require("firebase/database");

get(ref(db, "tournaments"))
  .then((snap) => console.log(snap.val()))
  .catch((err) => console.error(err.message));
