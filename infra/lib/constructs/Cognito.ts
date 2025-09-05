import * as cdk from 'aws-cdk-lib';
import {
  CfnIdentityPool,
  CfnIdentityPoolProps,
  CfnIdentityPoolRoleAttachment,
  CfnUserPoolGroup,
  IUserPool,
  IUserPoolClient,
  SignInAliases,
  UserPool,
  UserPoolClient,
  UserPoolClientOptions,
  UserPoolDomain,
  UserPoolProps,
} from 'aws-cdk-lib/aws-cognito';
import {
  Effect,
  FederatedPrincipal,
  ManagedPolicy,
  Policy,
  PolicyDocument,
  PolicyStatement,
  Role,
} from 'aws-cdk-lib/aws-iam';
import {
  AwsCustomResource,
  AwsCustomResourcePolicy,
  PhysicalResourceId,
} from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';
import _ from 'lodash';

import { VisibleError } from '../error';
import { lazy } from '../util/lazy';
import { App } from './App';
import { Stack } from './Stack';

export type Permissions = PolicyStatement[] | Policy | ManagedPolicy;
export type CustomAttributeType = 'string' | 'number';

export interface CognitoAppleProps {
  servicesId: string;
}

export interface CognitoFacebookProps {
  appId: string;
}

export interface CognitoGoogleProps {
  clientId: string;
}

export interface CognitoTwitterProps {
  consumerKey: string;
  consumerSecret: string;
}

export interface CognitoCdkCfnIdentityPoolProps
  extends Omit<CfnIdentityPoolProps, 'allowUnauthenticatedIdentities'> {
  allowUnauthenticatedIdentities?: boolean;
}

export interface CognitoIdentityPoolFederationProps {
  apple?: CognitoAppleProps;
  facebook?: CognitoFacebookProps;
  google?: CognitoGoogleProps;
  twitter?: CognitoTwitterProps;
  cdk?: {
    cfnIdentityPool?: CognitoCdkCfnIdentityPoolProps;
  };
}

export interface CognitoProps {
  /**
   * Configure the different ways a user can sign in to our application for our User Pool.
   * For example, you might want a user to be able to sign in with their email or username.
   *  Or with their phone number.
   *
   * :::caution
   * You cannot change the login property once the User Pool has been created.
   * :::
   *
   * @default `["username"]`
   */
  login?: ('email' | 'phone' | 'username' | 'preferredUsername')[];
  /**
   * Configure the Cognito Identity Pool and its authentication providers.
   * @default Identity Pool created with the User Pool as the authentication provider
   */
  identityPoolFederation?: boolean | CognitoIdentityPoolFederationProps;
  cdk?: {
    /**
     * Allows you to override default id for this construct.
     */
    id?: string;
    /**
     * This allows you to override the default settings this construct uses internally to create the User Pool.
     */
    userPool?: UserPoolProps | IUserPool;
    /**
     * This allows you to override the default settings this construct uses internally to create the User Pool client.
     */
    userPoolClient?: UserPoolClientOptions | IUserPoolClient;
  };
}

/////////////////////
// Construct
/////////////////////

/**
 * The `Cognito` construct is a higher level CDK construct that makes it easy to configure a Cognito User Pool and Cognito Identity Pool.
 *
 * @example
 *
 * ```js
 * import { Cognito } from "./constructs";
 *
 * new Cognito(stack, "Cognito");
 * ```
 */
export class Cognito extends Construct {
  public readonly id: string;
  public readonly cdk: {
    userPool: IUserPool;
    userPoolClient: IUserPoolClient;
    userPoolDomain: UserPoolDomain;
    cfnIdentityPool?: CfnIdentityPool;
    cfnIdentityPoolRoleAttachment?: CfnIdentityPoolRoleAttachment;
    authRole: Role;
    unauthRole: Role;
  };
  private readonly props: CognitoProps;

  constructor(scope: Construct, id: string, props?: CognitoProps) {
    super(scope, props?.cdk?.id || id);

    this.id = id;
    this.props = props || {};
    this.cdk = {} as any;

    this.createUserPool();
    this.createUserPoolClient();
    this.createIdentityPool();
  }

  /**
   * The id of the internally created Cognito User Pool.
   */
  public get userPoolId(): string {
    return this.cdk.userPool.userPoolId;
  }

  /**
   * The ARN of the internally created Cognito User Pool.
   */
  public get userPoolArn(): string {
    return this.cdk.userPool.userPoolArn;
  }

  /**
   * The id of the internally created Cognito User Pool client.
   */
  public get userPoolClientId(): string {
    return this.cdk.userPoolClient.userPoolClientId;
  }

  /**
   * The id of the internally created `IdentityPool` instance.
   */
  public get cognitoIdentityPoolId(): string | undefined {
    return this.cdk.cfnIdentityPool?.ref;
  }

  /**
   * Attaches the given list of permissions to the authenticated users. This allows the authenticated users to access other AWS resources.
   *
   * @example
   * ```js
   * auth.attachPermissionsForAuthUsers(stack, ["s3"]);
   * ```
   */
  public attachPermissionsForAuthUsers(permissions: Permissions) {
    return this.attachPermissions(this.cdk.authRole, permissions);
  }

  /**
   * Attaches the given list of permissions to the authenticated users. This allows the authenticated users to access other AWS resources.
   *
   * @example
   * ```js
   * auth.attachPermissionsForUnauthUsers(stack, ["s3"]);
   * ```
   */
  public attachPermissionsForUnauthUsers(permissions: Permissions) {
    return this.attachPermissions(this.cdk.unauthRole, permissions);
  }

  /**
   * Attaches permissions to a role.
   *
   * This function is responsible for attaching permissions to a given role. It supports attaching managed policies,
   * inline policies, and policy statements. If `identityPoolFederation` is set to `false`, an error will be thrown.
   *
   * @param role - The role to attach permissions to.
   * @param permissions - The permissions to attach to the role. It can be a single managed policy, a single inline policy,
   *                      or an array of policy statements.
   * @throws {VisibleError} - If `identityPoolFederation` is set to `false`.
   */
  private attachPermissions(role: Role, permissions: Permissions) {
    const { identityPoolFederation } = this.props;
    if (identityPoolFederation === false) {
      throw new VisibleError('`identityPoolFederation` must be enabled');
    }
    if (permissions instanceof ManagedPolicy) {
      role.addManagedPolicy(permissions);
    }
    if (permissions instanceof Policy) {
      role.attachInlinePolicy(permissions);
    }
    if (Array.isArray(permissions) && isPolicyStatementArray(permissions)) {
      for (const permission of permissions) {
        role.addToPolicy(permission);
      }
    }
  }

  /** @internal */
  public getConstructMetadata() {
    return {
      type: 'Cognito' as const,
      data: {
        identityPoolId: this.cdk.cfnIdentityPool?.ref,
        userPoolId: this.cdk.userPool.userPoolId,
      },
    };
  }

  private createUserPool(): void {
    const { login, cdk } = this.props;

    if (Construct.isConstruct(cdk?.userPool)) {
      this.cdk.userPool = cdk?.userPool as UserPool;
    } else {
      const cognitoUserPoolProps = (cdk?.userPool || {}) as UserPoolProps;
      this.cdk.userPool = new UserPool(this, 'UserPool', {
        selfSignUpEnabled: true,
        signInCaseSensitive: false,
        signInAliases: this.buildSignInAliases(login),
        ...cognitoUserPoolProps,
      });
    }
  }

  private createUserPoolClient(): void {
    const { cdk } = this.props;

    if (Construct.isConstruct(cdk?.userPoolClient)) {
      this.cdk.userPoolClient = cdk?.userPoolClient as UserPoolClient;
    } else {
      const clientProps = (cdk?.userPoolClient || {}) as UserPoolClientOptions;
      this.cdk.userPoolClient = new UserPoolClient(this, 'UserPoolClient', {
        userPool: this.cdk.userPool,
        ...clientProps,
      });
    }
  }

  /**
   * Creates a Cognito Identity Pool.
   *
   * This function creates a Cognito Identity Pool based on the provided configuration.
   * The Identity Pool allows users to authenticate with various identity providers,
   * such as User Pool, Facebook, Google, Twitter, and Apple. It also creates the necessary
   * roles and role attachments for authenticated and unauthenticated users.
   *
   * @remarks
   * The `identityPoolFederation` property determines the configuration of the Identity Pool.
   * If set to `false`, no Identity Pool will be created. If set to an object, it should contain
   * the configuration for each identity provider. The supported identity providers are User Pool,
   * Facebook, Google, Twitter, and Apple. Each identity provider requires specific configuration
   * properties to be set. If any required property is missing, an error will be thrown.
   *
   * @throws Error if any required configuration property is missing for an identity provider.
   */
  private createIdentityPool(): void {
    const { identityPoolFederation } = this.props;

    if (identityPoolFederation === false) {
      return;
    }

    const id = this.node.id;
    const app = this.node.root as App;
    const cognitoIdentityProviders = [];
    const supportedLoginProviders = {} as { [key: string]: string };

    ////////////////////
    // Handle Cognito Identity Providers (ie. User Pool)
    ////////////////////
    const urlSuffix = Stack.of(this).urlSuffix;
    cognitoIdentityProviders.push({
      providerName: `cognito-idp.${app.region}.${urlSuffix}/${this.cdk.userPool.userPoolId}`,
      clientId: this.cdk.userPoolClient.userPoolClientId,
    });

    if (typeof identityPoolFederation === 'object') {
      const { apple, facebook, google, twitter } = identityPoolFederation;
      if (facebook) {
        if (!facebook.appId) {
          throw new Error(
            `FacebookAppId: No Facebook appId defined for the "${id}" Auth`,
          );
        }
        supportedLoginProviders['graph.facebook.com'] = facebook.appId;
      }
      if (google) {
        if (!google.clientId) {
          throw new Error(
            `GoogleClientId: No Google appId defined for the "${id}" Auth`,
          );
        }
        supportedLoginProviders['accounts.google.com'] = google.clientId;
      }
      if (twitter) {
        if (!twitter.consumerKey) {
          throw new Error(
            `TwitterConsumerKey: No Twitter consumer key defined for the "${id}" Auth`,
          );
        }
        if (!twitter.consumerSecret) {
          throw new Error(
            `TwitterConsumerSecret: No Twitter consumer secret defined for the "${id}" Auth`,
          );
        }
        supportedLoginProviders[
          'api.twitter.com'
        ] = `${twitter.consumerKey};${twitter.consumerSecret}`;
      }
      if (apple) {
        if (!apple.servicesId) {
          throw new Error(
            `AppleServicesId: No Apple servicesId defined for the "${id}" Auth`,
          );
        }
        supportedLoginProviders['appleid.apple.com'] = apple.servicesId;
      }
    }

    // Create Cognito Identity Pool
    const identityPoolProps =
      typeof identityPoolFederation === 'object'
        ? identityPoolFederation.cdk?.cfnIdentityPool || {}
        : {};
    this.cdk.cfnIdentityPool = new CfnIdentityPool(this, 'IdentityPool', {
      identityPoolName: app.logicalPrefixedName(id),
      allowUnauthenticatedIdentities: true,
      cognitoIdentityProviders,
      supportedLoginProviders,
      ...identityPoolProps,
    });
    this.cdk.authRole = this.createAuthRole(this.cdk.cfnIdentityPool);
    this.cdk.unauthRole = this.createUnauthRole(this.cdk.cfnIdentityPool);

    // Attach roles to Identity Pool
    this.cdk.cfnIdentityPoolRoleAttachment = new CfnIdentityPoolRoleAttachment(
      this,
      'IdentityPoolRoleAttachment',
      {
        identityPoolId: this.cdk.cfnIdentityPool.ref,
        roles: {
          authenticated: this.cdk.authRole.roleArn,
          unauthenticated: this.cdk.unauthRole.roleArn,
        },
      },
    );
  }

  /**
   * Creates an authentication role for the Cognito Identity Pool.
   *
   * This role is used to grant permissions to authenticated users of the Cognito Identity Pool.
   * It allows actions such as putting events to mobile analytics, syncing with Cognito, and managing Cognito identities.
   *
   * @param identityPool - The Cognito Identity Pool for which the authentication role is being created.
   * @returns The created authentication role.
   */
  private createAuthRole(identityPool: CfnIdentityPool): Role {
    const identityName = this.cognitoIdentityName();
    const role = new Role(this, 'IdentityPoolAuthRole', {
      assumedBy: new FederatedPrincipal(
        identityName,
        {
          StringEquals: {
            [`${identityName}:aud`]: identityPool.ref,
          },
          'ForAnyValue:StringLike': {
            [`${identityName}:amr`]: 'authenticated',
          },
        },
        'sts:AssumeRoleWithWebIdentity',
      ),
    });

    role.addToPolicy(
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: [
          'mobileanalytics:PutEvents',
          'cognito-sync:*',
          'cognito-identity:*',
        ],
        resources: ['*'],
      }),
    );

    return role;
  }

  /**
   * Creates an unauthenticated role for the Cognito Identity Pool.
   *
   * This role is used to grant permissions to unauthenticated users accessing the Identity Pool.
   * The role is assumed by the Cognito Identity Provider and allows unauthenticated users to perform actions such as
   * putting mobile analytics events and accessing Cognito Sync resources.
   *
   * @param identityPool - The Cognito Identity Pool for which the unauthenticated role is being created.
   * @returns The created unauthenticated role.
   */
  private createUnauthRole(identityPool: CfnIdentityPool): Role {
    const identityName = this.cognitoIdentityName();
    const role = new Role(this, 'IdentityPoolUnauthRole', {
      assumedBy: new FederatedPrincipal(
        identityName,
        {
          StringEquals: {
            [`${identityName}:aud`]: identityPool.ref,
          },
          'ForAnyValue:StringLike': {
            [`${identityName}:amr`]: 'unauthenticated',
          },
        },
        'sts:AssumeRoleWithWebIdentity',
      ),
    });

    role.addToPolicy(
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: ['mobileanalytics:PutEvents', 'cognito-sync:*'],
        resources: ['*'],
      }),
    );

    return role;
  }

  /**
   * Builds the sign-in aliases based on the provided login options.
   *
   * @param login - An array of login options ('email', 'phone', 'username', 'preferredUsername').
   * @returns The sign-in aliases object or undefined if no login options are provided.
   */
  private buildSignInAliases(
    login?: ('email' | 'phone' | 'username' | 'preferredUsername')[],
  ): SignInAliases | undefined {
    if (!login) {
      return;
    }

    return {
      email: login.includes('email'),
      phone: login.includes('phone'),
      username: login.includes('username'),
      preferredUsername: login.includes('preferredUsername'),
    };
  }

  private cognitoIdentityName() {
    return Stack.of(this).region.startsWith('us-gov-')
      ? 'cognito-identity-us-gov.amazonaws.com'
      : 'cognito-identity.amazonaws.com';
  }

  /**
   * Retrieves information about the user pool.
   *
   * This function creates an `AwsCustomResource` to describe the user pool using the `DescribeUserPool`
   * action * from the `@aws-sdk/client-cognito-identity-provider` service. It takes no input parameters
   * and returns the user pool's ID, name, and ARN.
   *
   * @returns A promise that resolves to an object containing the user pool's ID, name, and ARN.
   */
  private describeUserPool = lazy(() => {
    return new AwsCustomResource(this, 'DescribeUserPool', {
      onCreate: {
        service: '@aws-sdk/client-cognito-identity-provider',
        action: 'DescribeUserPool',
        parameters: {
          UserPoolId: this.cdk.userPool.userPoolId,
        },
        outputPaths: ['UserPool.Id', 'UserPool.Name', 'UserPool.Arn'],
        physicalResourceId: PhysicalResourceId.fromResponse('UserPool.Arn'),
      },
      policy: AwsCustomResourcePolicy.fromStatements([
        new PolicyStatement({
          actions: ['cognito-idp:DescribeUserPool'],
          resources: [this.cdk.userPool.userPoolArn],
        }),
      ]),
    });
  });

  public get userPoolName() {
    const reply = this.describeUserPool();
    return reply.getResponseField('UserPool.Name');
  }

  /**
   * Associate a cognito prefix domain with your user pool
   */
  public addCognitoDomain(domainPrefix: string) {
    this.cdk.userPoolDomain = this.cdk.userPool.addDomain('CognitoDomain', {
      cognitoDomain: {
        domainPrefix,
      },
    });
  }

  /**
   * Associate a cognito prefix domain with your user pool
   */
  public createUserGroup(name: string) {
    return new CfnUserPoolGroup(this, name, {
      groupName: name,
      userPoolId: this.cdk.userPool.userPoolId,
      description: `This group is for ${name}`,
    });
  }

  /**
   * Allows mobile analytics access for a specific app.
   *
   * This method creates an IAM policy that grants access to perform mobile analytics actions
   * such as updating endpoints and putting events for a specific app identified by the provided
   * `appId`. The IAM policy is attached to the authentication role of the construct.
   *
   * @param appId - The ID of the app for which mobile analytics access is allowed.
   */
  public allowMobileAnalyticsAccess(appId: string) {
    const accountId = cdk.Stack.of(this).account;

    const authPolicy = new Policy(this, 'AuthMobileAnalyticPolicy', {
      document: new PolicyDocument({
        statements: [
          new PolicyStatement({
            actions: [
              'mobiletargeting:UpdateEndpoint',
              'mobiletargeting:PutEvents',
            ],
            resources: [
              `arn:aws:mobiletargeting:*:${accountId}:apps/${appId}*`,
            ],
          }),
        ],
      }),
    });
    this.cdk.authRole.attachInlinePolicy(authPolicy);
  }
}

function isPolicyStatementArray(array: unknown[]): array is string[] {
  return array.every((element) => element instanceof PolicyStatement);
}
