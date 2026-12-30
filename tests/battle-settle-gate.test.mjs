import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BattleSettleGate } from '../assets/scripts/core/BattleSettleGate.ts';

describe('BattleSettleGate', () => {
    it('serializes concurrent settle tasks in enqueue order', async () => {
        const gate = new BattleSettleGate();
        const order = [];
        const releases = [];

        const makeTask = (tag) => () => new Promise((resolve) => {
            order.push(`${tag}:start`);
            releases.push(() => {
                order.push(`${tag}:end`);
                resolve();
            });
        });

        const p1 = gate.enqueue(makeTask('finish_1'));
        const p2 = gate.enqueue(makeTask('start_2'));
        assert.equal(gate.hasPending, true);
        assert.deepEqual(order, ['finish_1:start']);

        releases.shift()();
        await new Promise((resolve) => setImmediate(resolve));
        assert.deepEqual(order.slice(), ['finish_1:start', 'finish_1:end', 'start_2:start']);

        releases.shift()();
        await Promise.all([p1, p2]);
        assert.deepEqual(order.slice(), ['finish_1:start', 'finish_1:end', 'start_2:start', 'start_2:end']);
        assert.equal(gate.hasPending, false);
    });

    it('does not block later settles or waitPending when a settle fails', async () => {
        const gate = new BattleSettleGate();
        const seen = [];

        const pFail = gate.enqueue(async () => {
            seen.push('fail');
            throw new Error('CLOUD_CALL_FAILED');
        });
        const pNext = gate.enqueue(async () => {
            seen.push('next');
        });

        await assert.rejects(pFail, /CLOUD_CALL_FAILED/);
        await gate.waitPending();
        await pNext;
        assert.deepEqual(seen, ['fail', 'next']);
        assert.equal(gate.hasPending, false);
    });

    it('waitPending resolves only after the in-flight settle finishes', async () => {
        const gate = new BattleSettleGate();
        let settled = false;
        let release = null;
        const p = gate.enqueue(() => new Promise((resolve) => {
            release = () => {
                settled = true;
                resolve();
            };
        }));

        let waitDone = false;
        const wait = gate.waitPending().then(() => { waitDone = true; });
        await Promise.resolve();
        assert.equal(waitDone, false);
        assert.equal(settled, false);

        release();
        await Promise.all([p, wait]);
        assert.equal(waitDone, true);
        assert.equal(settled, true);
    });

    it('orders optimistic start1 -> finish1 -> start2 strictly without deadlock', async () => {
        const gate = new BattleSettleGate();
        const events = [];
        let releaseStart1;

        const start1Promise = new Promise((resolve) => {
            events.push('start1:req');
            releaseStart1 = () => {
                events.push('start1:ok');
                resolve('bs_1');
            };
        });

        // 玩家在 start1 未返回前立刻退出，finish1 进 gate 等待 start1 解析后再上报
        const finish1Task = gate.enqueue(async () => {
            const sid = await start1Promise;
            events.push(`finish1:${sid}`);
        });

        // 紧接着立即重开，start2 需等待 gate.waitPending() 完毕再发请求
        const start2Task = (async () => {
            await gate.waitPending();
            events.push('start2:req');
        })();

        await Promise.resolve();
        assert.deepEqual(events, ['start1:req']);

        releaseStart1();
        await Promise.all([finish1Task, start2Task]);
        assert.deepEqual(events, ['start1:req', 'start1:ok', 'finish1:bs_1', 'start2:req']);
        assert.equal(gate.hasPending, false);
    });
});
