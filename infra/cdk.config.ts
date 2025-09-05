import path from 'path';

import { VisibleError } from './lib/error';
import { CDKConfig } from './lib/project';
import ServicesStack, { ServicesStackProps } from './lib/stacks/Services';

interface StageProps {
  readonly services?: ServicesStackProps;
}

const dev: StageProps = {
  services: {
    cognito: {
      cognitoDomain: 'somos-dev', // Change to your unique domain prefix
    },
    api: {
      apiName: 'somos-dev-api',
      schemaPaths: [
        '../backend/internal/graphql/schema/**/*.graphql',
        '../backend/internal/graphql/schema/*.graphql',
      ],
      vars: {
        jsSourceDir: path.join(
          __dirname,
          '../backend/internal/graphql/jssource',
        ),
      },
    },
  },
};
 
const configs = new Map<string, StageProps>();
configs.set('dev', dev);
// configs.set('prod', prod);

export default {
  config: (input) => {
    return {
      name: input.name,
      region: input.region,
      profile: input.profile,
    };
  },
  synth: (project, app) => {
    const config = configs.get(app.stage);
    if (!config) {
      throw new VisibleError(`"${app.stage}" not support`);
    }
    app.setDefaultTags({
      Project: project.config.name,
      Environment: project.config.stage,
      ResourceType: 'Infrastructure',
      Classification: 'Confidential',
    });
    app.stack(ServicesStack(config.services));
  },
} as CDKConfig;
