import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

import { lazy } from './lazy';

const createClient = lazy((region?: string) => {
  return new SSMClient({
    region,
  });
});

/**
 * Looks up a value from AWS Systems Manager Parameter Store.
 *
 * @param name - The name of the parameter to lookup.
 * @param opts - Optional parameters for the lookup operation.
 * @param opts.region - The AWS region to use for the lookup operation.
 * @param opts.ssmPrefix - The prefix to prepend to the parameter name.
 * @returns The value of the parameter if found, otherwise undefined.
 */
export async function lookupForValue(
  name: string,
  opts?: { region?: string; ssmPrefix?: string },
) {
  try {
    const client = createClient(opts?.region);
    let parameterName = name;
    if (opts?.ssmPrefix) {
      parameterName = `${opts.ssmPrefix}${name}`;
    }
    const cmd = new GetParameterCommand({
      Name: parameterName,
    });
    const output = await client.send(cmd);
    return output.Parameter?.Value;
  } catch (err) {
    return undefined;
  }
}
