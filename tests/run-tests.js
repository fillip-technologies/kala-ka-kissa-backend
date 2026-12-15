// Beginner-facing commands. spawnSync uses argument arrays, not shell-built commands.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const testDir = 'tests/';
const [mode = 'unit', group] = process.argv.slice(2);
const unitNames = fs
  .readdirSync(path.join(root, testDir, 'unit'))
  .filter((name) => name.endsWith('.test.js'));
const groups = unitNames.map((name) => name.replace('.test.js', ''));
const core = fs
  .readdirSync(path.join(root, testDir))
  .filter((name) => name.endsWith('.test.js'))
  .map((name) => testDir + name);
const unit = groups.map((name) => testDir + 'unit/' + name + '.test.js');
const steps = [];
function add(title, args, environment = {}) {
  steps.push({ title, args, environment });
}
function unitArgs(files) {
  return ['--experimental-test-module-mocks', '--test', '--test-reporter=spec', ...files];
}

if (mode === 'unit') {
  if (group && !groups.includes(group))
    throw new Error('Unknown module. Choose: ' + groups.join(', '));
  add(
    group ? 'Unit module: ' + group : 'All unit and gateway-contract tests',
    unitArgs(group ? [testDir + 'unit/' + group + '.test.js'] : [...core, ...unit]),
  );
} else if (mode === 'coverage-all') {
  add('Isolated real-source backend coverage', [testDir + 'coverage-backend.js']);
} else if (mode === 'coverage') {
  fs.mkdirSync(path.join(root, 'outputs/tests', mode), { recursive: true });
  add('Measured controller coverage (not a claim of complete branch coverage)', [
    '--experimental-test-module-mocks',
    '--experimental-test-coverage',
    '--test-coverage-include=controllers/*.js',
    '--test-coverage-lines=95',
    '--test-coverage-branches=90',
    '--test-coverage-functions=100',
    '--test',
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    '--test-reporter-destination=outputs/tests/' + mode + '/lcov.info',
    ...core,
    ...unit,
  ]);
} else if (mode === 'network') {
  if (group && !['slow', 'medium', 'fast'].includes(group))
    throw new Error('Choose slow, medium or fast');
  for (const profile of group ? [group] : ['fast', 'medium', 'slow'])
    add(
      'Full registered-user journey · network ' + profile,
      [testDir + 'flows/roles.integration.js'],
      { TEST_NETWORK_PROFILE: profile },
    );
} else if (mode === 'sequence') {
  add('01 · All unit/contract tests (no MySQL)', unitArgs([...core, ...unit]));
  add('02 · Customer → vendor → admin HTTP journey (disposable MySQL)', [
    testDir + 'flows/roles.integration.js',
  ]);
  add('03 · Content/catalog/uploads/approvals API regression (disposable MySQL)', [
    testDir + 'run-content.integration.js',
  ]);
  add('04 · Concurrent stock and delayed payment recovery (disposable MySQL)', [
    testDir + 'commerce.integration.js',
  ]);
  for (const [index, profile] of ['fast', 'medium', 'slow'].entries())
    add(
      String(index + 5).padStart(2, '0') + ' · Full journey · network ' + profile,
      [testDir + 'flows/roles.integration.js'],
      { TEST_NETWORK_PROFILE: profile },
    );
  add('08 · Customer request types, per-submission approvals and booking (disposable MySQL)', [testDir + 'userRequests.integration.js']);
  add('09 · Event tickets, seats, payments and dashboard history (disposable MySQL)', [testDir + 'eventBookings.integration.js']);
} else throw new Error('Choose unit, coverage, network or sequence');

const report = {
  startedAt: new Date().toISOString(),
  mode,
  group: group || null,
  node: process.version,
  steps: [],
};
try {
  for (const step of steps) {
    console.log('\n========== ' + step.title + ' ==========');
    const started = Date.now();
    // Unit stages get an intentionally unusable DB URL. Even a missing mock cannot
    // accidentally reach the application database. Integration children keep local config.
    const unitEnvironment = step.args.includes('--test')
      ? {
          DATABASE_URL: 'mysql://unit_test:unused@127.0.0.1:9/kkk_unit_no_database',
          JWT_SECRET: 'unit-only-jwt-secret-at-least-32-characters',
          COMMERCE_SECRET_KEY: 'unit-only-commerce-secret-at-least-32-characters',
        }
      : {};
    const child = spawnSync(process.execPath, step.args, {
      cwd: root,
      env: {
        ...process.env,
        TEST_NETWORK_PROFILE: '',
        ...step.environment,
        ...unitEnvironment,
      },
      stdio: 'inherit',
    });
    const passed = !child.error && child.status === 0;
    report.steps.push({
      title: step.title,
      status: passed ? 'PASS' : 'FAIL',
      milliseconds: Date.now() - started,
      exitCode: child.status,
    });
    if (!passed) {
      if (child.error) console.error(child.error.message);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  report.finishedAt = new Date().toISOString();
  report.passed =
    report.steps.length === steps.length &&
    report.steps.every((step) => step.status === 'PASS');
  const directory = path.join(root, 'outputs/tests');
  fs.mkdirSync(directory, { recursive: true });
  if (mode === 'coverage' && report.passed) {
    const source = fs.readFileSync(path.join(directory, mode, 'lcov.info'), 'utf8');
    const files = source
      .split('end_of_record')
      .filter((record) => record.includes('SF:'))
      .map((record) => {
        const fields = Object.fromEntries(
          record
            .trim()
            .split(/\r?\n/)
            .filter((line) => /^(SF|LF|LH|FNF|FNH|BRF|BRH):/.test(line))
            .map((line) => [
              line.slice(0, line.indexOf(':')),
              line.slice(line.indexOf(':') + 1),
            ]),
        );
        return {
          file: fields.SF,
          lines: { total: Number(fields.LF), covered: Number(fields.LH) },
          functions: { total: Number(fields.FNF), covered: Number(fields.FNH) },
          branches: { total: Number(fields.BRF), covered: Number(fields.BRH) },
        };
      });
    const totals = {};
    for (const metric of ['lines', 'functions', 'branches']) {
      const total = files.reduce((sum, file) => sum + file[metric].total, 0),
        covered = files.reduce((sum, file) => sum + file[metric].covered, 0);
      totals[metric] = {
        total,
        covered,
        percent: total ? Number(((covered / total) * 100).toFixed(2)) : 100,
      };
    }
    report.coverage = {
      scope: 'controllers only; unit tests, not integration coverage',
      controllerCount: files.filter((file) => /[\\/]controllers[\\/]/.test(file.file)).length,
      sourceFileCount: files.length,
      ...totals,
    };
    fs.writeFileSync(
      path.join(directory, mode, 'summary.json'),
      JSON.stringify({ ...report.coverage, files }, null, 2) + '\n',
    );
  }
  fs.writeFileSync(
    path.join(directory, mode + (group ? '-' + group : '') + '-latest.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log('\nReport: outputs/tests/' + mode + (group ? '-' + group : '') + '-latest.json');
}
