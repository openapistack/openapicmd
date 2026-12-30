import { expect, test } from '@oclif/test';

import * as fs from 'fs';
import * as YAML from 'js-yaml';
import 'chai';
import { CONFIG_FILENAME, Config } from '../common/config';
import { resourcePath, testDefinition } from '../__tests__/test-utils';

describe('load', () => {
  beforeEach(() => {
    fs.rmSync(CONFIG_FILENAME, { force: true });
  });

  afterEach(() => {
    fs.rmSync(CONFIG_FILENAME, { force: true });
  });

  test
    .stdout()
    .command(['load', resourcePath('openapi.yml')])
    .it('loads local definition definition file', (ctx) => {
      expect(ctx.stdout).to.contain('Loaded succesfully!');
    });

  test
    .nock('https://myapi.com', (api) => api.get('/openapi.json').reply(200, testDefinition))
    .stdout()
    .command(['load', 'https://myapi.com/openapi.json'])
    .it('loads remote definition file', (ctx) => {
      expect(ctx.stdout).to.contain('Loaded succesfully!');
    });

  test
    .stdout()
    .command(['load', resourcePath('openapi.yml')])
    .it(`creates a ${CONFIG_FILENAME} file`, (_ctx) => {
      expect(fs.existsSync(CONFIG_FILENAME)).to.equal(true);
    });

  test
    .stdout()
    .command(['load', resourcePath('openapi.yml')])
    .it(`writes the definition path to the ${CONFIG_FILENAME} file`, (_ctx) => {
      const config: Config = YAML.load(fs.readFileSync(CONFIG_FILENAME).toString());
      expect(config.definition).to.match(new RegExp('openapi.yml'));
    });
});
