// Custom oxlint rules for the architecture described in docs/architecture.md.
// oxlint JS plugins are alpha and not covered by semver: re-check after upgrading oxlint.

/** The path of a value object's file, which ends in `.value-object.ts`, such as `phone-number.value-object.ts`. */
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
    if (!VALUE_OBJECT_FILE.test(context.filename)) {
      return {}
    }

    const check = (node) => {
      const extendsBase = node.superClass?.type === 'Identifier'
        && node.superClass.name === 'ValueObject'

      if (!extendsBase) {
        context.report({
          node: node.id ?? node,
          messageId: 'mustExtend',
        })
      }
    }

    return {
      ClassDeclaration: check,
      ClassExpression: check,
    }
  },
}

const isNumberLiteral = (node) =>
  node?.type === 'Literal' && typeof node.value === 'number'

// The status passed to @HttpCode(…) or to supertest's .expect(…).
const statusArgument = (node) => {
  const { callee } = node
  const isHttpCode = callee.type === 'Identifier' && callee.name === 'HttpCode'
  const isExpect = callee.type === 'MemberExpression'
    && callee.property.type === 'Identifier'
    && callee.property.name === 'expect'

  return isHttpCode || isExpect
    ? node.arguments[0]
    : undefined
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
          context.report({
            node: status,
            messageId: 'useHttpStatus',
          })
        }
      },
    }
  },
}

/** The path of a unit test, which ends in `.spec.ts`, such as `src/reservations/domain/reservation.spec.ts`. Integration and e2e tests end in `-spec.ts`, so they do not match. */
const UNIT_TEST_FILE = /(^|[\\/])[^\\/]+\.spec\.ts$/

// The file suffixes of src/ (docs/architecture.md, File names). A new kind of file
// gets its suffix here first.
const INJECTABLE_SUFFIXES = [
  'controller',
  'service',
  'use-case',
  'repository',
  'gateway',
  'query',
  'store',
  'guard',
  'manager',
  'job',
]

const OTHER_SUFFIXES = [
  'entity',
  'value-object',
  'enum',
  'type',
  'regex',
  'error',
  'table',
  'db-schema',
  'relation',
  'mapper',
  'module',
  'config',
  'filter',
  'http-status',
  'schema',
  'setup',
  'mail',
  'logger',
  'lock-key',
  'fixtures',
  'builder',
]

const FILES_WITHOUT_SUFFIX = [
  'main.ts',
  'schema.ts',
  'relations.ts',
  'database.ts',
  'value-object.ts',
]

const ALLOWED_SUFFIXES = new Set([...INJECTABLE_SUFFIXES, ...OTHER_SUFFIXES])

/** The path of a Nest injectable's file, which ends in one of `INJECTABLE_SUFFIXES` and `.ts` or `.js`, such as `stripe-payment.gateway.ts`. */
const INJECTABLE_FILE = new RegExp(
  `\\.(${INJECTABLE_SUFFIXES.join('|')})\\.(js|ts)$`,
)

/** The path of a test of any kind: it ends in `.spec.ts`, `.int-spec.ts` or `.e2e-spec.ts`. */
const TEST_FILE = /\.(spec|int-spec|e2e-spec)\.ts$/
/** The `.spec.ts` at the end of a unit test's name, as in `stripe-payment.gateway.spec.ts`. */
const UNIT_TEST_FILE_EXTENSION = /\.spec\.ts$/
/** What separates the folders of a path: a backslash on Windows (`C:\Coding\file.ts`) or a slash elsewhere (`/home/me/file.ts`). */
const PATH_SEPARATOR = /[\\/]/
/** A file name with a suffix, `<name>.<suffix>.ts`. It captures the suffix: `gateway` in `stripe-payment.gateway.ts`. */
const FILE_SUFFIX = /^[^.]+\.(.+)\.ts$/

const baseName = (filename) => filename.split(PATH_SEPARATOR).pop()

// Injectables of Nest's own packages that tests are tempted to build by hand.
const NEST_INJECTABLES = new Map([['@nestjs/config', ['ConfigService']]])

const isUnitTest = (filename) => UNIT_TEST_FILE.test(filename)

const unitTestThroughNest = {
  meta: {
    type: 'problem',
    messages: {
      buildThroughNest:
        '{{name}} is a Nest injectable: get it from the testing module (Test.createTestingModule(...).compile(), then testingModule.get(...)), with its dependencies replaced by createMock in providers, never with new (docs/architecture.md, Testing strategy).',
    },
  },
  create(context) {
    if (!isUnitTest(context.filename)) {
      return {}
    }

    const injectables = new Set()

    return {
      ImportDeclaration(node) {
        if (node.importKind === 'type') {
          return
        }

        const source = node.source.value
        const nestNames = NEST_INJECTABLES.get(source)

        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier') {
            continue
          }
          if (specifier.importKind === 'type') {
            continue
          }

          const imported = specifier.imported.name
          if (INJECTABLE_FILE.test(source) || nestNames?.includes(imported)) {
            injectables.add(specifier.local.name)
          }
        }
      },
      NewExpression(node) {
        if (
          node.callee.type === 'Identifier'
          && injectables.has(node.callee.name)
        ) {
          context.report({
            node,
            messageId: 'buildThroughNest',
            data: { name: node.callee.name },
          })
        }
      },
    }
  },
}

// The file a unit test tests: stripe-payment.gateway.spec.ts tests ./stripe-payment.gateway.js.
const testedSource = (filename) =>
  `./${filename
    .split(PATH_SEPARATOR)
    .pop()
    .replace(UNIT_TEST_FILE_EXTENSION, '.js')}`

// The name a value is stored in: `sut = …` or `const sut = …`.
const assignedName = (node) => {
  const { parent } = node
  const target = parent?.type === 'AwaitExpression'
    ? parent.parent
    : parent

  if (target?.type === 'AssignmentExpression') {
    return target.left
  }
  if (target?.type === 'VariableDeclarator') {
    return target.id
  }
  return undefined
}

const sutName = {
  meta: {
    type: 'suggestion',
    messages: {
      useSut:
        'Store the instance of the class this file tests in a variable named sut (docs/architecture.md, Testing strategy).',
    },
  },
  create(context) {
    if (!isUnitTest(context.filename)) {
      return {}
    }

    const source = testedSource(context.filename)
    const testedClasses = new Set()

    return {
      ImportDeclaration(node) {
        if (node.source.value !== source) {
          return
        }

        for (const specifier of node.specifiers) {
          testedClasses.add(specifier.local.name)
        }
      },
      CallExpression(node) {
        const { callee } = node
        const [argument] = node.arguments
        const isGet = callee.type === 'MemberExpression'
          && callee.property.type === 'Identifier'
          && callee.property.name === 'get'

        if (
          !isGet
          || argument?.type !== 'Identifier'
          || !testedClasses.has(argument.name)
        ) {
          return
        }

        const target = assignedName(node)
        if (target?.type === 'Identifier' && target.name !== 'sut') {
          context.report({
            node: target,
            messageId: 'useSut',
          })
        }
      },
    }
  },
}

// Whether an expression ends in `.compile()`, as Test.createTestingModule(...)...compile() does.
const isCompileCall = (node) => {
  const call = node?.type === 'AwaitExpression'
    ? node.argument
    : node

  return (
    call?.type === 'CallExpression'
    && call.callee.type === 'MemberExpression'
    && call.callee.property.type === 'Identifier'
    && call.callee.property.name === 'compile'
  )
}

const noModuleCloseInUnitTest = {
  meta: {
    type: 'suggestion',
    messages: {
      noModuleClose:
        'Do not close the testing module in a unit test: compiling providers opens no connection, server or timer, so there is nothing to close (docs/architecture.md, Testing strategy).',
    },
  },
  create(context) {
    if (!isUnitTest(context.filename)) {
      return {}
    }

    const testingModules = new Set()

    return {
      VariableDeclarator(node) {
        if (node.id.type === 'Identifier' && isCompileCall(node.init)) {
          testingModules.add(node.id.name)
        }
      },
      AssignmentExpression(node) {
        if (node.left.type === 'Identifier' && isCompileCall(node.right)) {
          testingModules.add(node.left.name)
        }
      },
      CallExpression(node) {
        const { callee } = node
        const isClose = callee.type === 'MemberExpression'
          && callee.object.type === 'Identifier'
          && callee.property.type === 'Identifier'
          && callee.property.name === 'close'

        if (isClose && testingModules.has(callee.object.name)) {
          context.report({
            node,
            messageId: 'noModuleClose',
          })
        }
      },
    }
  },
}

const fileSuffix = {
  meta: {
    type: 'suggestion',
    messages: {
      unknownSuffix:
        '{{name}} has no known suffix: name it <name>.<suffix>.ts with a suffix from the File names table in docs/architecture.md, or add the new kind of file to that table and to tools/oxlint/architecture.plugin.js.',
    },
  },
  create(context) {
    const name = baseName(context.filename)
    // A test is named after the file it tests: court.controller.spec.ts tests court.controller.ts.
    const testedName = name.replace(TEST_FILE, '.ts')
    if (FILES_WITHOUT_SUFFIX.includes(testedName)) {
      return {}
    }

    const suffix = FILE_SUFFIX.exec(testedName)?.[1]
    if (suffix !== undefined && ALLOWED_SUFFIXES.has(suffix)) {
      return {}
    }

    return {
      Program(node) {
        context.report({
          node,
          messageId: 'unknownSuffix',
          data: { name },
        })
      },
    }
  },
}

// Decorators that make a class something Nest builds and injects.
const INJECTABLE_DECORATORS = new Set(['Injectable', 'Controller'])

const isInjectableDecorator = (decorator) => {
  const { expression } = decorator

  return (
    expression.type === 'CallExpression'
    && expression.callee.type === 'Identifier'
    && INJECTABLE_DECORATORS.has(expression.callee.name)
  )
}

const injectableFileSuffix = {
  meta: {
    type: 'problem',
    messages: {
      useInjectableSuffix:
        '{{name}} is a Nest injectable: put it in a file whose suffix is one of {{suffixes}}, so that the rules on unit tests recognise it (docs/architecture.md, File names).',
    },
  },
  create(context) {
    const { filename } = context
    if (TEST_FILE.test(filename) || INJECTABLE_FILE.test(filename)) {
      return {}
    }

    return {
      ClassDeclaration(node) {
        if (!node.decorators?.some(isInjectableDecorator)) {
          return
        }

        context.report({
          node: node.id ?? node,
          messageId: 'useInjectableSuffix',
          data: {
            name: node.id?.name ?? 'This class',
            suffixes: INJECTABLE_SUFFIXES.map((suffix) => `.${suffix}.ts`).join(
              ', ',
            ),
          },
        })
      },
    }
  },
}

// The name of a parameter's type, without its type arguments: `Repository<Court>` gives `Repository`.
const typeName = (parameter) => {
  const type = parameter.typeAnnotation?.typeAnnotation
  if (type?.type !== 'TSTypeReference') {
    return undefined
  }

  const { typeName: name } = type
  if (name.type === 'Identifier') {
    return name.name
  }
  if (name.type === 'TSQualifiedName') {
    return name.right.name
  }
  return undefined
}

const injectedMemberName = {
  meta: {
    type: 'suggestion',
    messages: {
      useTypeName:
        'Name an injected dependency after its type, with a lowercase first letter: {{expected}}: {{type}}, never an alias, so that the member says exactly what it is.',
    },
  },
  create(context) {
    return {
      ClassDeclaration(node) {
        if (!node.decorators?.some(isInjectableDecorator)) {
          return
        }

        const constructor = node.body.body.find(
          (member) =>
            member.type === 'MethodDefinition' && member.kind === 'constructor',
        )

        for (const param of constructor?.value.params ?? []) {
          const parameter = param.type === 'TSParameterProperty'
            ? param.parameter
            : param
          if (parameter.type !== 'Identifier') {
            continue
          }

          const type = typeName(parameter)
          if (type === undefined) {
            continue
          }

          const expected = `${type[0].toLowerCase()}${type.slice(1)}`
          if (parameter.name !== expected) {
            context.report({
              node: parameter,
              messageId: 'useTypeName',
              data: {
                expected,
                type,
              },
            })
          }
        }
      },
    }
  },
}

// Where an await hides a call inside something else: a property of an object, an argument
// of a call, or the condition of an if.
const hidesAwait = (child, parent) =>
  (parent.type === 'Property' && parent.value === child)
  || ((parent.type === 'CallExpression' || parent.type === 'NewExpression')
    && parent.arguments.includes(child))
  || (parent.type === 'IfStatement' && parent.test === child)

const isBoundary = (node) =>
  node.type.endsWith('Statement')
  || node.type.endsWith('Declaration')
  || node.type === 'VariableDeclarator'
  || node.type === 'ArrowFunctionExpression'
  || node.type === 'FunctionExpression'

const noInlineAwait = {
  meta: {
    type: 'suggestion',
    messages: {
      storeFirst:
        'Store the awaited value in a constant with a name before using it (const managementUrl = await …), instead of awaiting inside an object, an argument or a condition: the call it waits for stays in sight.',
    },
  },
  create(context) {
    return {
      AwaitExpression(node) {
        let child = node

        for (let parent = node.parent; parent; parent = parent.parent) {
          if (hidesAwait(child, parent)) {
            context.report({
              node,
              messageId: 'storeFirst',
            })

            return
          }

          if (isBoundary(parent)) {
            return
          }

          child = parent
        }
      },
    }
  },
}

/** A name that starts with a preposition followed by a capital letter, such as `toReservationId` or `withSpaces`. */
const PREPOSITION_PREFIX = /^(on|in|at|for|with|from|to|by|of|into|via|per|without)[A-Z]/
/** A name with the article "the" as one of its words, such as `theReservation` or `findTheCourt`. */
const ARTICLE = /(^the[A-Z]|The([A-Z]|$))/

const isFunction = (node) =>
  node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression'

const nounValueName = {
  meta: {
    type: 'suggestion',
    messages: {
      noun:
        'Name a value after what it is, with a noun (requestOptions, numberWithSpaces), not with a phrase that starts with a preposition: only functions start with one (toReservationUuid).',
      article:
        'Leave articles out of names (reserveSlot, not reserveTheSlot): they add nothing.',
    },
  },
  create(context) {
    const check = (identifier, isValue) => {
      if (identifier?.type !== 'Identifier') {
        return
      }

      if (isValue && PREPOSITION_PREFIX.test(identifier.name)) {
        context.report({
          node: identifier,
          messageId: 'noun',
        })
      }

      if (ARTICLE.test(identifier.name)) {
        context.report({
          node: identifier,
          messageId: 'article',
        })
      }
    }

    const checkParams = (node) => {
      for (const param of node.params) {
        const parameter = param.type === 'TSParameterProperty'
          ? param.parameter
          : param

        check(parameter, true)
      }
    }

    return {
      VariableDeclarator(node) {
        check(node.id, !isFunction(node.init))
      },
      FunctionDeclaration(node) {
        check(node.id, false)
        checkParams(node)
      },
      FunctionExpression: checkParams,
      ArrowFunctionExpression: checkParams,
      PropertyDefinition(node) {
        check(node.key, !isFunction(node.value))
      },
      MethodDefinition(node) {
        check(node.key, false)
      },
    }
  },
}

const isRegularExpression = (node) =>
  (node.type === 'Literal' && node.regex !== undefined)
  || ((node.type === 'NewExpression' || node.type === 'CallExpression')
    && node.callee.type === 'Identifier'
    && node.callee.name === 'RegExp')

const isConstantValue = (node) =>
  node.parent?.type === 'VariableDeclarator'
  && node.parent.init === node
  && node.parent.parent?.type === 'VariableDeclaration'
  && node.parent.parent.kind === 'const'

/** The declaration a regular expression's JSDoc goes above: its const statement, or the export that holds it. */
const documentedStatement = (regularExpression) => {
  const statement = regularExpression.parent.parent

  return statement.parent?.type === 'ExportNamedDeclaration'
    ? statement.parent
    : statement
}

const isJsDoc = (comment) => comment?.type === 'Block' && comment.value.startsWith('*')

const noInlineRegex = {
  meta: {
    type: 'suggestion',
    messages: {
      nameIt:
        'Put the regular expression in a constant, at the top of the file or inside the function, instead of writing it inline: a regular expression is hard to read. Name the constant after what it is for, and say in its JSDoc what text it matches, with an example. See docs/architecture.md, "Regular expressions".',
      describeIt:
        'Say in a JSDoc right above this constant what text its regular expression matches, with an example, such as /** A line break, on Windows or elsewhere: `\\r\\n` or `\\n`. */: whoever reads it learns the format without reading the expression. See docs/architecture.md, "Regular expressions".',
    },
  },
  create(context) {
    const check = (node) => {
      if (!isRegularExpression(node)) {
        return
      }

      if (!isConstantValue(node)) {
        context.report({
          node,
          messageId: 'nameIt',
        })

        return
      }

      const lastComment = context.sourceCode.getCommentsBefore(documentedStatement(node)).at(-1)

      if (!isJsDoc(lastComment)) {
        context.report({
          node,
          messageId: 'describeIt',
        })
      }
    }

    return {
      Literal: check,
      NewExpression: check,
      CallExpression: check,
    }
  },
}

/** The path of an entity's file, which ends in `.entity.ts`, such as `court.entity.ts`. */
const ENTITY_FILE = /\.entity\.ts$/

const FACTORY_NAMES = new Set(['create', 'restore'])

const isFactory = (node) =>
  node.key.type === 'Identifier'
  && !node.computed
  && FACTORY_NAMES.has(node.key.name)

// The classes declared at the top of the file, exported or not.
const declaredClassNames = (program) => {
  const names = new Set()

  for (const statement of program.body) {
    const isExport = statement.type === 'ExportNamedDeclaration'
      || statement.type === 'ExportDefaultDeclaration'
    const declaration = isExport
      ? statement.declaration
      : statement

    if (declaration?.type === 'ClassDeclaration' && declaration.id) {
      names.add(declaration.id.name)
    }
  }

  return names
}

const entityBuiltByCreateOrRestore = {
  meta: {
    type: 'problem',
    messages: {
      newOutsideFactory:
        'An entity is built only inside its create and restore methods: a new way of creating it is a parameter of create, not another factory (docs/architecture.md, "Entities and value objects").',
      factoryWrapper:
        'Do not wrap create or restore in another method of the entity: a new way of creating it is a parameter of create (docs/architecture.md, "Entities and value objects").',
    },
  },
  create(context) {
    if (!ENTITY_FILE.test(context.filename)) {
      return {}
    }

    let classNames = new Set()
    let factoryDepth = 0

    const isEntity = (node) =>
      node.type === 'ThisExpression'
      || (node.type === 'Identifier' && classNames.has(node.name))

    return {
      Program(node) {
        classNames = declaredClassNames(node)
      },
      MethodDefinition(node) {
        if (isFactory(node)) {
          factoryDepth++
        }
      },
      'MethodDefinition:exit'(node) {
        if (isFactory(node)) {
          factoryDepth--
        }
      },
      NewExpression(node) {
        if (factoryDepth === 0 && isEntity(node.callee)) {
          context.report({
            node,
            messageId: 'newOutsideFactory',
          })
        }
      },
      CallExpression(node) {
        const { callee } = node
        const isFactoryCall = callee.type === 'MemberExpression'
          && !callee.computed
          && callee.property.type === 'Identifier'
          && FACTORY_NAMES.has(callee.property.name)
          && isEntity(callee.object)

        if (factoryDepth === 0 && isFactoryCall) {
          context.report({
            node,
            messageId: 'factoryWrapper',
          })
        }
      },
    }
  },
}

/** A digit, such as the `6` in `must be 15, 30 or 60 minutes`. */
const DIGIT = /\d/

/** The folders whose errors are the domain's and the application's: `src/reservations/domain/…`. */
const ERROR_MESSAGE_LAYERS = new Set(['domain', 'application'])

const isErrorName = (name) => name?.endsWith('Error') ?? false

// The fixed text of a message: its string literals and the fixed parts of its templates, not what is interpolated.
const fixedTexts = (node) => {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    return [node.value]
  }

  if (node?.type === 'TemplateLiteral') {
    return node.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw)
  }

  if (node?.type === 'BinaryExpression' && node.operator === '+') {
    return [...fixedTexts(node.left), ...fixedTexts(node.right)]
  }

  return []
}

const noNumberInErrorMessage = {
  meta: {
    type: 'suggestion',
    messages: {
      interpolateIt:
        'Do not write a number in an error\'s message: a value or a rule defined elsewhere goes stale when it changes. Say what failed and interpolate the value received, such as `Invalid slot duration: ${minutes} minutes.` See docs/architecture.md, "Errors".',
    },
  },
  create(context) {
    const isErrorLayer = context.filename
      .split(PATH_SEPARATOR)
      .some((folder) => ERROR_MESSAGE_LAYERS.has(folder))

    if (!isErrorLayer) {
      return {}
    }

    const classNames = []

    const checkMessage = (message) => {
      const hasNumber = fixedTexts(message).some((text) => DIGIT.test(text))

      if (hasNumber) {
        context.report({
          node: message,
          messageId: 'interpolateIt',
        })
      }
    }

    const enterClass = (node) => {
      classNames.push(node.id?.name)
    }

    const exitClass = () => {
      classNames.pop()
    }

    return {
      ClassDeclaration: enterClass,
      'ClassDeclaration:exit': exitClass,
      ClassExpression: enterClass,
      'ClassExpression:exit': exitClass,
      NewExpression(node) {
        if (node.callee.type === 'Identifier' && isErrorName(node.callee.name)) {
          checkMessage(node.arguments[0])
        }
      },
      CallExpression(node) {
        if (node.callee.type === 'Super' && isErrorName(classNames.at(-1))) {
          checkMessage(node.arguments[0])
        }
      },
    }
  },
}

const memberName = (node) => {
  if (node.type === 'Identifier') {
    return node.name
  }

  return node.type === 'MemberExpression' && node.property.type === 'Identifier'
    ? node.property.name
    : undefined
}

const isGatewayCall = (node) =>
  node.callee.type === 'MemberExpression'
  && (memberName(node.callee.object)?.endsWith('Gateway') ?? false)

const isWithLockCallback = (node) =>
  (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression')
  && node.parent?.type === 'CallExpression'
  && node.parent.arguments.includes(node)
  && memberName(node.parent.callee) === 'withLock'

const isInsideWithLock = (node) => {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    if (isWithLockCallback(ancestor)) {
      return true
    }
  }

  return false
}

// The name of a call to a method of the same class, such as `sendConfirmation` in `this.sendConfirmation()`.
const ownMethodCalled = (node) =>
  node.callee.type === 'MemberExpression'
  && node.callee.object.type === 'ThisExpression'
  && node.callee.property.type === 'Identifier'
    ? node.callee.property.name
    : undefined

// The class member (a method or a property) a node is written in, with the class body it belongs to.
const enclosingMember = (node) => {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    const isMember = (ancestor.type === 'MethodDefinition' || ancestor.type === 'PropertyDefinition')
      && ancestor.key.type === 'Identifier'

    if (isMember) {
      return {
        classBody: ancestor.parent,
        name: ancestor.key.name,
      }
    }
  }

  return undefined
}

const membersThatCallAGateway = ({
  direct,
  calls,
}) => {
  const callers = new Set(direct)
  let grew = true

  while (grew) {
    grew = false

    for (const [caller, callees] of calls) {
      if (!callers.has(caller) && [...callees].some((callee) => callers.has(callee))) {
        callers.add(caller)
        grew = true
      }
    }
  }

  return callers
}

const noGatewayCallInsideLock = {
  meta: {
    type: 'problem',
    messages: {
      callAfterLock:
        'Call the gateway after withLock, never inside it: the lock would wait for an external service while it is held. See "Concurrency" in docs/architecture.md.',
      callMethodAfterLock:
        'this.{{method}} calls a gateway: call it after withLock, never inside it, since the lock would wait for an external service while it is held. See "Concurrency" in docs/architecture.md.',
    },
  },
  create(context) {
    const classes = new Map()
    const classOf = (classBody) => {
      if (!classes.has(classBody)) {
        classes.set(classBody, {
          direct: new Set(),
          calls: new Map(),
          callsInsideLock: [],
        })
      }

      return classes.get(classBody)
    }

    return {
      CallExpression(node) {
        const member = enclosingMember(node)
        const method = ownMethodCalled(node)

        if (isGatewayCall(node)) {
          if (isInsideWithLock(node)) {
            context.report({
              node,
              messageId: 'callAfterLock',
            })
          }

          if (member) {
            classOf(member.classBody).direct.add(member.name)
          }

          return
        }

        if (!member || !method) {
          return
        }

        const ownClass = classOf(member.classBody)
        const callees = ownClass.calls.get(member.name) ?? new Set()
        ownClass.calls.set(member.name, callees.add(method))

        if (isInsideWithLock(node)) {
          ownClass.callsInsideLock.push({
            node,
            method,
          })
        }
      },
      'Program:exit'() {
        for (const ownClass of classes.values()) {
          const callers = membersThatCallAGateway(ownClass)

          for (const {
            node,
            method,
          } of ownClass.callsInsideLock) {
            if (callers.has(method)) {
              context.report({
                node,
                messageId: 'callMethodAfterLock',
                data: { method },
              })
            }
          }
        }
      },
    }
  },
}

export default {
  meta: { name: 'architecture' },
  rules: {
    'no-inline-regex': noInlineRegex,
    'value-object-extends-base': valueObjectExtendsBase,
    'http-status-by-name': httpStatusByName,
    'unit-test-through-nest': unitTestThroughNest,
    'sut-name': sutName,
    'no-module-close-in-unit-test': noModuleCloseInUnitTest,
    'file-suffix': fileSuffix,
    'injectable-file-suffix': injectableFileSuffix,
    'injected-member-name': injectedMemberName,
    'no-inline-await': noInlineAwait,
    'noun-value-name': nounValueName,
    'entity-built-by-create-or-restore': entityBuiltByCreateOrRestore,
    'no-number-in-error-message': noNumberInErrorMessage,
    'no-gateway-call-inside-lock': noGatewayCallInsideLock,
  },
}
