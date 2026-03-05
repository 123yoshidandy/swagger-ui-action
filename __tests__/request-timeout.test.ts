jest.mock('@actions/core');

import * as core from '@actions/core';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  parseRequestTimeout,
  buildIndexHtml,
  createIndexHtml,
  Config
} from '../src/swagger-ui-action';

// Minimal template matching the planned resources/index.html modification.
// Contains both <swaggerConfig> and <requestInterceptorConfig> placeholders.
const TEMPLATE = [
  '      const ui = SwaggerUIBundle({',
  '        configUrl: "<swaggerConfig>",',
  "        dom_id: '#swagger-ui'<requestInterceptorConfig>",
  '      })'
].join('\n');

describe('parseRequestTimeout', () => {
  test('should return number when given valid positive integer string', () => {
    // Given
    const input = '3000';

    // When
    const result = parseRequestTimeout(input);

    // Then
    expect(result).toBe(3000);
  });

  test('should return 1 when given minimum valid value "1"', () => {
    // Given
    const input = '1';

    // When
    const result = parseRequestTimeout(input);

    // Then
    expect(result).toBe(1);
  });

  test('should return large number when given large valid integer string', () => {
    // Given
    const input = '60000';

    // When
    const result = parseRequestTimeout(input);

    // Then
    expect(result).toBe(60000);
  });

  test('should return undefined when given empty string', () => {
    // Given
    const input = '';

    // When
    const result = parseRequestTimeout(input);

    // Then
    expect(result).toBeUndefined();
  });

  test('should throw and call core.setFailed when given "0"', () => {
    // Given
    const input = '0';

    // When / Then
    expect(() => parseRequestTimeout(input)).toThrow(
      'request-timeout must be a positive integer (milliseconds), got "0"'
    );
    expect(core.setFailed).toHaveBeenCalledWith(
      'request-timeout must be a positive integer (milliseconds), got "0"'
    );
  });

  test('should throw and call core.setFailed when given negative number string', () => {
    // Given
    const input = '-1';

    // When / Then
    expect(() => parseRequestTimeout(input)).toThrow(
      'request-timeout must be a positive integer (milliseconds), got "-1"'
    );
    expect(core.setFailed).toHaveBeenCalledWith(
      'request-timeout must be a positive integer (milliseconds), got "-1"'
    );
  });

  test('should throw and call core.setFailed when given decimal number string', () => {
    // Given
    const input = '1.5';

    // When / Then
    expect(() => parseRequestTimeout(input)).toThrow(
      'request-timeout must be a positive integer (milliseconds), got "1.5"'
    );
    expect(core.setFailed).toHaveBeenCalledWith(
      'request-timeout must be a positive integer (milliseconds), got "1.5"'
    );
  });

  test('should throw and call core.setFailed when given non-numeric string', () => {
    // Given
    const input = 'abc';

    // When / Then
    expect(() => parseRequestTimeout(input)).toThrow(
      'request-timeout must be a positive integer (milliseconds), got "abc"'
    );
    expect(core.setFailed).toHaveBeenCalledWith(
      'request-timeout must be a positive integer (milliseconds), got "abc"'
    );
  });
});

describe('buildIndexHtml', () => {
  test('should replace swaggerConfig placeholder with given value', () => {
    // Given
    const swaggerConfig = 'swagger-config.json';

    // When
    const result = buildIndexHtml(TEMPLATE, swaggerConfig);

    // Then
    expect(result).toContain('configUrl: "swagger-config.json"');
    expect(result).not.toContain('<swaggerConfig>');
  });

  test('should include requestInterceptor with AbortSignal.timeout when requestTimeout is specified', () => {
    // Given
    const requestTimeout = 3000;

    // When
    const result = buildIndexHtml(TEMPLATE, 'swagger-config.json', requestTimeout);

    // Then
    expect(result).toContain('requestInterceptor:');
    expect(result).toContain('AbortSignal.timeout(3000)');
  });

  test('should not include requestInterceptor when requestTimeout is undefined', () => {
    // When
    const result = buildIndexHtml(TEMPLATE, 'swagger-config.json');

    // Then
    expect(result).not.toContain('requestInterceptor');
    expect(result).not.toContain('AbortSignal.timeout');
  });

  test('should remove requestInterceptorConfig placeholder when requestTimeout is undefined', () => {
    // When
    const result = buildIndexHtml(TEMPLATE, 'swagger-config.json');

    // Then
    expect(result).not.toContain('<requestInterceptorConfig>');
  });

  test('should produce valid JS object syntax with comma before requestInterceptor', () => {
    // When
    const result = buildIndexHtml(TEMPLATE, 'swagger-config.json', 3000);

    // Then
    expect(result).toMatch(/dom_id: '#swagger-ui',\n\s+requestInterceptor:/);
  });

  test('should embed the exact timeout value specified', () => {
    // Given
    const requestTimeout = 5000;

    // When
    const result = buildIndexHtml(TEMPLATE, 'swagger-config.json', requestTimeout);

    // Then
    expect(result).toContain('AbortSignal.timeout(5000)');
    expect(result).not.toContain('AbortSignal.timeout(3000)');
  });
});

describe('createIndexHtml integration', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'swagger-ui-test-')
    );
  });

  afterEach(async () => {
    await fs.promises.rm(tempDir, {recursive: true, force: true});
  });

  test('should include requestInterceptor in output file when requestTimeout is set', async () => {
    // Given
    const config: Config = {
      configMode: 'specFile',
      specFile: 'openapi.yaml',
      specUrl: '',
      swaggerConfigFile: '',
      swaggerConfigUrl: '',
      swaggerUIVersion: '^3.0.0',
      outputPath: tempDir,
      requestTimeout: 3000
    };

    // When
    await createIndexHtml(config, 'swagger-config.json');

    // Then
    const output = await fs.promises.readFile(
      path.join(tempDir, 'index.html'),
      'utf8'
    );
    expect(output).toContain('requestInterceptor');
    expect(output).toContain('AbortSignal.timeout(3000)');
    expect(output).toContain('configUrl: "swagger-config.json"');
  });

  test('should not include requestInterceptor in output file when requestTimeout is not set', async () => {
    // Given
    const config: Config = {
      configMode: 'specFile',
      specFile: 'openapi.yaml',
      specUrl: '',
      swaggerConfigFile: '',
      swaggerConfigUrl: '',
      swaggerUIVersion: '^3.0.0',
      outputPath: tempDir
    };

    // When
    await createIndexHtml(config, 'swagger-config.json');

    // Then
    const output = await fs.promises.readFile(
      path.join(tempDir, 'index.html'),
      'utf8'
    );
    expect(output).not.toContain('requestInterceptor');
    expect(output).toContain('configUrl: "swagger-config.json"');
  });
});
