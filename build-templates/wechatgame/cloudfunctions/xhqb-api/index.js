'use strict';

const cloud = require('wx-server-sdk');
const { createCloudDbStore } = require('./cloudDbStore');
const { dispatch } = require('./engine');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const store = createCloudDbStore(db);

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const action = event && event.action ? String(event.action) : '';
  const payload = event && event.payload ? event.payload : {};

  try {
    return await dispatch(action, payload, {
      openid: OPENID || '',
      store,
    });
  } catch (err) {
    return {
      ok: false,
      serverTime: new Date().toISOString(),
      code: (err && err.code) || 'INTERNAL_ERROR',
      message: (err && err.message) || 'Cloud function error',
    };
  }
};
