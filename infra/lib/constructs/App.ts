import { Bucket } from 'aws-cdk-lib/aws-s3';
import {
  App as CDKApp,
  AppProps as CDKAppProps,
  CfnResource,
  RemovalPolicy,
  Tags,
} from 'aws-cdk-lib/core';
import { IConstruct } from 'constructs';

import { provideApp } from './context';
import { FunctionalStack, stack } from './FunctionalStack';
import { StackProps } from './Stack';

/**
 * @internal
 */
export interface AppDeployProps {
  /**
   * The app name, used to prefix stacks.
   *
   * @default - Defaults to empty string
   */
  readonly name?: string;

  /**
   * The stage to deploy this app to.
   *
   * @default - Defaults to dev
   */
  readonly stage?: string;

  /**
   * The region to deploy this app to.
   *
   * @default - Defaults to us-east-1
   */
  readonly region?: string;

  readonly account?: string;
}

type AppRemovalPolicy = Lowercase<RemovalPolicy>;

export type AppProps = CDKAppProps;

/**
 * The App construct extends cdk.App and is used internally.
 */
export class App extends CDKApp {
  /**
   * The name of your app, comes from the `name` in your `cdk.config.ts`
   */
  public readonly name: string;
  /**
   * The stage the app is being deployed to.
   */
  public readonly stage: string;
  /**
   * The region the app is being deployed to.
   */
  public readonly region: string;
  /**
   * The AWS account the app is being deployed to.
   */
  public readonly account: string;
  public readonly appPath: string;

  private _defaultRemovalPolicy?: AppRemovalPolicy;

  private _defaultTags?: Record<string, string>;

  /** @internal */
  public get defaultRemovalPolicy() {
    return this._defaultRemovalPolicy;
  }

  /**
   * @internal
   */
  constructor(deployProps: AppDeployProps, props: AppProps = {}) {
    super(props);
    provideApp(this);
    this.appPath = process.cwd();

    this.stage = deployProps.stage || 'dev';
    this.name = deployProps.name || 'my-app';
    this.region =
      deployProps.region || process.env.CDK_DEFAULT_REGION || 'us-east-1';
    this.account =
      deployProps.account || process.env.CDK_DEFAULT_ACCOUNT || 'my-account';
  }

  /**
   * Use this method to prefix resource names in your stacks to make sure they don't thrash
   * when deployed to different stages in the same AWS account. This method will prefix a given
   * resource name with the stage and app name. Using the format `${stage}-${name}-${logicalName}`.
   * @example
   * ```js
   * console.log(app.logicalPrefixedName("myTopic"));
   *
   * // dev-my-app-myTopic
   * ```
   */
  public logicalPrefixedName(logicalName: string): string {
    const namePrefix = this.name === '' ? '' : `${this.name}-`;
    return `${this.stage}-${namePrefix}${logicalName}`;
  }

  /**
   * The default removal policy that'll be applied to all the resources in the app.
   *  This can be useful to set ephemeral (dev or feature branch) environments to remove all the resources on deletion.
   * :::danger
   * Make sure to not set the default removal policy to `DESTROY` for production environments.
   * :::
   * @example
   * ```js
   * app.setDefaultRemovalPolicy(app.mode === "dev" ? "destroy" : "retain")
   * ```
   */
  public setDefaultRemovalPolicy(policy: AppRemovalPolicy) {
    this._defaultRemovalPolicy = policy;
  }

  /**
   * The default tags that'll be applied to all the resources in the app.
   */
  public setDefaultTags(tags: Record<string, string>) {
    this._defaultTags = tags;
  }

  public async finish() {
    for (const child of this.node.children) {
      // Tag stacks
      Tags.of(child).add('cdk:app', this.name);
      Tags.of(child).add('cdk:stage', this.stage);

      // Set removal policy
      this.applyRemovalPolicy(child);

      // Set default tags
      this.applyTags(child);
    }
  }

  private applyRemovalPolicy(current: IConstruct) {
    if (!this._defaultRemovalPolicy) return;

    // Apply removal policy to all resources
    if (current instanceof CfnResource) {
      current.applyRemovalPolicy(
        RemovalPolicy[
          this._defaultRemovalPolicy.toUpperCase() as keyof typeof RemovalPolicy
        ],
      );
    }

    // Remove S3 objects on destroy
    if (
      this._defaultRemovalPolicy === 'destroy' &&
      current instanceof Bucket &&
      !current.node.tryFindChild('AutoDeleteObjectsCustomResource')
    ) {
      // Calling a private method here. It's the easiest way to lazily
      // enable auto-delete.
      // @ts-expect-error Description of why the error is expected
      (current as Bucket).enableAutoDeleteObjects();
    }

    current.node.children.forEach((resource) =>
      this.applyRemovalPolicy(resource),
    );
  }

  private applyTags(current: IConstruct) {
    if (!this._defaultTags) return;

    for (const [key, value] of Object.entries(this._defaultTags)) {
      Tags.of(current).add(key, value);
    }
  }

  // Functional Stack
  // This is a magical global to avoid having to pass app everywhere.
  // We only every have one instance of app
  stack<T extends FunctionalStack<any>>(
    fn: T,
    props?: StackProps & { id?: string },
  ): ReturnType<T> extends Promise<any> ? Promise<void> : App {
    return stack(this, fn, props);
  }
}
