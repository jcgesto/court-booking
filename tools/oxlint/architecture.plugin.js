// Custom oxlint rules for the architecture described in docs/architecture.md.
// oxlint JS plugins are alpha and not covered by semver: re-check after upgrading oxlint.

const VALUE_OBJECT_FILE = /\.value-object\.ts$/

const valueObjectExtendsBase = {
  meta: {
    type: 'problem',
    messages: {
      mustExtend:
        'Classes in a *.value-object.ts file must extend ValueObject from src/shared/domain (docs/architecture.md).',
    },
  },
  create(context) {
    if (!VALUE_OBJECT_FILE.test(context.filename)) return {}

    const check = (node) => {
      const extendsBase =
        node.superClass?.type === 'Identifier' &&
        node.superClass.name === 'ValueObject'

      if (!extendsBase) {
        context.report({ node: node.id ?? node, messageId: 'mustExtend' })
      }
    }

    return { ClassDeclaration: check, ClassExpression: check }
  },
}

const isNumberLiteral = (node) =>
  node?.type === 'Literal' && typeof node.value === 'number'

// The status passed to @HttpCode(…) or to supertest's .expect(…).
const statusArgument = (node) => {
  const { callee } = node
  const isHttpCode = callee.type === 'Identifier' && callee.name === 'HttpCode'
  const isExpect =
    callee.type === 'MemberExpression' &&
    callee.property.type === 'Identifier' &&
    callee.property.name === 'expect'

  return isHttpCode || isExpect ? node.arguments[0] : undefined
}

const httpStatusByName = {
  meta: {
    type: 'suggestion',
    messages: {
      useHttpStatus:
        'Write the HTTP status with HttpStatus from @nestjs/common, not as a number (docs/architecture.md).',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const status = statusArgument(node)

        if (isNumberLiteral(status)) {
          context.report({ node: status, messageId: 'useHttpStatus' })
        }
      },
    }
  },
}

export default {
  meta: { name: 'architecture' },
  rules: {
    'value-object-extends-base': valueObjectExtendsBase,
    'http-status-by-name': httpStatusByName,
  },
}
