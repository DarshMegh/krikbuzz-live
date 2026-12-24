import test from 'node:test';
import assert from 'node:assert';
import { bucketOf } from '../src/score.js';
test('run buckets', () => assert.deepEqual([0, 5, 6, 10, 11, 30].map(bucketOf), [0, 0, 1, 1, 2, 2]));
