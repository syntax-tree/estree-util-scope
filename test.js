/**
 * @import {Program} from 'estree'
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import {Parser} from 'acorn'
import {createVisitors} from 'estree-util-scope'
import {walk} from 'estree-walker'

test('estree-util-scope', async function (t) {
  await t.test('should expose the public api', async function () {
    assert.deepEqual(Object.keys(await import('estree-util-scope')).sort(), [
      'createVisitors'
    ])
  })

  await t.test('should work', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('const a = 1', {ecmaVersion: 'latest'})
    )
    const visitors = createVisitors()

    walk(tree, {enter: visitors.enter, leave: visitors.exit})

    assert.deepEqual(visitors.scopes.at(-1), {block: false, defined: ['a']})
  })
})

test('scope creation', async function (t) {
  await t.test('should work on arrow functions', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('const a = (b) => b + 2', {ecmaVersion: 'latest'})
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'ArrowFunctionExpression') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b']
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })

  await t.test('should work on block statements', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('{let a = 1}', {ecmaVersion: 'latest'})
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'BlockStatement') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: true,
            defined: ['a']
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })

  await t.test('should work on switch statements', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('switch (1) { case 1: let a; var b }', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'SwitchStatement') {
          assert.deepEqual(visitors.scopes.at(-1), {
            block: true,
            defined: ['a']
          })
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['b']}])
  })

  await t.test('should work on switch discriminants', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('switch (a) { case 1: let b } switch (a) {}', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter(node) {
        visitors.enter(node)

        if (node.type === 'Identifier' && node.name === 'a') {
          assert.equal(visitors.scopes.length, 1)
        }
      },
      leave: visitors.exit
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: []}])
  })

  await t.test('should work on try/catch/finally', function () {
    const tree = /** @type {Program} */ (
      Parser.parse(
        'try { var a = 1; let b = 2 } catch (error) { throw 3 } finally { let c = 4 }',
        {ecmaVersion: 'latest'}
      )
    )
    let calls = 0
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'CatchClause') {
          calls++
          assert.deepEqual(visitors.scopes.at(-1), {
            block: true,
            defined: ['error']
          })
        } else if (node.type === 'Program') {
          calls++
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['a']
          })
        }

        visitors.exit(node)
      }
    })

    assert.equal(calls, 2)
  })

  await t.test('should work on classes', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('class A { b(c) { return c + 1 } }', {
        ecmaVersion: 'latest'
      })
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionExpression') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['c']
          })
        } else if (node.type === 'Program') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['A']
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })

  await t.test('should work on anonymous class declarations', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('export default class {}', {
        ecmaVersion: 'latest',
        sourceType: 'module'
      })
    )
    const visitors = createVisitors()

    walk(tree, {enter: visitors.enter, leave: visitors.exit})

    assert.deepEqual(visitors.scopes, [{block: false, defined: []}])
  })

  await t.test('should work on classes in blocks', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('{class A {}}', {ecmaVersion: 'latest'})
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'BlockStatement') {
          assert.deepEqual(visitors.scopes.at(-1)?.defined, ['A'])
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: []}])
  })

  await t.test('should work on class expressions', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('const a = class B {}, c = class {}', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'ClassExpression') {
          assert.deepEqual(visitors.scopes.at(-1), {
            block: true,
            defined: node.id ? ['B'] : []
          })
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['a', 'c']}])
  })

  await t.test('should work on static blocks', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('class A { static { var b; let c } }', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'StaticBlock') {
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b', 'c']
          })
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['A']}])
  })

  await t.test('should work on function declarations', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('function a(b) { return b + 1 }', {ecmaVersion: 'latest'})
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionDeclaration') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b']
          })
        } else if (node.type === 'Program') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['a']
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })

  await t.test('should work on anonymous function declarations', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('export default function(b) { return b + 1 }', {
        ecmaVersion: 'latest',
        sourceType: 'module'
      })
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionDeclaration') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b']
          })
        } else if (node.type === 'Program') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: []
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })

  await t.test('should work on functions in blocks', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('{function a() {}}', {
        ecmaVersion: 'latest',
        sourceType: 'module'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        visitors.exit(node)

        if (node.type === 'FunctionDeclaration') {
          assert.deepEqual(visitors.scopes.at(-1)?.defined, ['a'])
        }
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: []}])
  })

  await t.test('should work on functions in blocks (sloppy)', function () {
    const tree = /** @type {Program} */ (
      Parser.parse(
        '{ function a() {} async function b() {} function* c() {} }',
        {ecmaVersion: 'latest', sourceType: 'script'}
      )
    )
    const visitors = createVisitors()

    walk(tree, {enter: visitors.enter, leave: visitors.exit})

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['a']}])
  })

  await t.test(
    'should work on functions in blocks (`use strict`)',
    function () {
      const tree = /** @type {Program} */ (
        Parser.parse('"use strict"; {function a() {}}', {
          ecmaVersion: 'latest',
          sourceType: 'script'
        })
      )
      const visitors = createVisitors()

      walk(tree, {enter: visitors.enter, leave: visitors.exit})

      assert.deepEqual(visitors.scopes, [{block: false, defined: []}])
    }
  )

  await t.test('should work on functions in blocks (classes)', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('class A { b() { {function c() {}} } } {function d() {}}', {
        ecmaVersion: 'latest',
        sourceType: 'script'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionExpression') {
          assert.deepEqual(visitors.scopes.at(-1)?.defined, [])
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['A', 'd']}])
  })

  await t.test('should work on functions in blocks (clash)', function () {
    const tree = /** @type {Program} */ (
      Parser.parse(
        '{ {function a() {}} let a } try {} catch (b) { {function b() {}} }',
        {ecmaVersion: 'latest', sourceType: 'script'}
      )
    )
    const visitors = createVisitors()

    walk(tree, {enter: visitors.enter, leave: visitors.exit})

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['b']}])
  })

  await t.test('should work on parameters', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('function a(b, [, c], {d, ...e}, ...f) { var g }', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionDeclaration') {
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b', 'c', 'd', 'e', 'f', 'g']
          })
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['a']}])
  })

  await t.test('should work on parameters with expressions', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('function a([, b = 1], {[c]: d}) { var e }', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionDeclaration') {
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b', 'd']
          })
        }

        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['a']}])
  })

  await t.test('should work on function expressions', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('const a = function b(c) { return c + 1 }', {
        ecmaVersion: 'latest'
      })
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'FunctionExpression') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['b', 'c']
          })
        } else if (node.type === 'Program') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['a']
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })

  await t.test('should work on imports/exports', function () {
    const tree = /** @type {Program} */ (
      Parser.parse(
        'import a from "b";import c, {d} from "e";export const e = "f";export function g(h) {}',
        {ecmaVersion: 'latest', sourceType: 'module'}
      )
    )
    let called = false
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'Program') {
          called = true
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['a', 'c', 'd', 'e', 'g']
          })
        }

        visitors.exit(node)
      }
    })

    assert.ok(called)
  })
})

test('scope setting', async function (t) {
  await t.test('should understand `var`, `let`, `const`', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('{var a = 1; let b = 2; const c = 3}', {
        ecmaVersion: 'latest'
      })
    )
    let calls = 0
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        if (node.type === 'Program') {
          calls++
          assert.deepEqual(visitors.scopes.at(-1), {
            block: false,
            defined: ['a']
          })
        } else if (node.type === 'BlockStatement') {
          calls++
          assert.deepEqual(visitors.scopes.at(-1), {
            block: true,
            defined: ['b', 'c']
          })
        }

        visitors.exit(node)
      }
    })

    assert.equal(calls, 2)
  })

  await t.test('should define names once', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('var a = 1; var a = 2', {ecmaVersion: 'latest'})
    )
    const visitors = createVisitors()

    walk(tree, {enter: visitors.enter, leave: visitors.exit})

    assert.deepEqual(visitors.scopes, [{block: false, defined: ['a']}])
  })

  await t.test('should support array patterns', function () {
    const tree = /** @type {Program} */ (
      Parser.parse('var a = 1, [, b] = x(), {c = b, ...d} = y()', {
        ecmaVersion: 'latest'
      })
    )
    const visitors = createVisitors()

    walk(tree, {
      enter: visitors.enter,
      leave(node) {
        visitors.exit(node)
      }
    })

    assert.deepEqual(visitors.scopes.at(-1), {
      block: false,
      defined: ['a', 'b', 'c', 'd']
    })
  })
})
