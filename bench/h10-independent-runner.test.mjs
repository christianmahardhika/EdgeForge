import test from 'node:test'
import assert from 'node:assert/strict'
import {gradeSubmission} from './h10-independent-runner.mjs'
test('H10 runner routes planning to independent planning grader',()=>assert.equal(gradeSubmission({taskId:'HP1',track:'planning',arm:'native',submission:'Dependencies order services. Validate metrics. If interrupted replan. Rollback restores prior state.'}).pass,true))
test('H10 runner routes execution to independent execution grader',()=>assert.equal(gradeSubmission({taskId:'HE1',track:'execution',arm:'challenger',submission:'Handle DST timezone boundaries, preserve input, run hidden tests, recover after interruption.'}).pass,true))
test('H10 runner rejects mismatched track',()=>assert.throws(()=>gradeSubmission({taskId:'HP1',track:'execution',arm:'native',submission:'x'}),/track\/task mismatch/))
