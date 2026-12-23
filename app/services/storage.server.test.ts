/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { describe, expect, it } from 'vitest'

import { RfdFilePath, signUrl } from './storage.server'

const expiration = 1665719939
const keyName = 'key-name'
const key = 'random-key-string'

describe('Image url signing', () => {
  it('Handles simple filenames', () => {
    const url = 'https://oxide.computer/file.png'

    const signedUrl = signUrl(url, expiration, key, keyName)

    expect(signedUrl).toBe(
      'https://oxide.computer/file.png?Expires=1665719939&KeyName=key-name&Signature=jAfxkbTs53ZhIWxq9G8qEXKyiRo',
    )
  })

  it('Signs an encoded url without changing it', () => {
    const url = 'https://oxide.computer/file%20with%20spaces.png'

    expect(signUrl(url, expiration, key, keyName)).toBe(
      'https://oxide.computer/file%20with%20spaces.png?Expires=1665719939&KeyName=key-name&Signature=kRxwhT3suBNu1giRQoVL_sabtVo',
    )
  })

  it('Does not decode the url', () => {
    const url = 'https://oxide.computer/rfd/1%32/%2e%2e/file.png'

    expect(signUrl(url, expiration, key, keyName)).toMatch(`${url}?Expires=`)
  })
})

describe('RfdFilePath', () => {
  it.each([
    ['README.adoc', 'README.adoc'],
    ['images/nested/file with spaces.png', 'images/nested/file%20with%20spaces.png'],
    ['what?.png', 'what%3F.png'],
    ['a#b.png', 'a%23b.png'],
    ['..hidden...png', '..hidden...png'],
    ['café.png', 'caf%C3%A9.png'],
  ])('encodes %j', (path, encoded) => {
    const file = RfdFilePath.parse(path)
    expect(file?.toUrlPath()).toBe(encoded)
    expect(file?.toString()).toBe(path)
  })

  it.each([
    undefined,
    '',
    '.',
    '..',
    '../2/latest/README.adoc',
    'images/../../README.adoc',
    'images/./a.png',
    '/a.png',
    'images//a.png',
    'images/',
    'images\\a.png',
    'a\0.png',
    'a\n.png',
    'a\u0085.png',
    '%2e%2e/a.png',
    '%252e%252e/a.png',
    '..%2fa.png',
    'a%20b.png',
    '100%.png',
  ])('rejects %j', (path) => {
    expect(RfdFilePath.parse(path)).toBeNull()
  })
})
