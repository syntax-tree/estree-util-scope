# estree-util-scope

[![Build][badge-build-image]][badge-build-url]
[![Coverage][badge-coverage-image]][badge-coverage-url]
[![Downloads][badge-downloads-image]][badge-downloads-url]
[![Size][badge-size-image]][badge-size-url]

[estree][github-estree] utility to check what’s defined in a scope.

## Contents

* [What is this?](#what-is-this)
* [When should I use this?](#when-should-i-use-this)
* [Install](#install)
* [Use](#use)
* [API](#api)
  * [`Scope`](#scope)
  * [`Visitors`](#visitors)
  * [`createVisitors()`](#createvisitors)
* [Examples](#examples)
  * [Example: just the top scope](#example-just-the-top-scope)
* [Syntax tree](#syntax-tree)
* [Compatibility](#compatibility)
* [Security](#security)
* [Related](#related)
* [Contribute](#contribute)
* [License](#license)

## What is this?

This package is a utility that tracks what’s defined in a scope.
It does not walk the tree itself:
[`createVisitors`][api-create-visitors] gives you functions to call when
entering and exiting nodes.

## When should I use this?

If you are walking an estree already and want to find out what’s defined,
use this.
If you have more complex scoping needs,
see [`eslint-scope`][github-eslint-scope].

## Install

This package is [ESM only][github-gist-esm].
In Node.js (version 16+),
install with [npm][npmjs-install]:

```sh
npm install estree-util-scope
```

In browsers with [`esm.sh`][esmsh]:

```html
<script type="module">
  import {createVisitors} from 'https://esm.sh/estree-util-scope@1?bundle'
</script>
```

## Use

Say we have the following `example.js`:

```js
/**
 * @import {Program} from 'estree'
 */

import {Parser} from 'acorn'
import {createVisitors} from 'estree-util-scope'
import {walk} from 'estree-walker'

const tree = /** @type {Program} */ (
  Parser.parse('import {a} from "b"; const c = 1', {
    ecmaVersion: 'latest',
    sourceType: 'module'
  })
)
const visitors = createVisitors()

walk(tree, {enter: visitors.enter, leave: visitors.exit})

console.log(visitors.scopes.at(-1))
```

…now running `node example.js` yields:

```js
{ block: false, defined: [ 'a', 'c' ] }
```

## API

This package exports the identifier [`createVisitors`][api-create-visitors].
There is no default export.
It exports the additional [TypeScript][] types
[`Scope`][api-scope] and
[`Visitors`][api-visitors].

### `Scope`

Scope (TypeScript type).

###### Fields

* `block` (`boolean`)
  — whether this is a block scope or not;
  blocks are things made by `for`, `if`, `try`, and class expressions;
  non-blocks are functions and the top-level scope
* `defined` (`Array<string>`)
  — identifiers that are defined in this scope

### `Visitors`

State to track what’s defined (TypeScript type).

Contains `enter` and `exit` callbacks you must call and `scopes`.

###### Fields

* `enter` (`(node: Node) => undefined`)
  — callback you must call when entering a node
* `exit` (`(node: Node) => undefined`)
  — callback you must call when exiting (leaving) a node
* `scopes` ([`[topLevel: Scope, ...rest: Array<Scope>]`][api-scope])
  — list of scopes;
  the first scope is the top-level scope;
  the last scope is the current scope

### `createVisitors()`

Create state to track what’s defined.

###### Parameters

There are no parameters.

###### Returns

State ([`Visitors`][api-visitors]).

## Examples

### Example: just the top scope

Sometimes,
you only care about the top scope,
or otherwise want to skip a node.
How to do this depends on how you walk the tree.
With [`estree-walker`][github-estree-walker],
you can skip by calling `this.skip`.

```js
/**
 * @import {Program} from 'estree'
 */

import {Parser} from 'acorn'
import {createVisitors} from 'estree-util-scope'
import {walk} from 'estree-walker'

const tree = /** @type {Program} */ (
  Parser.parse(
    'function a(b) { var c = 1; if (d) { var e = 2 } }; if (f) { var g = 2 }',
    {ecmaVersion: 'latest'}
  )
)
const visitors = createVisitors()

walk(tree, {
  enter(node) {
    visitors.enter(node)

    if (
      node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression'
    ) {
      this.skip()
      visitors.exit(node) // Call the exit handler manually.
    }
  },
  leave: visitors.exit
})

console.log(visitors.scopes.at(-1))
```

…yields:

```js
{ block: false, defined: [ 'a', 'g' ] }
```

## Syntax tree

The syntax tree is [estree][github-estree].

## Compatibility

Projects maintained by the unified collective are compatible with maintained
versions of Node.js.

When we cut a new major release,
we drop support for unmaintained versions of Node.
This means we try to keep the current release line,
`estree-util-scope@1`,
compatible with Node.js 16.

## Security

This package is safe.

## Related

* [`eslint-scope`][github-eslint-scope]
  — more complex scope analyzer
* [`estree-walker`][github-estree-walker]
  — walk an estree
* [`estree-util-visit`][github-estree-util-visit]
  — visit nodes in an estree

## Contribute

See
[`contributing.md`][health-contributing]
in
[`syntax-tree/.github`][health]
for ways to get started.
See [`support.md`][health-support] for ways to get help.

This project has a [code of conduct][health-coc].
By interacting with this repository,
organization,
or community you agree to abide by its terms.

## License

[MIT][file-license] © [Titus Wormer][wooorm]

<!-- Definitions -->

[api-create-visitors]: #createvisitors

[api-scope]: #scope

[api-visitors]: #visitors

[badge-build-image]: https://github.com/syntax-tree/estree-util-scope/workflows/main/badge.svg

[badge-build-url]: https://github.com/syntax-tree/estree-util-scope/actions

[badge-coverage-image]: https://img.shields.io/codecov/c/github/syntax-tree/estree-util-scope.svg

[badge-coverage-url]: https://codecov.io/github/syntax-tree/estree-util-scope

[badge-downloads-image]: https://img.shields.io/npm/dm/estree-util-scope.svg

[badge-downloads-url]: https://www.npmjs.com/package/estree-util-scope

[badge-size-image]: https://img.shields.io/bundlejs/size/estree-util-scope

[badge-size-url]: https://bundlejs.com/?q=estree-util-scope

[esmsh]: https://esm.sh

[file-license]: license

[github-eslint-scope]: https://github.com/eslint/js/tree/main/packages/eslint-scope

[github-estree]: https://github.com/estree/estree

[github-estree-util-visit]: https://github.com/syntax-tree/estree-util-visit

[github-estree-walker]: https://github.com/Rich-Harris/estree-walker

[github-gist-esm]: https://gist.github.com/sindresorhus/a39789f98801d908bbc7ff3ecc99d99c

[health]: https://github.com/syntax-tree/.github

[health-coc]: https://github.com/syntax-tree/.github/blob/main/code-of-conduct.md

[health-contributing]: https://github.com/syntax-tree/.github/blob/main/contributing.md

[health-support]: https://github.com/syntax-tree/.github/blob/main/support.md

[npmjs-install]: https://docs.npmjs.com/cli/install

[typescript]: https://www.typescriptlang.org

[wooorm]: https://wooorm.com
