'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { validateConsult } = require('../api/_consult-validation');
const now = new Date('2026-11-12T03:00:00Z');
const data = () => ({ name: '테스트', phone: '010-1234-5678', consent: true, spaceType: '아파트', area: '32평', rooms: '2개', bathrooms: '1개', address: '테스트 주소', budget: '아직 미정', startDate: '2026 . 12 . 01', callTime: '오전' });
function runHandler(overrides = {}, props = { Name: { type: 'title' }, Attachment: { type: 'files' } }) {
  const calls = [];
  const helper = { ...require('../api/_notion'), hasToken: () => true, pick: () => 'test-db',
    notion: async (path, options) => { calls.push({ path, options }); return path === 'pages' ? { id: 'new-page' } : { properties: props }; },
    uploadFile: async () => 'uploaded-file', ...overrides };
  const box = { module: { exports: {} }, require: name => name === './_notion' ? helper : require('../api/' + name), process: { env: {} }, Buffer, console: { error() {} } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/consult'), 'utf8'), box);
  return { handler: box.module.exports, calls };
}
function response() { return { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } }; }
test('valid input; reject missing fields, invalid contact, consent, area and calendar dates', () => {
  assert.equal(validateConsult(data(), now), null);
  for (const patch of [{ phone: '' }, { consent: false }, { name: '' }, { phone: '123' }, { area: '0평' }, { startDate: '2027 . 02 . 30' }, { startDate: '2026 . 11 . 11' }, { startDate: '2032 . 01 . 01' }, { email: 'bad' }, { address: {} }]) assert.ok(validateConsult({ ...data(), ...patch }, now), JSON.stringify(patch));
});
test('invalid input does not read or write Notion', async () => {
  const { handler, calls } = runHandler(); const res = response();
  await handler({ method: 'POST', body: { name: 'test', consent: false } }, res);
  assert.equal(res.code, 400); assert.equal(calls.length, 0);
});
for (const mode of ['uploaded', 'failed', 'filename_only']) test('attachment result: ' + mode, async () => {
  const props = { Name: { type: 'title' }, Attachment: { type: mode === 'filename_only' ? 'rich_text' : 'files' } };
  const { handler, calls } = runHandler(mode === 'failed' ? { uploadFile: async () => { throw Error('failed'); } } : {}, props);
  const res = response(); const payload = data(); payload.startDate = new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10);
  await handler({ method: 'POST', body: { ...payload, attachment: 'plan.pdf', attachmentData: Buffer.from('test bytes').toString('base64') } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.attachment.status, mode);
  const page = calls.find(c => c.path === 'pages'); assert.ok(page);
  if (mode === 'uploaded') assert.equal(page.options.body.properties.Attachment.files[0].file_upload.id, 'uploaded-file');
  else if (mode === 'failed') assert.equal(page.options.body.properties.Attachment, undefined);
});
test('invalid attachment is rejected before external calls', async () => {
  const { handler, calls } = runHandler(); const res = response(); const payload = data(); payload.startDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await handler({ method: 'POST', body: { ...payload, attachment: 'bad.exe', attachmentData: 'YQ==' } }, res);
  assert.equal(res.code, 400); assert.equal(calls.length, 0);
});
