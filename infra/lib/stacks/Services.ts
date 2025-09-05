import { Duration } from 'aws-cdk-lib';

import { Appsync, AppsyncProps } from '../constructs/Appsync';
import { Cognito } from '../constructs/Cognito';
import { StackContext } from '../constructs/FunctionalStack';
import { SSMParameter } from '../constructs/Parameter'; 
import { lazy } from '../util/lazy'; 
 
export interface ServicesStackProps {
  readonly cognito?: {
    readonly cognitoDomain?: string;
  };
  readonly api: Omit<AppsyncProps, 'userPool'>;
  // readonly iot: IoTProps;
  // readonly pinpoint: PinpointProps;
}

/**
 * Creates non-important resources for the service stack.
 * These resources include AWS Cognito for user authentication, Pinpoint for mobile analytics,
 * IoT for Internet of Things functionality, Appsync for GraphQL API, and S3 buckets for user and server assets.
 *
 * @param props - The properties for the ServicesStack.
 * @returns An object containing the created resources: cognito, iot, api, pinpoint, and userBucket.
 */
export default lazy((props: ServicesStackProps) => {
  return function ServicesStack(ctx: StackContext) {
    const { stack, app } = ctx;

    /**
     * Create AWS Cognito to allow users to sign up and sign in with email or phone number.
     * @note Login methods in Cognito cannot be edited after creation. Please DON'T edit.
     */
    const cognito = new Cognito(stack, 'Cognito', {
      login: ['email', 'phone'],
      identityPoolFederation: true,
      cdk: {
        userPool: {
          passwordPolicy: {
            minLength: 8,
          },
          // customAttributes: {
          // },
          keepOriginal: { email: true },
          // email: UserPoolEmail.withSES({
          //   fromEmail: 'noreply@sierrateck.com',
          //   sesRegion: stack.region,
          //   sesVerifiedDomain: 'sierrateck.com',
          //   fromName: 'Sierra Teck',
          // }),
        },
        userPoolClient: {
          refreshTokenValidity: Duration.days(30 * 12), // 1 year
          authFlows: {
            adminUserPassword: true,
            custom: true,
            userPassword: true,
            userSrp: true,
          },
        },
      },
    });
    if (props.cognito?.cognitoDomain) {
      cognito.addCognitoDomain(props.cognito.cognitoDomain);
    }

    // const roles = ['END_USER', 'ADMIN', 'QC'];
    // roles.forEach((role) => {
    //   cognito.createUserGroup(role);
    // });

    const api = new Appsync(stack, 'API', {
      ...props.api,
      userPool: cognito.cdk.userPool,
      vars: {
        account: app.account,
        region: app.region,
        stage: app.stage,
        ...props.api.vars,
      },
    });

    SSMParameter.create(stack, {
      userPoolId: cognito.userPoolId,
      userPoolName: cognito.userPoolName,
      userPoolClientId: cognito.userPoolClientId,
      graphqlEndpoint: api.endpoint,
    });

    return {
      cognito,
      api,
    };
  };
});
