'use strict';

function isNotFoundError(err) {
  if (!err) return false;
  const code = err.errCode || err.code;
  const msg = String(err.errMsg || err.message || '');
  return code === -1 || /cannot find document|document\.get:fail|not exist/i.test(msg);
}

function isCollectionMissingError(err) {
  const code = err?.errCode || err?.code;
  const msg = String(err?.errMsg || err?.message || '');
  return code === -502005 || /collection not exists|DATABASE_COLLECTION_NOT_EXIST/i.test(msg);
}

function createCloudDbStore(db) {
  const PLAYERS = 'players';
  const SESSIONS = 'battle_sessions';
  const IDEMP = 'idempotency_logs';

  async function safeGet(tx, collectionName, docId) {
    try {
      const res = await tx.collection(collectionName).doc(docId).get();
      return res && res.data ? res.data : null;
    } catch (err) {
      if (isCollectionMissingError(err)) {
        const e = new Error(`云数据库集合「${collectionName}」尚未创建，请在微信云开发控制台创建 players / battle_sessions / idempotency_logs 三个集合`);
        e.code = 'COLLECTION_MISSING';
        throw e;
      }
      if (isNotFoundError(err)) return null;
      throw err;
    }
  }

  return {
    async runTransaction(fn) {
      return db.runTransaction(async (tx) => {
        const adapter = {
          async getPlayer(openid) {
            return safeGet(tx, PLAYERS, openid);
          },
          async savePlayer(openid, doc) {
            const payload = { ...doc };
            delete payload._id;
            await tx.collection(PLAYERS).doc(openid).set({ data: payload });
          },
          async getSession(sessionId) {
            return safeGet(tx, SESSIONS, sessionId);
          },
          async findSessionByRequestId(openid, requestId) {
            try {
              const res = await tx
                .collection(SESSIONS)
                .where({ openid, requestId })
                .limit(1)
                .get();
              return res && res.data && res.data[0] ? res.data[0] : null;
            } catch (err) {
              if (isCollectionMissingError(err)) {
                const e = new Error('云数据库集合「battle_sessions」尚未创建，请在微信云开发控制台创建');
                e.code = 'COLLECTION_MISSING';
                throw e;
              }
              return null;
            }
          },
          async createSession(session) {
            const payload = { ...session };
            const id = payload._id;
            delete payload._id;
            await tx.collection(SESSIONS).doc(id).set({ data: payload });
          },
          async updateSession(session) {
            const payload = { ...session };
            const id = payload._id;
            delete payload._id;
            await tx.collection(SESSIONS).doc(id).set({ data: payload });
          },
          async getIdempotency(openid, requestId) {
            return safeGet(tx, IDEMP, `${openid}_${requestId}`);
          },
          async saveIdempotency(openid, requestId, action, response) {
            await tx
              .collection(IDEMP)
              .doc(`${openid}_${requestId}`)
              .set({
                data: {
                  openid,
                  requestId,
                  action,
                  response,
                  createdAt: new Date().toISOString(),
                },
              });
          },
        };
        return fn(adapter);
      });
    },
  };
}

module.exports = { createCloudDbStore };
