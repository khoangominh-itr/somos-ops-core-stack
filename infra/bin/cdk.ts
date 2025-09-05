import { App } from '../lib/constructs/App';
import { Logger } from '../lib/logger';
import { initProject } from '../lib/project';

/**
 * Asynchronously synthesizes the project.
 *
 * This function initializes the project with the given name, region, and AWS profile.
 * It then creates a new CDK app using the project's configuration.
 * Finally, it synthesizes the project and waits for the app to finish.
 *
 * @returns A promise that resolves when the project synthesis is complete.
 */
async function synth() {
  const project = await initProject({
    name: 'somos',
    region: 'ap-southeast-1',
    profile: process.env.AWS_PROFILE,
  });
  const app = new App(project.config);
  project.synth(project, app);
  await app.finish();
}
synth().then(() => Logger.debug('Success!'));
