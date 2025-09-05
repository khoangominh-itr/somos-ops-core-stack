import {
  CfnOutput,
  CfnOutputProps,
  DefaultStackSynthesizer,
  DefaultStackSynthesizerProps,
  Stack as CDKStack,
  StackProps as CDKStackProps,
} from 'aws-cdk-lib/core';
import { Construct } from 'constructs';

import { useProject } from '../project';
import type { App } from './App';

export type StackProps = CDKStackProps;

/**
 * The Stack construct extends cdk.Stack. It automatically prefixes the stack names with the stage
 * and app name to ensure that they can be deployed to multiple regions in the same AWS account.
 * It also ensure that the stack uses the same AWS profile and region as the app.
 * They're defined using functions that return resources that can be imported by other stacks.
 */
export class Stack extends CDKStack {
  /**
   * The current stage of the stack.
   */
  public readonly stage: string;

  constructor(scope: Construct, id: string, props?: StackProps) {
    const app = scope.node.root as App;
    const stackId = app.logicalPrefixedName(id);

    super(scope, stackId, {
      ...props,
      env: {
        account: app.account,
        region: app.region,
      },
      synthesizer: props?.synthesizer || Stack.buildSynthesizer(),
    });

    this.stage = app.stage;
  }

  /**
   * Add outputs to this stack
   *
   * @example
   * ```js
   * stack.addOutputs({
   *   TableName: table.name,
   * });
   * ```
   *
   * ```js
   * stack.addOutputs({
   *   TableName: {
   *     value: table.name,
   *     exportName: "MyTableName",
   *   }
   * });
   * ```
   */
  public addOutputs(
    outputs: Record<string, string | CfnOutputProps | undefined>,
  ): void {
    Object.entries(outputs)
      .filter((e): e is [string, string | CfnOutputProps] => e[1] !== undefined)
      .forEach(([key, value]) => {
        const output =
          typeof value === 'string'
            ? new CfnOutput(this, `StackOutput${key}`, { value })
            : new CfnOutput(this, `StackOutput${key}`, value);
        // CloudFormation only allows alphanumeric characters in the output name.
        output.overrideLogicalId(key.replace(/[^A-Za-z0-9]/g, ''));
      });
  }

  private static buildSynthesizer() {
    const { config } = useProject();
    const props: DefaultStackSynthesizerProps = {
      qualifier: config.cdk?.qualifier,
      bootstrapStackVersionSsmParameter:
        config.cdk?.bootstrapStackVersionSsmParameter,
      fileAssetsBucketName: config.cdk?.fileAssetsBucketName,
      deployRoleArn: config.cdk?.deployRoleArn,
      fileAssetPublishingRoleArn: config.cdk?.fileAssetPublishingRoleArn,
      imageAssetPublishingRoleArn: config.cdk?.imageAssetPublishingRoleArn,
      imageAssetsRepositoryName: config.cdk?.imageAssetsRepositoryName,
      cloudFormationExecutionRole: config.cdk?.cloudFormationExecutionRole,
      lookupRoleArn: config.cdk?.lookupRoleArn,
    };

    const isEmpty = Object.values(props).every((v) => v === undefined);
    if (isEmpty) return;

    return new DefaultStackSynthesizer(props);
  }
}
