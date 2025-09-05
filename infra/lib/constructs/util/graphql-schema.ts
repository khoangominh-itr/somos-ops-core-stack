import { mergeSchemas } from '@graphql-tools/schema';
import fs from 'fs';
import { globSync } from 'glob';
import {
  ConstDirectiveNode,
  GraphQLObjectType,
  isObjectType,
  Kind,
} from 'graphql';

import { stringFormat } from '../../util/format';

type Mutable<Type> = {
  -readonly [Key in keyof Type]: Type[Key];
};

export interface FieldProperty {
  readonly function?: {
    readonly name: string;
    readonly region?: string;
  };
  readonly loader?: {
    readonly batchSize: number;
  };
  readonly js?: {
    readonly filePath: string;
  };
}

type FieldProperties = FieldProperty[];

export interface Field {
  readonly typeName: string;
  readonly fieldName: string;
  readonly props: FieldProperty[];
}

export function parseSchema(
  pattern: string | string[],
  vars: Record<string, string>,
) {
  const fields: Field[] = [];
  const { schema, typeDefs } = loadSchema(pattern);
  const typeMap = schema.getTypeMap();
  for (const [typeName, typeObject] of Object.entries(typeMap)) {
    if (typeName.startsWith('__') || !isObjectType(typeObject)) {
      continue;
    }
    fields.push(...walkObjectType(typeObject, vars));
  }
  return {
    typeDefs,
    schema,
    fields,
  };
}

function loadSchema(pattern: string | string[]) {
  const files = globSync(pattern);
  const typeDefs = files.map((file) => {
    return fs.readFileSync(file, { encoding: 'utf-8' });
  });
  const schema = mergeSchemas({
    typeDefs: typeDefs,
  });
  return {
    typeDefs,
    schema,
  };
}

function walkObjectType(
  objectType: GraphQLObjectType,
  vars: Record<string, string>,
) {
  const result: Field[] = [];
  for (const [fieldName, filedObject] of Object.entries(
    objectType.getFields(),
  )) {
    const properties = parseProperties(
      filedObject.astNode?.directives as Mutable<ConstDirectiveNode[]>,
      vars,
    );
    if (properties.length > 0) {
      const field: Field = {
        typeName: objectType.name,
        fieldName: fieldName,
        props: properties,
      };
      result.push(field);
    }
  }
  return result;
}

function parseDirective(directive: ConstDirectiveNode) {
  switch (directive.name.value) {
    case 'function': {
      const nameArg = directive.arguments?.find((x) => x.name.value === 'name');
      const regionArg = directive.arguments?.find(
        (x) => x.name.value === 'region',
      );
      if (
        nameArg?.value.kind !== Kind.STRING ||
        (regionArg?.value.kind !== undefined &&
          regionArg?.value.kind !== Kind.STRING)
      ) {
        throw new Error('Argument name and region  must be a string');
      }
      if (!nameArg.value.value) {
        throw new Error('Argument `name` of function can not be empty');
      }
      return {
        directive: 'function' as const,
        function: {
          name: nameArg.value.value,
          region: regionArg?.value.value,
        },
      };
    }
    case 'batch': {
      const batchSizeArg = directive.arguments?.find(
        (x) => x.name.value === 'size',
      );
      if (batchSizeArg?.value.kind !== Kind.INT) {
        throw new Error(
          'Argument `batchSize` and `windowMs` must be a integer',
        );
      }
      if (!batchSizeArg.value.value) {
        throw new Error('Argument `batchSize` and `windowMs` can not be zero');
      }
      return {
        directive: 'batch' as const,
        loader: {
          batchSize: parseInt(batchSizeArg.value.value, 10),
        },
      };
    }
    case 'js': {
      const fileArg = directive.arguments?.find((x) => x.name.value === 'file');
      if (fileArg?.value.kind !== Kind.STRING) {
        throw new Error('Argument `file` must be a string');
      }
      if (!fileArg.value.value) {
        throw new Error('Argument `file` can not be empty');
      }
      return {
        directive: 'js' as const,
        jsSource: {
          filePath: fileArg.value.value,
        },
      };
    }
    default:
      return undefined;
  }
}

function parseProperties(
  directives: Mutable<ConstDirectiveNode[]>,
  vars: Record<string, string>,
): FieldProperties {
  const result: FieldProperties = [];
  for (const directive of directives) {
    const property = parseDirective(directive);
    switch (property?.directive) {
      case 'function': {
        const { name, region } = property.function;
        const functionProperty = {
          name: stringFormat(name, vars),
          region: region ? stringFormat(region, vars) : undefined,
        };
        result.push({ function: functionProperty });
        break;
      }
      case 'batch': {
        result.push({ loader: property.loader });
        break;
      }
      case 'js': {
        const js = {
          filePath: stringFormat(property.jsSource.filePath, vars),
        };
        result.push({ js });
        break;
      }
    }
  }
  return result;
}
