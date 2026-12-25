const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const filename = path.join(__dirname, '../src/components/StationCard.tsx');
const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  fileName: filename,
}).outputText;

const station = { code: '0150', name: '서울역', lines: ['1'], lat: 0, lng: 0 };
const record = (facilities, other = {}) => ({ ...station, facilities, ...other });
const rows = (...states) => states.map((status, index) => ({ status, facility_id: String(index) }));

const situations = [
  { name: 'missing station record', status: undefined, key: 'noInfo', tone: 'unknown' },
  { name: 'empty facilities', status: record({}), key: 'noInfo', tone: 'unknown' },
  { name: 'empty facility arrays', status: record({ elevator: [], escalator: [] }), key: 'noInfo', tone: 'unknown' },
  { name: 'static information only', status: record({}, { wheelchair_charger: [{ id: '1', location: 'B1' }] }), key: 'noInfo', tone: 'unknown' },
  { name: 'unknown only', status: record({ elevator: rows('UNKNOWN') }), key: 'noInfo', tone: 'unknown' },
  { name: 'operating and unknown', status: record({ elevator: rows('OPERATING'), escalator: rows('UNKNOWN') }), key: 'noInfo', tone: 'unknown' },
  { name: 'nonempty and fully operating', status: record({ elevator: rows('OPERATING'), escalator: rows('OPERATING') }), key: 'allOperating', tone: 'operating' },
  { name: 'known maintenance with unknown', status: record({ elevator: rows('UNKNOWN', 'MAINTENANCE') }), key: 'maintCount', tone: 'maintenance', count: 1 },
  { name: 'known faults take priority', status: record({ elevator: rows('FAULT', 'FAULT', 'MAINTENANCE', 'UNKNOWN') }), key: 'faultCount', tone: 'fault', count: 2 },
];

for (const locale of ['ko', 'en']) {
  const messages = require(`../messages/${locale}.json`);
  const translate = (namespace) => (key, values = {}) =>
    messages[namespace][key].replace(/\{(\w+)\}/g, (_, field) => String(values[field]));
  const module = { exports: {} };
  const imports = {
    'next/link': { default: (props) => React.createElement('a', props) },
    'next-intl': { useTranslations: translate, useLocale: () => locale },
    'react/jsx-runtime': require('react/jsx-runtime'),
    '@/lib/station-i18n': { useStationName: () => locale === 'ko' ? '서울역' : 'Seoul Station' },
    '@/lib/station-display': { getStationSubtitle: () => undefined },
  };
  vm.runInNewContext(source, {
    module, exports: module.exports,
    require: (name) => {
      if (!(name in imports)) throw new Error(`Unexpected import: ${name}`);
      return imports[name];
    },
  }, { filename });
  const StationCard = module.exports.default;
  for (const { name, status, key, tone, count } of situations) {
    test(`${locale}: ${name} keeps the visible badge and article label in sync`, () => {
      const expected = translate('stationCard')(key, { count });
      const displayName = locale === 'ko' ? '서울역' : 'Seoul Station';
      const line = translate('home')('lineN', { line: '1' });
      for (const compact of [false, true]) {
        const markup = renderToStaticMarkup(React.createElement(StationCard, { station, status, compact }));
        const article = markup.match(/<article aria-label="([^"]+)"/);
        assert.equal(article?.[1], `${displayName} ${line}, ${expected}`);
        assert.ok(markup.includes(`>${expected}</span>`), 'status is visible as well as announced');
        assert.ok(markup.includes(`bg-status-${tone}-bg`));
        assert.equal(markup.includes('bg-status-operating-bg'), tone === 'operating');
      }
    });
  }
}
