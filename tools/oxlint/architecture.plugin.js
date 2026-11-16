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

export default {
  meta: { name: 'architecture' },
  rules: { 'value-object-extends-base': valueObjectExtendsBase },
}
