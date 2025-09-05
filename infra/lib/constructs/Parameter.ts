import { StringListParameter, StringParameter } from 'aws-cdk-lib/aws-ssm';
import { IConstruct } from 'constructs';

import { VisibleError } from '../error';
import { useProject } from '../project';

export interface DataTypes {
  STRING: string;
  STRING_LIST: string[];
}

export interface Parameter<T> {
  readonly id: string;
  readonly name: string;
  readonly value: T;
}

/**
 * The `SSMParameter` construct is a higher level CDK construct that makes
 * it easy to manage SSM Parameter store.
 */
export class SSMParameter {
  /**
   * Put the parameters to SSM Parameter Store.
   *
   * @example
   * ```js
   * import { SSMParameter } from './constructs/Parameter';
   *
   * SSMParameter.create(stack, {
   *   Environment: 'dev',
   * })
   * ```
   */
  public static create<K extends string, V extends string | string[]>(
    scope: IConstruct,
    parameters: Record<K, V>,
    opts?: { ssmPrefix?: string },
  ) {
    const project = useProject();
    const ssmPrefix = opts?.ssmPrefix || project.config.ssmPrefix;

    const result: Record<string, Parameter<V>> = {};
    for (const [name, value] of recordEntries(parameters)) {
      let parameterName = name as string;
      if (!name.startsWith(ssmPrefix)) {
        parameterName = `${ssmPrefix}${name}`;
      }
      const paramId = `Parameter${name}`.replace(/[^A-Za-z0-9]/g, '');
      let ssmParam;
      if (typeof value === 'string') {
        ssmParam = new StringParameter(scope, paramId, {
          parameterName: parameterName,
          stringValue: value,
        });
      } else if (Array.isArray(value) && isStringArray(value)) {
        ssmParam = new StringListParameter(scope, paramId, {
          parameterName: parameterName,
          stringListValue: value,
        });
      } else {
        throw new VisibleError(`Data type "${typeof value}" is not support`);
      }
      const param: Parameter<V> = {
        id: ssmParam.parameterName,
        name: name,
        value: value,
      };
      result[name] = param;
    }
    return result;
  }

  /**
   * Get value from SSM Parameter Store.
   *
   * @example
   * ```js
   * import { SSMParameter } from './constructs/Parameter';
   *
   * const param = SSMParameter.get(stack, 'Environment', 'STRING');
   * ```
   */
  public static get<T extends keyof DataTypes, V extends DataTypes[T]>(
    scope: IConstruct,
    name: string,
    dataType: T,
    opts?: { ssmPrefix?: string; version?: number },
  ) {
    const project = useProject();
    const ssmPrefix = opts?.ssmPrefix || project.config.ssmPrefix;

    let parameterName = name as string;
    if (!name.startsWith(ssmPrefix)) {
      parameterName = `${ssmPrefix}${name}`;
    }

    let value;
    if (dataType === 'STRING') {
      value = StringParameter.valueForStringParameter(
        scope,
        parameterName,
        opts?.version,
      );
    } else if (dataType === 'STRING_LIST') {
      value = StringListParameter.valueForTypedListParameter(
        scope,
        parameterName,
        undefined,
        opts?.version,
      );
    } else {
      throw new VisibleError(`Data type "${dataType}" is not support`);
    }
    const param: Parameter<V> = {
      id: parameterName,
      name,
      value: value as V,
    };
    return param;
  }
}

/**
 * Converts an object into an array of key-value pairs.
 *
 * @param object - The object to convert.
 * @returns An array of key-value pairs.
 */
function recordEntries<K extends PropertyKey, T>(object: Record<K, T>) {
  return Object.entries(object) as [K, T][];
}

function isStringArray(array: unknown[]): array is string[] {
  return array.every((element) => typeof element === 'string');
}
