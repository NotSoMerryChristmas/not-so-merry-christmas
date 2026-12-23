import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';

const packagesRoot = fileURLToPath(new URL('../packages/', import.meta.url));
const packageNames = ['client', 'server', 'shared'];

function within(file, root) {
  const path = relative(root, file);
  return (
    path === '' ||
    (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))
  );
}

// Resolve only side-effect-free string expressions; never execute source code.
function staticString(node, sourceCode, seen = new Set()) {
  if (!node || seen.has(node)) return undefined;
  const visited = new Set(seen).add(node);
  if (node.type === 'Literal' && typeof node.value === 'string')
    return node.value;
  if (
    [
      'TSAsExpression',
      'TSTypeAssertion',
      'TSNonNullExpression',
      'TSSatisfiesExpression',
    ].includes(node.type)
  ) {
    return staticString(node.expression, sourceCode, visited);
  }
  if (node.type === 'TemplateLiteral') {
    let value = node.quasis[0].value.cooked;
    if (value === null) return undefined;
    for (let i = 0; i < node.expressions.length; i++) {
      const part = staticString(node.expressions[i], sourceCode, visited);
      if (part === undefined || node.quasis[i + 1].value.cooked === null)
        return undefined;
      value += part + node.quasis[i + 1].value.cooked;
    }
    return value;
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = staticString(node.left, sourceCode, visited);
    const right = staticString(node.right, sourceCode, visited);
    return left === undefined || right === undefined ? undefined : left + right;
  }
  if (node.type === 'Identifier') {
    for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
      const variable = scope.set.get(node.name);
      if (!variable) continue;
      const [definition] = variable.defs;
      if (
        variable.defs.length !== 1 ||
        definition.parent?.kind !== 'const' ||
        definition.node.id.type !== 'Identifier' ||
        variable.references.some(
          (reference) => reference.isWrite() && !reference.init,
        )
      )
        return undefined;
      return staticString(definition.node.init, sourceCode, visited);
    }
  }
  return undefined;
}

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      unresolved:
        'Use a statically resolvable string import target (literal or const string expression).',
      boundary:
        'Module loads may access only this package, shared, or an external package.',
    },
  },
  create(context) {
    const owner = packageNames.find((name) =>
      within(context.filename, resolve(packagesRoot, name)),
    );
    if (!owner) return {};
    const allowedRoots = [
      resolve(packagesRoot, owner),
      resolve(packagesRoot, 'shared'),
    ];
    function checkTarget(node, source, commonjs = false) {
      const value = staticString(source, context.sourceCode);
      if (value === undefined) {
        context.report({ node, messageId: 'unresolved' });
        return;
      }
      const normalized = value.replaceAll('\\', '/');
      const target = commonjs ? normalized : normalized.split(/[?#]/)[0];
      const workspace = /^@nsmc\/([^/]+)(?:\/(.*))?$/.exec(target);
      let file;
      if (workspace) {
        if (
          !packageNames.includes(workspace[1]) ||
          (workspace[1] !== owner && workspace[1] !== 'shared')
        ) {
          context.report({ node, messageId: 'boundary' });
          return;
        }
        try {
          file = resolve(
            packagesRoot,
            workspace[1],
            commonjs
              ? (workspace[2] ?? '')
              : decodeURIComponent(workspace[2] ?? ''),
          );
        } catch {
          context.report({ node, messageId: 'unresolved' });
          return;
        }
      } else if (target.startsWith('file:')) {
        if (commonjs) {
          context.report({ node, messageId: 'unresolved' });
          return;
        }
        try {
          file = fileURLToPath(target);
        } catch {
          context.report({ node, messageId: 'unresolved' });
          return;
        }
      } else if (target.startsWith('.') || isAbsolute(target)) {
        try {
          // ESM URL resolution also normalizes percent-encoded dot segments.
          file = commonjs
            ? resolve(dirname(context.filename), target)
            : fileURLToPath(new URL(target, pathToFileURL(context.filename)));
        } catch {
          context.report({ node, messageId: 'unresolved' });
          return;
        }
      } else {
        // Bare dependency names and node: builtins do not cross workspace roots.
        if (!target || (target.includes(':') && !target.startsWith('node:'))) {
          context.report({ node, messageId: 'unresolved' });
        }
        return;
      }
      if (!allowedRoots.some((root) => within(file, root))) {
        context.report({ node, messageId: 'boundary' });
      }
    }
    return {
      ImportExpression(node) {
        checkTarget(node, node.source);
      },
      CallExpression(node) {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'require')
          return;
        let binding;
        for (
          let scope = context.sourceCode.getScope(node);
          scope;
          scope = scope.upper
        ) {
          binding = scope.set.get('require');
          if (binding) break;
        }
        // Node's implicit loader has no local definition. A parameter, function,
        // import or variable named require belongs to the caller instead.
        if (!binding || binding.defs.length === 0)
          checkTarget(node, node.arguments[0], true);
      },
    };
  },
};
