import assert from 'node:assert/strict';
import { removeSeededDemoRecords } from '../database/demoDataCleanup.ts';

const fixture = {
  posts: [
    { id: 'post_dsa_recursion', authorId: 'stu_aditya', title: 'Seeded sample post' },
    { id: 'post_real_1', authorId: 'real-user-1', title: 'Genuine post' },
  ],
  profilesByUser: {
    stu_aditya: { id: 'stu_aditya', name: 'Seeded profile' },
    'real-user-1': { id: 'real-user-1', name: 'Genuine profile' },
  },
  followedStudentIds: ['stu_aditya', 'real-user-1'],
};

const result = removeSeededDemoRecords('community', fixture);
assert.equal(result.removedRecords, 3);
assert.deepEqual(result.state, {
  posts: [{ id: 'post_real_1', authorId: 'real-user-1', title: 'Genuine post' }],
  profilesByUser: {
    'real-user-1': { id: 'real-user-1', name: 'Genuine profile' },
  },
  followedStudentIds: ['real-user-1'],
});
console.log('Demo cleanup preserves genuine records and removes exact seeded records.');
