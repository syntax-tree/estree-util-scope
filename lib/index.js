/**
 * @import {BaseFunction, Node, Pattern} from 'estree'
 * @import {Scope, Visitors} from './types.js'
 */

/**
 * @typedef Leak
 *   Function in a block in sloppy mode, which is also available outside it.
 * @property {string} id
 *   Name.
 * @property {boolean} own
 *   Whether `scope` is the block that the function is in.
 * @property {Scope} scope
 *   Outermost scope reached so far.
 */

import {ok as assert} from 'devlop'

/**
 * Create state to track what’s defined.
 *
 * @returns {Visitors}
 *   State.
 */
export function createVisitors() {
  /** @type {[topLevel: Scope, ...rest: Array<Scope>]} */
  const scopes = [{block: false, defined: []}]
  // Assume strict w/o `Program`.
  let strict = 1
  /** @type {Array<Leak>} */
  const leaks = []
  // Function bodies whose `var`s are not available in parameters.
  /** @type {Set<Node>} */
  const bodies = new Set()
  // Whether each `switch` we are in has a scope.
  /** @type {Array<boolean>} */
  const switches = []

  return {enter, exit, scopes}

  /**
   * Enter a node.
   *
   * @param {Node} node
   *   Node.
   * @returns {undefined}
   *   Nothing.
   */
  function enter(node) {
    if (node.type === 'Program' && node.sourceType === 'script') strict--
    if (isStrict(node)) strict++

    // On arrow functions, create scope, add parameters.
    if (node.type === 'ArrowFunctionExpression') {
      scopes.push({block: false, defined: []})
      defineParameters(node)
    }
    // On block statements, create scope.
    // Not sure why `periscopic` only does `Block`/`For`/`ForIn`/`ForOf`.
    // I added `DoWhile`/`While` here just to be sure.
    else if (
      node.type === 'BlockStatement' ||
      node.type === 'DoWhileStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'ForOfStatement' ||
      node.type === 'ForStatement' ||
      node.type === 'IfStatement' ||
      node.type === 'WhileStatement'
    ) {
      scopes.push({block: !bodies.has(node), defined: []})
    }

    // On catch clauses, create scope, add param.
    else if (node.type === 'CatchClause') {
      scopes.push({block: true, defined: []})
      if (node.param) definePattern(node.param, true)
    }

    // Add identifier of class declaration.
    else if (node.type === 'ClassDeclaration') {
      if (node.id) defineIdentifier(node.id.name, true)
    }

    // On class expressions, create scope, add name.
    else if (node.type === 'ClassExpression') {
      scopes.push({block: true, defined: []})
      if (node.id) defineIdentifier(node.id.name, true)
    }

    // On function declarations, add name, create scope, add parameters.
    else if (node.type === 'FunctionDeclaration') {
      if (node.id) {
        const scope = scopes.at(-1)
        defineIdentifier(node.id.name, true)

        if (!strict && scope && scope.block && !node.async && !node.generator) {
          leaks.push({id: node.id.name, own: true, scope})
        }
      }

      scopes.push({block: false, defined: []})
      defineParameters(node)
    }

    // On function expressions, create scope, add name, add parameters.
    else if (node.type === 'FunctionExpression') {
      scopes.push({block: false, defined: []})
      if (node.id) defineIdentifier(node.id.name, false)
      defineParameters(node)
    }

    // Add specifiers of import declarations.
    else if (node.type === 'ImportDeclaration') {
      for (const specifier of node.specifiers) {
        defineIdentifier(specifier.local.name, false)
      }
    }

    // On static blocks, create scope.
    else if (node.type === 'StaticBlock') {
      scopes.push({block: false, defined: []})
    }

    // On first switch cases, create scope.
    else if (node.type === 'SwitchCase') {
      if (!switches.pop()) scopes.push({block: true, defined: []})
      switches.push(true)
    }

    // On switch statements, wait for a case: discriminants are not in the scope.
    else if (node.type === 'SwitchStatement') {
      switches.push(false)
    }

    // Add patterns of variable declarations.
    else if (node.type === 'VariableDeclaration') {
      for (const declaration of node.declarations) {
        definePattern(declaration.id, node.kind !== 'var')
      }
    }
  }

  /**
   * Exit a node.
   *
   * @param {Node} node
   *   Node.
   * @returns {undefined}
   *   Nothing.
   */
  function exit(node) {
    if (isStrict(node)) strict--

    if (
      node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'StaticBlock'
    ) {
      const scope = scopes.pop()
      assert(scope, 'expected scope')
      assert(!scope.block, 'expected non-block')
    } else if (
      node.type === 'BlockStatement' ||
      node.type === 'CatchClause' ||
      node.type === 'ClassExpression' ||
      node.type === 'DoWhileStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'ForOfStatement' ||
      node.type === 'ForStatement' ||
      node.type === 'IfStatement' ||
      (node.type === 'SwitchStatement' && switches.pop()) ||
      node.type === 'WhileStatement'
    ) {
      const scope = scopes.pop()
      assert(scope, 'expected scope')
      assert(scope.block || bodies.has(node), 'expected block')
      const parent = scopes.at(-1)
      assert(parent, 'expected parent')
      const simpleCatch =
        node.type === 'CatchClause' &&
        node.param &&
        node.param.type === 'Identifier'

      for (const leak of leaks) {
        // Same names stop leaks, except for `catch (name)`.
        if (
          !scope.block ||
          leak.scope !== scope ||
          (!simpleCatch && !leak.own && scope.defined.includes(leak.id))
        ) {
          continue
        }

        leak.own = false
        leak.scope = parent
        if (!parent.block) defineIdentifier(leak.id, false)
      }
    }
  }

  /**
   * Define an identifier in a scope.
   *
   * @param {string} id
   *   Name.
   * @param {boolean} block
   *   Whether to define in the closest block scope.
   * @returns {undefined}
   *   Nothing.
   */
  function defineIdentifier(id, block) {
    let index = scopes.length
    /** @type {Scope | undefined} */
    let scope

    while (index--) {
      scope = scopes[index]

      if (block || !scope.block) {
        break
      }
    }

    assert(scope)
    if (!scope.defined.includes(id)) scope.defined.push(id)
  }

  /**
   * Define parameters in the current scope.
   *
   * @param {BaseFunction} node
   *   Function.
   * @returns {undefined}
   *   Nothing.
   */
  function defineParameters(node) {
    for (const parameter of node.params) {
      definePattern(parameter, false)
      if (hasExpression(parameter)) bodies.add(node.body)
    }
  }

  /**
   * Define a pattern in a scope.
   *
   * @param {Pattern} pattern
   *   Pattern.
   * @param {boolean} block
   *   Whether to define in the closest block scope.
   * @returns {undefined}
   *   Nothing.
   */
  function definePattern(pattern, block) {
    // `[, x]`
    if (pattern.type === 'ArrayPattern') {
      for (const element of pattern.elements) {
        if (element) {
          definePattern(element, block)
        }
      }
    }

    // `{x=y}`
    else if (pattern.type === 'AssignmentPattern') {
      definePattern(pattern.left, block)
    }

    // `x`
    else if (pattern.type === 'Identifier') {
      defineIdentifier(pattern.name, block)
    }

    // `{x}`
    else if (pattern.type === 'ObjectPattern') {
      for (const property of pattern.properties) {
        // `{key}`, `{key = value}`, `{key: value}`
        if (property.type === 'Property') {
          definePattern(property.value, block)
        }
        // `{...x}`
        else {
          assert(property.type === 'RestElement')
          definePattern(property, block)
        }
      }
    }

    // `...x`
    else {
      assert(pattern.type === 'RestElement')
      definePattern(pattern.argument, block)
    }
  }
}

/**
 * Check if a pattern has expressions: default values or computed keys.
 *
 * @param {Pattern} pattern
 *   Pattern.
 * @returns {boolean}
 *   Whether there are expressions in `pattern`.
 */
function hasExpression(pattern) {
  if (pattern.type === 'ArrayPattern') {
    return pattern.elements.some(function (element) {
      return element !== null && hasExpression(element)
    })
  }

  if (pattern.type === 'ObjectPattern') {
    return pattern.properties.some(function (property) {
      return property.type === 'Property'
        ? property.computed || hasExpression(property.value)
        : hasExpression(property)
    })
  }

  return pattern.type === 'RestElement'
    ? hasExpression(pattern.argument)
    : pattern.type === 'AssignmentPattern'
}

/**
 * Check if a node turns on strict mode.
 *
 * @param {Node} node
 *   Node.
 * @returns {boolean}
 *   Whether code in `node` is strict.
 */
function isStrict(node) {
  if (node.type === 'BlockStatement' || node.type === 'Program') {
    return node.body.some(function (child) {
      return (
        child.type === 'ExpressionStatement' &&
        'directive' in child &&
        child.directive === 'use strict'
      )
    })
  }

  return node.type === 'ClassDeclaration' || node.type === 'ClassExpression'
}
