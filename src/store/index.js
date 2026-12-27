// Both stores expose the same methods. Each driver is loaded only when it is used.
async function createStore({ mongoUri, dbPath }) {
  if (mongoUri) return require('./mongo').createMongoStore(mongoUri);
  return require('./sqlite').createSqliteStore(dbPath);
}

module.exports = { createStore };
