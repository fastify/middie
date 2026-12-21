'use strict'

const { test } = require('node:test')
const Fastify = require('fastify')
const middiePlugin = require('../index')

const cases = [
  // Fastify serves `/:tenant` + `:id` as the single-parameter route `/:tenant:id`
  { prefix: '/:tenant', mount: ':id', routes: [':id'], expected: { '/acme': 401 } },
  { prefix: '/:tenant', mount: ':id', routes: ['/:id'], expected: { '/acme/42': 401 } },
  { prefix: '/:tenant', mount: ':id/edit', routes: [':id/edit', '/'], expected: { '/acme/edit': 401, '/acme': 200 } },
  { prefix: '/:tenant', mount: ':id/edit', routes: ['/:id/edit', '/:id'], expected: { '/acme/42/edit': 401, '/acme/42': 200 } },
  { prefix: '/:tenant', mount: ':id-:rev', routes: [':id-:rev', '/'], expected: { '/acme-7': 401, '/acme': 200 } },
  { prefix: '/:tenant', mount: ':"my id"', routes: ['/:id'], expected: { '/acme/42': 401 } },
  { prefix: '/:tenant', mount: '*splat', routes: ['/', '/:id', '/:id/:action'], expected: { '/acme': 401, '/acme/42': 401, '/acme/42/edit': 401 } },
  { prefix: '/org/:"tenant id"', mount: ':id', routes: ['/:id'], expected: { '/org/acme/42': 401 } },
  { prefix: '/:tenant/', mount: ':id', routes: [':id'], expected: { '/acme/42': 401 } },
  { prefix: '/api', mount: ':id', routes: [':id', '/:id'], expected: { '/api42': 401, '/api/42': 401 } }
]

test('parameter mount paths with no leading slash under a prefix ending in a parameter', async t => {
  for (const { prefix, mount, routes, expected } of cases) {
    await t.test(`prefix ${JSON.stringify(prefix)}, middleware ${JSON.stringify(mount)}, routes ${JSON.stringify(routes)}`, async t => {
      const app = Fastify()
      t.after(() => app.close())

      app.register(async function (scope) {
        await scope.register(middiePlugin)
        scope.use(mount, function (_req, res) {
          res.statusCode = 401
          res.end('unauthorized')
        })
        for (const route of routes) {
          scope.get(route, async () => 'ok')
        }
      }, { prefix })

      await app.ready()

      for (const [url, statusCode] of Object.entries(expected)) {
        const res = await app.inject({ method: 'GET', url })
        t.assert.strictEqual(res.statusCode, statusCode, url)
      }
    })
  }
})

test('an invalid parameter mount path still throws under a prefix ending in a parameter', async t => {
  const app = Fastify()
  t.after(() => app.close())

  app.register(async function (scope) {
    await scope.register(middiePlugin)
    scope.use(':', function (_req, _res, next) { next() })
  }, { prefix: '/:tenant' })

  await t.assert.rejects(app.ready(), /Missing parameter name/)
})
