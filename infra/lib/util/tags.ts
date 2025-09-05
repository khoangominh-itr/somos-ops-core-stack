import { Tags } from 'aws-cdk-lib';
import { IConstruct } from 'constructs';

/**
 * Tags a resource with the provided tags.
 *
 * @param scope - The scope of the resource.
 * @param tags - The tags to be added to the resource.
 */
export function tagResource(
  scope: IConstruct,
  tags: Record<string, string> = {},
) {
  for (const [key, value] of Object.entries(tags)) {
    Tags.of(scope).add(key, value);
  }
}
