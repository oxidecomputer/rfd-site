/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { matchRoutes, type LoaderFunctionArgs } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { loader } from '~/routes/rfd.image.$rfd.$'

const { fetchRfd } = vi.hoisted(() => ({ fetchRfd: vi.fn() }))

vi.mock('~/services/auth.server', () => ({
  authenticate: async () => null,
  logoutOnAuthError: (_request: Request, _url: URL, fn: () => unknown) => fn(),
}))
vi.mock('~/services/rfd.server', () => ({ fetchRfd }))

/** Runs the loader with the params that the real router extracts from the request path. */
async function get(path: string): Promise<Response> {
  const url = new URL(path, 'https://rfd.example.com')
  const params =
    matchRoutes([{ path: '/rfd/image/:rfd/*' }], url.pathname)?.[0].params ?? {}
  const args = { request: new Request(url), url, params } as unknown as LoaderFunctionArgs
  try {
    return await loader(args)
  } catch (err) {
    if (err instanceof Response) return err
    throw err
  }
}

beforeEach(() => {
  fetchRfd.mockReset().mockResolvedValue({ number: 1 })
  vi.stubEnv('STORAGE_URL', 'https://cdn.example.com')
  vi.stubEnv('STORAGE_KEY', 'random-key-string')
  vi.stubEnv('STORAGE_KEY_NAME', 'key-name')
  return () => vi.unstubAllEnvs()
})

describe('RFD image route', () => {
  it.each([
    ['/rfd/image/1/README.adoc', 1, '/rfd/1/latest/README.adoc'],
    ['/rfd/image/0001/README.adoc', 1, '/rfd/1/latest/README.adoc'],
    ['/rfd/image/0321/a.png', 321, '/rfd/321/latest/a.png'],
    // The router decodes this number before it is authorized.
    ['/rfd/image/1%32/a.png', 12, '/rfd/12/latest/a.png'],
    ['/rfd/image/1/images/b%20c.png', 1, '/rfd/1/latest/images/b%20c.png'],
    ['/rfd/image/1/images/b c.png', 1, '/rfd/1/latest/images/b%20c.png'],
    ['/rfd/image/1/a%3Fb%23c.png', 1, '/rfd/1/latest/a%3Fb%23c.png'],
  ])('signs %s for the authorized RFD', async (path, num, signedPath) => {
    const response = await get(path)
    const location = new URL(response.headers.get('Location')!)

    expect(response.status).toBe(302)
    expect(fetchRfd).toHaveBeenCalledExactlyOnceWith(num, null)
    expect(location.pathname).toBe(signedPath)
    expect([...location.searchParams.keys()]).toEqual(['Expires', 'KeyName', 'Signature'])
  })

  it.each([
    '/rfd/image/1%2532/README.adoc',
    '/rfd/image/1%252532/README.adoc',
    '/rfd/image/1%25/README.adoc',
    '/rfd/image/1abc/README.adoc',
    '/rfd/image/1%20/README.adoc',
    '/rfd/image/1%0A/README.adoc',
    '/rfd/image/1%2F2/README.adoc',
    '/rfd/image/1%252F2/README.adoc',
    '/rfd/image/0/README.adoc',
    '/rfd/image/00001/README.adoc',
    '/rfd/image/1/',
    '/rfd/image/1/..%2F..%2F12%2Flatest%2FREADME.adoc',
    '/rfd/image/1/%252e%252e/%252e%252e/12/latest/README.adoc',
    '/rfd/image/1/%25252e%25252e/12/latest/README.adoc',
    '/rfd/image/1/..%5C12%5CREADME.adoc',
    '/rfd/image/1/..%255C12%255CREADME.adoc',
    // A malformed escape makes the router pass the whole path through without decoding it.
    '/rfd/image/1%32/%zz.png',
    '/rfd/image/1/..%2F..%2F12/%zz.png',
  ])('refuses %s before any API call', async (path) => {
    const response = await get(path)

    expect(response.status).toBe(404)
    expect(response.headers.has('Location')).toBe(false)
    expect(fetchRfd).not.toHaveBeenCalled()
  })

  it('does not redirect when the RFD is not readable', async () => {
    fetchRfd.mockResolvedValue(undefined)
    const response = await get('/rfd/image/12/README.adoc')

    expect(response.status).toBe(403)
    expect(response.headers.has('Location')).toBe(false)
  })
})
