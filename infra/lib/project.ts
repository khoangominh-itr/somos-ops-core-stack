import dotenv from 'dotenv';
import fsSync from 'fs';
import fs from 'fs/promises';
import path from 'path';

import type { App } from './constructs/App';
import { VisibleError } from './error';
import { Logger } from './logger';

export interface CDKConfig {
  config: (globals: GlobalOptions) => Promise<ConfigOptions> | ConfigOptions;
  synth: (project: Project, app: App) => Promise<void> | void;
}

export interface ConfigOptions {
  name: string;
  region?: string;
  stage?: string;
  profile?: string;
  role?: string;
  ssmPrefix?: string;
  ssmContextPrefix?: string;
  outputs?: string;
  advanced?: {
    disableParameterizedStackNameCheck?: boolean;
    disableAppModeCheck?: boolean;
  };
  cdk?: {
    toolkitStackName?: string;
    qualifier?: string;
    bootstrapStackVersionSsmParameter?: string;
    fileAssetsBucketName?: string;
    customPermissionsBoundary?: string;
    publicAccessBlockConfiguration?: boolean;
    deployRoleArn?: string;
    fileAssetPublishingRoleArn?: string;
    imageAssetPublishingRoleArn?: string;
    imageAssetsRepositoryName?: string;
    cloudFormationExecutionRole?: string;
    lookupRoleArn?: string;
    pathMetadata?: boolean;
  };
}

const DEFAULTS = {
  stage: 'dev',
  ssmPrefix: undefined,
} as const;

interface Project {
  config: ConfigOptions &
    Required<{
      [key in keyof typeof DEFAULTS]: Exclude<ConfigOptions[key], undefined>;
    }>;
  version: string;
  cdkVersion: string;
  constructsVersion: string;
  paths: {
    root: string;
    config: string;
    out: string;
    artifacts: string;
  };
  synth: CDKConfig['synth'];
}

let project: Project | undefined;

export function setProject(p: Project) {
  project = p;
}

/**
 * Retrieves the current project.
 * @returns The initialized project.
 * @throws {Error} If the project is not initialized.
 */
export function useProject() {
  if (!project) throw new Error('Project not initialized');
  return project;
}

const CONFIG_EXTENSIONS = [
  '.config.ts',
  '.config.mts',
  '.config.cts',
  '.config.cjs',
  '.config.mjs',
  '.config.js',
];

interface GlobalOptions {
  name?: string;
  profile?: string;
  role?: string;
  stage?: string;
  root?: string;
  region?: string;
}

/**
 * Initializes the project with the given global options.
 *
 * @param globals - The global options for the project.
 * @returns The initialized project object.
 * @throws {VisibleError} If a configuration file cannot be found.
 */
export async function initProject(globals: GlobalOptions) {
  const root = globals.root || (await findRoot());
  const out = path.join(root, 'cdk.out');
  await fs.mkdir(out, {
    recursive: true,
  });

  let file: string | undefined;
  const cdkConfig = await (async function () {
    for (const ext of CONFIG_EXTENSIONS) {
      file = path.join(root, 'cdk' + ext);
      if (!fsSync.existsSync(file)) continue;
      const config = await import(file);
      if ('default' in config) {
        return config.default as CDKConfig;
      }
      return config as CDKConfig;
    }

    throw new VisibleError(
      'Could not find a configuration file',
      'Make sure one of the following exists',
      ...CONFIG_EXTENSIONS.map((x) => `  - cdk${x}`),
    );
  })();

  const config = await cdkConfig.config(globals);
  const stage =
    globals.stage || config.stage || process.env.CDK_STAGE || DEFAULTS.stage;
  process.env.CDK_STAGE = stage;
  const [version, cdkVersion, constructsVersion] = await (async () => {
    try {
      const packageJson = JSON.parse(
        await fs
          .readFile(path.join(process.cwd(), './package.json'))
          .then((x) => x.toString()),
      );
      return [
        packageJson.version,
        packageJson.dependencies['aws-cdk-lib'],
        packageJson.dependencies['constructs'],
      ];
    } catch {
      return ['unknown', 'unknown'];
    }
  })();
  project = {
    version,
    cdkVersion,
    constructsVersion,
    config: {
      ...config,
      stage,
      profile:
        process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
          ? undefined
          : globals.profile || config.profile,
      region: globals.region || config.region,
      role: globals.role || config.role,
      ssmPrefix: config.ssmPrefix || `/cdk/${config.name}/${stage}/`,
      ssmContextPrefix:
        config.ssmContextPrefix || `/cdk/${config.name}/context/`,
      cdk: config.cdk,
    },
    synth: cdkConfig.synth,
    paths: {
      config: file!,
      root,
      out,
      artifacts: path.join(out, 'artifacts'),
    },
  };

  // Load .env files
  [
    path.join(project.paths.root, '.env'),
    path.join(project.paths.root, '.env.local'),
    path.join(project.paths.root, `.env.${project.config.stage}`),
    path.join(project.paths.root, `.env.${project.config.stage}.local`),
  ].forEach((path) => dotenv.config({ path, override: true }));

  Logger.debug('Config loaded', project);

  return project;
}

/**
 * Finds the root directory containing a configuration file.
 *
 * @returns A promise that resolves to the root directory path.
 */
async function findRoot() {
  async function find(dir: string): Promise<string> {
    if (dir === '/')
      throw new VisibleError(
        'Could not find a configuration file',
        'Make sure one of the following exists',
        ...CONFIG_EXTENSIONS.map((ext) => `  - sst${ext}`),
      );
    for (const ext of CONFIG_EXTENSIONS) {
      const configPath = path.join(dir, `cdk${ext}`);
      if (fsSync.existsSync(configPath)) {
        return dir;
      }
    }
    return await find(path.join(dir, '..'));
  }
  const result = await find(process.cwd());
  return result;
}
