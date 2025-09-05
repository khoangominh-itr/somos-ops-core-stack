import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';

import { useProject } from '../../project';

/**
 * Set up common S3 permissions for users to put and get objects with Cognito authentication.
 * @internal
 * @param resource S3 User bucket
 */
export function createCognitoUserBucketPermissions(bucket: {
  bucketArn: String;
}) {
  const identitySub = '${cognito-identity.amazonaws.com:sub}';
  const usernameTag = '${aws:PrincipalTag/username}';
  const permissions = [
    new PolicyStatement({
      actions: ['s3:PutObject', 's3:GetObject', 's3:DeleteObject'],
      resources: [
        `${bucket.bucketArn}/private/${identitySub}/*`,
        `${bucket.bucketArn}/private/${usernameTag}/*`,
      ],
    }),
    new PolicyStatement({
      actions: ['s3:PutObject', 's3:DeleteObject'],
      resources: [
        `${bucket.bucketArn}/protected/${identitySub}/*`,
        `${bucket.bucketArn}/protected/${usernameTag}/*`,
      ],
    }),
    new PolicyStatement({
      actions: ['s3:GetObject'],
      resources: [`${bucket.bucketArn}/protected/*`],
    }),
    new PolicyStatement({
      actions: ['s3:PutObject', 's3:GetObject'],
      resources: [`${bucket.bucketArn}/public/*`],
    }),
  ];
  return permissions;
}

/**
 * Establish a service permission boundary to enable services to access AWS services following the principle of least privilege best practices.
 * If you intend to use additional services, please update the permission boundary accordingly.
 * @internal
 */
export function createServicePermissionsBoundary() {
  const project = useProject();
  const permissions = [
    new PolicyStatement({
      actions: [
        's3:PutObject*',
        's3:GetObject*',
        's3:List*',
        's3:DeleteObject*',
      ],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: ['logs:CreateLogGroup'],
      resources: [`arn:aws:logs:${project.config.region}:*:*`],
    }),
    new PolicyStatement({
      actions: [
        'logs:CreateLogStream',
        'logs:PutLogEvents',
        'logs:TagResource',
      ],
      resources: [`arn:aws:logs:${project.config.region}:*:/aws/lambda/*:*`],
    }),
    new PolicyStatement({
      actions: ['rds-db:connect'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: ['sqs:SendMessage', 'sqs:ReceiveMessage'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: [
        'cognito-idp:List*',
        'cognito-idp:Get*',
        'cognito-idp:Describe*',
        'cognito-idp:AdminCreateUser',
        'cognito-idp:AdminUpdateUserAttributes',
        'cognito-idp:AdminLinkProviderForUser',
        'cognito-idp:AdminSetUserPassword',
        'cognito-idp:AdminAddUserToGroup',
        'cognito-idp:AdminDeleteUser',
      ],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: ['mobiletargeting:*'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: [
        'iot:Publish',
        'iot:UpdateThing',
        'iot:SearchIndex',
        'iot:AttachPrincipalPolicy',
        'iot:AttachPolicy',
      ],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: ['appsync:GraphQL'],
      resources: ['*'],
    }),
  ];
  return permissions;
}

/**
 * Creates the CloudFormation deployment permissions.
 *
 * @param permissionBoundaryPolicyArn - The ARN of the permission boundary policy.
 * @param deploymentBucketArn - The ARN of the deployment bucket.
 * @returns An array of PolicyStatement objects representing the permissions.
 */
export function createCfnDeploymentPermissions({
  permissionBoundaryPolicyArn,
  deploymentBucketArn,
}: {
  permissionBoundaryPolicyArn: string;
  deploymentBucketArn: string;
}) {
  const project = useProject();
  const permissions = [
    new PolicyStatement({
      actions: ['cloudformation:ValidateTemplate'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: [
        'cloudformation:CreateChangeSet',
        'cloudformation:CreateStack',
        'cloudformation:DeleteChangeSet',
        'cloudformation:DeleteStack',
        'cloudformation:DescribeChangeSet',
        'cloudformation:DescribeStackEvents',
        'cloudformation:DescribeStackResource',
        'cloudformation:DescribeStackResources',
        'cloudformation:DescribeStacks',
        'cloudformation:ExecuteChangeSet',
        'cloudformation:ListStackResources',
        'cloudformation:SetStackPolicy',
        'cloudformation:UpdateStack',
        'cloudformation:UpdateTerminationProtection',
        'cloudformation:GetTemplate',
      ],
      resources: [
        `arn:aws:cloudformation:${project.config.region}:*:stack/*-${project.config.name}-*/*`,
      ],
    }),
    new PolicyStatement({
      actions: ['lambda:Get*', 'lambda:List*'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: ['s3:List*'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: [
        's3:CreateBucket',
        's3:DeleteBucket',
        's3:ListBucket',
        's3:PutObject',
        's3:GetObject',
        's3:DeleteObject',
        's3:GetBucketPolicy',
        's3:PutBucketPolicy',
        's3:DeleteBucketPolicy',
        's3:PutBucketAcl',
        's3:GetEncryptionConfiguration',
        's3:PutEncryptionConfiguration',
      ],
      resources: [deploymentBucketArn, `${deploymentBucketArn}/*`],
    }),
    new PolicyStatement({
      actions: [
        'lambda:Get*',
        'lambda:List*',
        'lambda:CreateFunction',
        'lambda:DeleteFunction',
        'lambda:UpdateFunctionConfiguration',
        'lambda:UpdateFunctionCode',
        'lambda:PublishVersion',
        'lambda:CreateAlias',
        'lambda:DeleteAlias',
        'lambda:UpdateAlias',
        'lambda:AddPermission',
        'lambda:RemovePermission',
        'lambda:InvokeFunction',
        'lambda:ListTags',
        'lambda:TagResource',
      ],
      resources: [
        `arn:aws:lambda:${project.config.region}:*:function:${project.config.name}-*`,
      ],
    }),
    new PolicyStatement({
      actions: [
        'ssm:PutParameter',
        'ssm:DeleteParameter',
        'ssm:GetParameterHistory',
        'ssm:GetParametersByPath',
        'ssm:GetParameters',
        'ssm:GetParameter',
        'ssm:DeleteParameters',
        'ssm:TagResource',
      ],
      resources: [
        `arn:aws:ssm:${project.config.region}:*:parameter/cdk/${project.config.name}/*`,
      ],
    }),
    new PolicyStatement({
      actions: [
        'logs:CreateLogGroup',
        'logs:Get*',
        'logs:Describe*',
        'logs:List*',
        'logs:DeleteLogGroup',
        'logs:PutResourcePolicy',
        'logs:DeleteResourcePolicy',
        'logs:PutRetentionPolicy',
        'logs:DeleteRetentionPolicy',
        'logs:TagLogGroup',
      ],
      resources: [
        `arn:aws:logs:${project.config.region}:*:log-group:/aws/lambda/${project.config.name}-*`,
      ],
    }),
    new PolicyStatement({
      actions: ['logs:Describe*'],
      resources: [`'arn:aws:logs:${project.config.region}:*:log-group:*'`],
    }),
    new PolicyStatement({
      actions: [
        'logs:CreateLogDelivery',
        'logs:DeleteLogDelivery',
        'logs:DescribeResourcePolicies',
        'logs:DescribeLogGroups',
      ],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: ['iam:List*', 'iam:Get*'],
      resources: [`arn:aws:iam::*:role/${project.config.name}-*`],
    }),
    new PolicyStatement({
      actions: [
        'iam:AttachRolePolicy',
        'iam:CreateRole',
        'iam:DetachRolePolicy',
        'iam:PutRolePolicy',
        'iam:DeleteRolePolicy',
        'iam:PutRolePermissionsBoundary',
        'iam:TagRole',
      ],
      resources: [`arn:aws:iam::*:role/${project.config.name}-*`],
      conditions: {
        StringLike: {
          'iam:PermissionsBoundary': permissionBoundaryPolicyArn,
        },
      },
    }),
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['iam:PassRole', 'iam:TagRole', 'iam:UnTagRole'],
      resources: [`arn:aws:iam::*:role/${project.config.name}-*`],
    }),
    new PolicyStatement({
      effect: Effect.DENY,
      actions: ['iam:*'],
      resources: [permissionBoundaryPolicyArn],
    }),
  ];
  return permissions;
}

/**
 * Creates permissions for developers to deploy.
 *
 * @param {Object} options - The options for creating deployer permissions.
 * @param {string} options.deploymentBucketArn - The ARN of the deployment bucket.
 * @param {string} options.cfnRoleArn - The ARN of the CloudFormation role.
 * @returns {Array<PolicyStatement>} - The array of deployer permissions.
 */
export function createDeployerPermissions({
  deploymentBucketArn,
  cfnRoleArn,
}: {
  deploymentBucketArn: string;
  cfnRoleArn: string;
}) {
  const project = useProject();
  const permissions = [
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['iam:PassRole'],
      resources: [cfnRoleArn],
    }),
    new PolicyStatement({
      actions: ['s3:List*'],
      resources: ['*'],
    }),
    new PolicyStatement({
      actions: [
        's3:ListBucket',
        's3:PutObject',
        's3:GetObject',
        's3:DeleteObject',
        's3:GetBucketPolicy',
        's3:PutBucketPolicy',
        's3:DeleteBucketPolicy',
        's3:PutBucketAcl',
        's3:GetEncryptionConfiguration',
        's3:PutEncryptionConfiguration',
      ],
      resources: [deploymentBucketArn, `${deploymentBucketArn}/*`],
    }),
    new PolicyStatement({
      actions: [
        'ssm:PutParameter',
        'ssm:DeleteParameter',
        'ssm:GetParameterHistory',
        'ssm:GetParametersByPath',
        'ssm:GetParameters',
        'ssm:GetParameter',
        'ssm:DeleteParameters',
      ],
      resources: [
        `arn:aws:ssm:${project.config.region}:*:parameter/cdk/${project.config.name}/*`,
      ],
    }),
    new PolicyStatement({
      effect: Effect.DENY,
      actions: ['lambda:*'],
      resources: ['*'],
      conditions: {
        StringNotEqualsIgnoreCase: {
          's3:ResourceTag/Project': project.config.name,
          's3:ResourceTag/Environment': project.config.stage,
        },
      },
    }),
    new PolicyStatement({
      effect: Effect.DENY,
      actions: ['ssm:PutParameter'],
      resources: ['*'],
      conditions: {
        StringNotEquals: {
          'aws:RequestTag/Project': project.config.name,
          'aws:ResourceTag/Environment': ['dev', 'staging', 'prod'],
        },
      },
    }),
  ];
  return permissions;
}
